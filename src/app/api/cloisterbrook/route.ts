// Cloisterbrook real-time online multiplayer API.
// All Redis keys are prefixed with "cloisterbrook:" and expire after 14 days of inactivity.
import { randomInt } from "crypto";
import { hasStore, hash, pipe, type Cmd } from "./store";
import {
  buildPublicState,
  buildRoomSummary,
  pidAlias,
  replayEngine,
  validateAndApplyMove,
  type AimState,
  type Move,
  type PresenceRecord,
  type RoomMeta,
  type RoomSummary,
} from "./rules";
import { getTopOtherGames } from "./promo";

const ROOM_TTL = 14 * 86400;
const ROOM_RE = /^[A-Z0-9]{4,12}$/;
const PID_RE = /^[a-zA-Z0-9_-]{8,48}$/;
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

const roomKey = (code: string) => "cloisterbrook:room:" + code;
const playerKey = (pid: string) => "cloisterbrook:player:" + pid;
const channelKey = (code: string) => "cloisterbrook:ch:" + code;

const reply = (status: number, body: unknown, cache = "no-store") =>
  Response.json(body, { status, headers: { "Cache-Control": cache } });

function cleanName(raw: unknown, fallback = "Player"): string {
  const s = String(raw ?? "")
    .replace(/[<>\r\n\t]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 20);
  return s || fallback;
}

function genCode(): string {
  let out = "";
  for (let i = 0; i < 4; i++) out += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  return out;
}

function parseJson<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function loadRoom(code: string): Promise<{
  meta: RoomMeta;
  moves: Move[];
  aim: AimState | null;
  presence: Record<string, PresenceRecord>;
} | null> {
  const [raw] = await pipe([["HGETALL", roomKey(code)]]);
  const h = hash(raw);
  if (!h.meta) return null;
  const meta = parseJson<RoomMeta | null>(h.meta, null);
  if (!meta) return null;
  const moves = parseJson<Move[]>(h.moves, []);
  const aim = parseJson<AimState | null>(h.aim, null);
  const presence: Record<string, PresenceRecord> = {};
  for (const [k, v] of Object.entries(h)) {
    if (k.startsWith("p:")) {
      const rec = parseJson<PresenceRecord | null>(v, null);
      if (rec) presence[k.slice(2)] = rec;
    }
  }
  return { meta, moves, aim, presence };
}

async function listPlayerGames(pid: string) {
  if (!PID_RE.test(pid)) return [];
  const [codesRaw] = await pipe([["SMEMBERS", playerKey(pid)]]);
  const codes = Array.isArray(codesRaw) ? codesRaw.map(String).filter((c) => ROOM_RE.test(c)) : [];
  if (!codes.length) return [];

  const rows = await pipe(codes.map((c) => ["HGET", roomKey(c), "summary"]));
  const stale: string[] = [];
  const games: {
    code: string;
    status: string;
    enableRiver: boolean;
    turnNumber: number;
    currentPlayerName: string;
    isMyTurn: boolean;
    playerNames: string[];
    winnerNames: string[];
    updatedAt: number;
  }[] = [];

  for (let i = 0; i < codes.length; i++) {
    const raw = rows[i];
    if (typeof raw !== "string") {
      stale.push(codes[i]);
      continue;
    }
    const sum = parseJson<RoomSummary | null>(raw, null);
    if (!sum) {
      stale.push(codes[i]);
      continue;
    }
    games.push({
      code: sum.code,
      status: sum.status,
      enableRiver: sum.enableRiver,
      turnNumber: sum.turnNumber,
      currentPlayerName: sum.currentPlayerName,
      isMyTurn: sum.status === "playing" && sum.currentPlayerPid === pid,
      playerNames: sum.playerNames,
      winnerNames: sum.winnerNames,
      updatedAt: sum.updatedAt,
    });
  }

  if (stale.length) {
    pipe([["SREM", playerKey(pid), ...stale]]).catch(() => {});
  }

  // Sort: your turn first, then lobby, then waiting on others, then finished; newest first within each group
  const rank = (g: (typeof games)[number]) =>
    g.isMyTurn ? 0 : g.status === "lobby" ? 1 : g.status === "playing" ? 2 : 3;
  games.sort((a, b) => rank(a) - rank(b) || b.updatedAt - a.updatedAt);
  return games.slice(0, 20);
}

export async function GET(request: Request) {
  if (!hasStore()) return reply(503, { ok: false, error: "Online store not configured." });
  const sp = new URL(request.url).searchParams;
  const action = sp.get("action") || "";
  const pid = sp.get("pid") || "";
  const roomParam = (sp.get("room") || "").toUpperCase();

  try {
    if (action === "promo") {
      const promo = await getTopOtherGames(3);
      return reply(200, { ok: true, ...promo }, "public, s-maxage=60");
    }

    if (action === "my_games") {
      if (!PID_RE.test(pid)) return reply(400, { ok: false, error: "Invalid player id." });
      const [games, promo] = await Promise.all([listPlayerGames(pid), getTopOtherGames(3)]);
      return reply(200, { ok: true, games, promo });
    }

    if (!ROOM_RE.test(roomParam)) return reply(400, { ok: false, error: "Invalid room code." });
    const loaded = await loadRoom(roomParam);
    if (!loaded) return reply(404, { ok: false, error: "Room not found." });

    const viewerPid = PID_RE.test(pid) ? pid : null;
    const now = Date.now();
    const state = buildPublicState(loaded.meta, loaded.moves, loaded.aim, loaded.presence, viewerPid, now);
    const [myGames, promo] = await Promise.all([
      viewerPid ? listPlayerGames(viewerPid) : Promise.resolve([]),
      getTopOtherGames(3),
    ]);
    return reply(200, { ok: true, state, myGames, promo });
  } catch (e) {
    return reply(502, { ok: false, error: e instanceof Error ? e.message : "Store error" });
  }
}

export async function POST(request: Request) {
  if (!hasStore()) return reply(503, { ok: false, error: "Online store not configured." });
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return reply(400, { ok: false, error: "Invalid JSON." });
  }

  const action = String(body.action || "");
  const pid = String(body.pid || "");
  if (!PID_RE.test(pid)) return reply(400, { ok: false, error: "Invalid player id." });
  const now = Date.now();

  try {
    if (action === "create") {
      const name = cleanName(body.name, "Host");
      const enableRiver = body.enableRiver !== false;
      let code = "";
      for (let attempt = 0; attempt < 8; attempt++) {
        const candidate = genCode();
        const [exists] = await pipe([["EXISTS", roomKey(candidate)]]);
        if (!exists) {
          code = candidate;
          break;
        }
      }
      if (!code) return reply(500, { ok: false, error: "Could not allocate room code." });

      const meta: RoomMeta = {
        code,
        hostPid: pid,
        status: "lobby",
        enableRiver,
        seed: randomInt(1, 2_000_000_000),
        createdAt: now,
        updatedAt: now,
        v: 1,
        seats: [{ pid, name, joinedAt: now }],
      };
      const summary = buildRoomSummary(meta, null);
      const pres: PresenceRecord = { name, seat: 0, hidden: false, at: now };
      await pipe([
        ["HSET", roomKey(code), "meta", JSON.stringify(meta), "moves", "[]", "summary", JSON.stringify(summary), "p:" + pid, JSON.stringify(pres)],
        ["EXPIRE", roomKey(code), ROOM_TTL],
        ["SADD", playerKey(pid), code],
        ["EXPIRE", playerKey(pid), ROOM_TTL],
      ]);
      const state = buildPublicState(meta, [], null, { [pid]: pres }, pid, now);
      const myGames = await listPlayerGames(pid);
      return reply(200, { ok: true, state, myGames });
    }

    const code = String(body.room || "").toUpperCase();
    if (!ROOM_RE.test(code)) return reply(400, { ok: false, error: "Invalid room code." });
    const loaded = await loadRoom(code);
    if (!loaded) return reply(404, { ok: false, error: "Room not found." });
    const { meta, moves, aim, presence } = loaded;

    if (action === "join") {
      const name = cleanName(body.name, "Player");
      let seatIdx = meta.seats.findIndex((s) => s.pid === pid);
      const cmds: Cmd[] = [];
      let changed = false;

      if (seatIdx >= 0) {
        if (meta.seats[seatIdx].name !== name) {
          meta.seats[seatIdx].name = name;
          changed = true;
        }
      } else if (meta.status === "lobby" && meta.seats.length < 5) {
        seatIdx = meta.seats.length;
        meta.seats.push({ pid, name, joinedAt: now });
        changed = true;
      }

      const pres: PresenceRecord = { name, seat: seatIdx >= 0 ? seatIdx : null, hidden: false, at: now };
      presence[pid] = pres;

      if (changed) {
        meta.v += 1;
        meta.updatedAt = now;
        const engine = meta.status === "lobby" ? null : replayEngine(meta, moves);
        const summary = buildRoomSummary(meta, engine);
        cmds.push(["HSET", roomKey(code), "meta", JSON.stringify(meta), "summary", JSON.stringify(summary), "p:" + pid, JSON.stringify(pres)]);
        if (seatIdx >= 0) {
          cmds.push(["SADD", playerKey(pid), code], ["EXPIRE", playerKey(pid), ROOM_TTL]);
        }
        cmds.push(["PUBLISH", channelKey(code), JSON.stringify({ t: "state", v: meta.v })]);
      } else {
        cmds.push(["HSET", roomKey(code), "p:" + pid, JSON.stringify(pres)]);
        if (seatIdx >= 0) {
          cmds.push(["SADD", playerKey(pid), code], ["EXPIRE", playerKey(pid), ROOM_TTL]);
        }
        cmds.push([
          "PUBLISH",
          channelKey(code),
          JSON.stringify({ t: "presence", alias: pidAlias(pid), seat: seatIdx >= 0 ? seatIdx : null, name, hidden: false, offline: false, at: now }),
        ]);
      }
      cmds.push(["EXPIRE", roomKey(code), ROOM_TTL]);
      await pipe(cmds);

      const state = buildPublicState(meta, moves, aim, presence, pid, now);
      const myGames = await listPlayerGames(pid);
      return reply(200, { ok: true, state, myGames });
    }

    if (action === "update_settings") {
      if (meta.status !== "lobby") return reply(409, { ok: false, error: "Game already started." });
      if (meta.hostPid !== pid) return reply(403, { ok: false, error: "Only the host can change settings." });
      meta.enableRiver = Boolean(body.enableRiver);
      meta.v += 1;
      meta.updatedAt = now;
      const summary = buildRoomSummary(meta, null);
      await pipe([
        ["HSET", roomKey(code), "meta", JSON.stringify(meta), "summary", JSON.stringify(summary)],
        ["EXPIRE", roomKey(code), ROOM_TTL],
        ["PUBLISH", channelKey(code), JSON.stringify({ t: "state", v: meta.v })],
      ]);
      const state = buildPublicState(meta, moves, aim, presence, pid, now);
      return reply(200, { ok: true, state });
    }

    if (action === "start") {
      if (meta.status !== "lobby") return reply(409, { ok: false, error: "Game already started." });
      if (meta.hostPid !== pid) return reply(403, { ok: false, error: "Only the host can start the game." });
      if (meta.seats.length < 2) return reply(400, { ok: false, error: "Need at least 2 players to start." });
      meta.status = "playing";
      meta.seed = randomInt(1, 2_000_000_000);
      meta.v += 1;
      meta.updatedAt = now;
      const engine = replayEngine(meta, []);
      const summary = buildRoomSummary(meta, engine);
      await pipe([
        ["HSET", roomKey(code), "meta", JSON.stringify(meta), "moves", "[]", "summary", JSON.stringify(summary)],
        ["HDEL", roomKey(code), "aim"],
        ["EXPIRE", roomKey(code), ROOM_TTL],
        ["PUBLISH", channelKey(code), JSON.stringify({ t: "state", v: meta.v })],
      ]);
      const state = buildPublicState(meta, [], null, presence, pid, now);
      const myGames = await listPlayerGames(pid);
      return reply(200, { ok: true, state, myGames });
    }

    if (action === "move") {
      const res = validateAndApplyMove(meta, moves, pid, body.move);
      if (!res.ok) return reply(res.status, { ok: false, error: res.error });
      meta.status = res.finished ? "finished" : "playing";
      meta.v += 1;
      meta.updatedAt = now;
      const summary = buildRoomSummary(meta, res.engine);
      const seatIdx = meta.seats.findIndex((s) => s.pid === pid);
      const pres: PresenceRecord = {
        name: meta.seats[seatIdx]?.name || "Player",
        seat: seatIdx,
        hidden: false,
        at: now,
      };
      presence[pid] = pres;

      await pipe([
        [
          "HSET",
          roomKey(code),
          "meta",
          JSON.stringify(meta),
          "moves",
          JSON.stringify(res.newMoves),
          "summary",
          JSON.stringify(summary),
          "p:" + pid,
          JSON.stringify(pres),
        ],
        ["HDEL", roomKey(code), "aim"],
        ["EXPIRE", roomKey(code), ROOM_TTL],
        ["PUBLISH", channelKey(code), JSON.stringify({ t: "state", v: meta.v, lastEvents: res.events })],
      ]);
      const state = buildPublicState(meta, res.newMoves, null, presence, pid, now, res.events);
      const [myGames, promo] = await Promise.all([listPlayerGames(pid), getTopOtherGames(3)]);
      return reply(200, { ok: true, state, myGames, promo });
    }

    if (action === "aim") {
      if (meta.status !== "playing") return reply(200, { ok: true });
      const seatIdx = meta.seats.findIndex((s) => s.pid === pid);
      if (seatIdx < 0) return reply(403, { ok: false, error: "Not seated." });
      const active = Boolean(body.active);
      const nextAim: AimState | null = active
        ? {
            seat: seatIdx,
            alias: pidAlias(pid),
            name: meta.seats[seatIdx].name,
            x: Number(body.x) || 0,
            y: Number(body.y) || 0,
            rot: ((Number(body.rot) || 0) % 4 + 4) % 4,
            legal: Boolean(body.legal),
            active: true,
            at: now,
          }
        : null;
      const cmds: Cmd[] = nextAim
        ? [["HSET", roomKey(code), "aim", JSON.stringify(nextAim)]]
        : [["HDEL", roomKey(code), "aim"]];
      cmds.push(["PUBLISH", channelKey(code), JSON.stringify({ t: "aim", aim: nextAim })]);
      await pipe(cmds);
      return reply(200, { ok: true });
    }

    if (action === "heartbeat") {
      const seatIdx = meta.seats.findIndex((s) => s.pid === pid);
      const name = seatIdx >= 0 ? meta.seats[seatIdx].name : cleanName(body.name, "Spectator");
      const hidden = Boolean(body.hidden);
      const offline = Boolean(body.offline);
      const pres: PresenceRecord = { name, seat: seatIdx >= 0 ? seatIdx : null, hidden, offline, at: now };
      await pipe([
        ["HSET", roomKey(code), "p:" + pid, JSON.stringify(pres)],
        ["EXPIRE", roomKey(code), ROOM_TTL],
        [
          "PUBLISH",
          channelKey(code),
          JSON.stringify({ t: "presence", alias: pidAlias(pid), seat: seatIdx >= 0 ? seatIdx : null, name, hidden, offline, at: now }),
        ],
      ]);
      return reply(200, { ok: true, serverNow: now });
    }

    if (action === "leave") {
      const seatIdx = meta.seats.findIndex((s) => s.pid === pid);
      if (meta.status === "lobby" && seatIdx >= 0 && meta.hostPid !== pid) {
        meta.seats.splice(seatIdx, 1);
        meta.v += 1;
        meta.updatedAt = now;
        const summary = buildRoomSummary(meta, null);
        await pipe([
          ["HSET", roomKey(code), "meta", JSON.stringify(meta), "summary", JSON.stringify(summary)],
          ["HDEL", roomKey(code), "p:" + pid],
          ["SREM", playerKey(pid), code],
          ["PUBLISH", channelKey(code), JSON.stringify({ t: "state", v: meta.v })],
        ]);
      } else {
        await pipe([["SREM", playerKey(pid), code]]);
      }
      return reply(200, { ok: true });
    }

    return reply(400, { ok: false, error: "Unknown action." });
  } catch (e) {
    return reply(502, { ok: false, error: e instanceof Error ? e.message : "Store error" });
  }
}

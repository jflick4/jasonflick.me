// Word Clash (public/upwords/, source github.com/jflick4/upwords) online games between two browsers.
// No accounts: each browser makes up a random player id (pid) and keeps it. Whoever holds a seat's pid plays that seat.
// One Redis hash per game, wc:g:<id>, kept 60 days after its last write:
//   mode      "clash" | "classic"
//   seats     JSON [pid0, pid1|null]       (never sent to browsers; they only learn which seat is theirs)
//   names     JSON [name0, name1]
//   state     the game's full state as JSON, written by whoever just moved
//   v         state version, bumped on every move (moves carry the version they were based on, so a stale phone can't overwrite)
//   h0 / h1   last time each seat's page checked in (ms): "here now" dots
//   r         last reaction JSON {s: seat, e: emoji, n: counter}
//   next      id of the rematch, once someone starts one
// Uses the same Redis as Parking Lot FC (Upstash REST or REDIS_URL).
import { createClient } from "redis";
import { randomInt } from "crypto";

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Obj = { [k: string]: Json };
type Store = { kind: "rest"; url: string; token: string } | { kind: "tcp"; url: string };

const TTL = 60 * 24 * 3600;
const ID_RE = /^[a-z0-9]{8}$/;
const PID_RE = /^[a-z0-9]{12,32}$/;
const MODES = ["clash", "classic"];
const EMOJI = ["👏", "❤️", "🔥", "😅", "😮", "😂", "🤔", "👋"];
const MAX_STATE = 120 * 1024;
const K = (id: string) => "wc:g:" + id;

function store(): Store | null {
  const env = process.env;
  for (const [u, t] of [["KV_REST_API_URL", "KV_REST_API_TOKEN"], ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"]]) {
    if (env[u] && env[t]) return { kind: "rest", url: env[u]!, token: env[t]! };
  }
  const keys = Object.keys(env);
  for (const k of keys) {
    if (/(KV_REST_API|REDIS_REST)_URL$/.test(k)) {
      const t = k.replace(/URL$/, "TOKEN");
      if (env[k] && env[t]) return { kind: "rest", url: env[k]!, token: env[t]! };
    }
  }
  for (const k of keys) {
    if (/_URL$/.test(k) && /^https:\/\/[a-z0-9.-]+\.upstash\.io\/?$/i.test(env[k] || "")) {
      const t = k.replace(/URL$/, "TOKEN");
      if (env[t]) return { kind: "rest", url: env[k]!, token: env[t]! };
    }
  }
  for (const k of ["REDIS_URL", "KV_URL", ...keys.filter((k) => /REDIS_URL$/.test(k)), ...keys]) {
    if (env[k] && /^rediss?:\/\//.test(env[k]!)) return { kind: "tcp", url: env[k]! };
  }
  return null;
}

type Tcp = { sendCommand(args: string[]): Promise<unknown> };
let tcp: Promise<Tcp> | null = null;
function tcpClient(url: string): Promise<Tcp> {
  if (!tcp) {
    const c = createClient({ url, RESP: 2, socket: { connectTimeout: 5000, reconnectStrategy: false } });
    c.on("error", () => { tcp = null; c.destroy(); });
    const p: Promise<Tcp> = c.connect().then(() => c as unknown as Tcp).catch((e) => { tcp = null; throw e; });
    tcp = p;
    return p;
  }
  return tcp;
}

async function pipe(R: Store, cmds: (string | number)[][]): Promise<Json[]> {
  if (R.kind === "tcp") {
    const c = await tcpClient(R.url);
    return (await Promise.all(cmds.map((cmd) => c.sendCommand(cmd.map(String))))) as unknown as Json[];
  }
  const r = await fetch(R.url.replace(/\/$/, "") + "/pipeline", {
    method: "POST",
    headers: { Authorization: "Bearer " + R.token, "Content-Type": "application/json" },
    body: JSON.stringify(cmds.map((c) => c.map(String))),
    cache: "no-store",
  });
  if (!r.ok) throw new Error("redis http " + r.status);
  const out = (await r.json()) as { result?: Json; error?: string }[];
  return out.map((o) => {
    if (o && o.error) throw new Error("redis: " + o.error);
    return o ? (o.result ?? null) : null;
  });
}

// A move lands only if it was based on the current version and comes from a seated player. Atomic in Redis.
const MOVE_LUA = `
if redis.call('EXISTS', KEYS[1]) == 0 then return {-1, 0} end
local v = tonumber(redis.call('HGET', KEYS[1], 'v') or '0')
if v ~= tonumber(ARGV[1]) then return {0, v} end
local seats = cjson.decode(redis.call('HGET', KEYS[1], 'seats'))
local s = -1
if seats[1] == ARGV[3] then s = 0 elseif seats[2] == ARGV[3] then s = 1 end
if s < 0 then return {-2, v} end
redis.call('HSET', KEYS[1], 'state', ARGV[2], 'v', v + 1, 'at', ARGV[4], 'h' .. s, ARGV[4])
redis.call('EXPIRE', KEYS[1], ARGV[5])
return {1, v + 1}`;

const isObj = (x: unknown): x is Obj => !!x && typeof x === "object" && !Array.isArray(x);
function parse(s: Json | undefined): Json {
  if (typeof s !== "string") return null;
  try { return JSON.parse(s) as Json; } catch { return null; }
}
function toObj(v: Json): Record<string, string> {
  const o: Record<string, string> = {};
  if (Array.isArray(v)) for (let i = 0; i + 1 < v.length; i += 2) o[String(v[i])] = String(v[i + 1]);
  return o;
}
const cleanName = (s: unknown) => String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 16);
const newId = () => Array.from({ length: 8 }, () => "abcdefghjkmnpqrstuvwxyz23456789"[randomInt(31)]).join("");
const reply = (code: number, body: Obj) => Response.json(body, { status: code, headers: { "Cache-Control": "no-store" } });

type Game = { seats: (string | null)[]; names: string[]; mode: string; v: number; at: number; h: number[]; r: Json; next: string | null; state: string | null };
function gameOf(h: Record<string, string>): Game | null {
  if (!h.seats) return null;
  const seats = parse(h.seats), names = parse(h.names);
  return {
    seats: Array.isArray(seats) ? seats.map((x) => (typeof x === "string" ? x : null)) : [null, null],
    names: Array.isArray(names) ? names.map((x) => cleanName(x)) : ["", ""],
    mode: h.mode || "clash",
    v: Number(h.v || 0),
    at: Number(h.at || 0),
    h: [Number(h.h0 || 0), Number(h.h1 || 0)],
    r: parse(h.r),
    next: h.next || null,
    state: h.state ?? null,
  };
}
/** What a browser may see: names, which seat is theirs, who's around. Never the other player's id. */
function view(id: string, g: Game, pid: string, now: number): Obj {
  const seat = g.seats[0] === pid ? 0 : g.seats[1] === pid ? 1 : -1;
  return {
    id, mode: g.mode, v: g.v, at: g.at, names: g.names, seat,
    open: g.seats[1] == null,                                   // seat 2 is still waiting for a friend
    here: g.h.map((t) => now - t < 15000),
    r: g.r, next: g.next,
  };
}
/** Lobby chip for "my games": whose move, scores, how it stands. Read from the stored state without trusting its shape. */
function summary(id: string, g: Game, pid: string, now: number): Obj {
  const out = view(id, g, pid, now);
  const s = parse(g.state);
  if (isObj(s)) {
    out.turn = typeof s.currentPlayer === "number" ? s.currentPlayer : 0;
    out.phase = typeof s.phase === "string" ? s.phase : "";
    const pl = Array.isArray(s.players) ? s.players : [];
    out.score = [0, 1].map((i) => (isObj(pl[i]) && typeof (pl[i] as Obj).score === "number" ? ((pl[i] as Obj).score as number) : 0));
  }
  return out;
}

async function load(R: Store, id: string): Promise<Game | null> {
  return gameOf(toObj((await pipe(R, [["HGETALL", K(id)]]))[0]));
}

async function run(R: Store, b: Obj): Promise<[number, Obj]> {
  const pid = String(b.pid), now = Date.now();
  const id = String(b.id ?? "");
  switch (b.op) {
    case "create":
    case "rematch": {
      const name = cleanName(b.name) || "Player 1";
      let seats: (string | null)[] = [pid, null], names = [name, ""], mode = MODES.includes(String(b.mode)) ? String(b.mode) : "clash";
      let old: Game | null = null;
      if (b.op === "rematch") {
        if (!ID_RE.test(id)) return [400, { error: "bad id" }];
        old = await load(R, id);
        if (!old) return [404, { error: "no such game" }];
        const s = old.seats.indexOf(pid);
        if (s < 0) return [403, { error: "not your game" }];
        if (old.next) return [200, { id: old.next }];         // the other player beat you to it: join theirs
        // the rematch keeps both players, with whoever asked going first
        seats = [pid, old.seats[1 - s]];
        names = [old.names[s] || name, old.names[1 - s] || ""];
        if (!b.mode) mode = old.mode;
      }
      const state = typeof b.state === "string" ? b.state : null;
      if (state && state.length > MAX_STATE) return [400, { error: "state too big" }];
      const gid = newId();
      const f: (string | number)[] = ["HSET", K(gid), "seats", JSON.stringify(seats), "names", JSON.stringify(names), "mode", mode, "v", state ? 1 : 0, "at", now, "h0", now];
      if (state) f.push("state", state);
      const cmds: (string | number)[][] = [f, ["EXPIRE", K(gid), TTL]];
      if (old) cmds.push(["HSETNX", K(id), "next", gid]);
      const out = await pipe(R, cmds);
      if (old && Number(out[2]) === 0) {                         // lost a race with the other player's rematch
        await pipe(R, [["DEL", K(gid)]]);
        const again = await load(R, id);
        return [200, { id: again?.next || gid }];
      }
      return [200, { id: gid, v: state ? 1 : 0 }];
    }
    case "get": {
      if (!ID_RE.test(id)) return [400, { error: "bad id" }];
      const g = await load(R, id);
      if (!g) return [404, { error: "no such game" }];
      const seat = g.seats.indexOf(pid);
      if (seat >= 0) { await pipe(R, [["HSET", K(id), "h" + seat, now]]); g.h[seat] = now; }
      const out = view(id, g, pid, now);
      if (Number(b.v) !== g.v && g.state) out.state = g.state;   // only send the board when it changed
      return [200, out];
    }
    case "join": {
      // Take the open seat. Asking again from the same browser is fine; a full game answers 409 with the names,
      // so a returning player on a new phone can say which one they are ("claim").
      if (!ID_RE.test(id)) return [400, { error: "bad id" }];
      const g = await load(R, id);
      if (!g) return [404, { error: "no such game" }];
      const name = cleanName(b.name) || "Player 2";
      const mine = g.seats.indexOf(pid);
      if (mine >= 0) return [200, { seat: mine }];
      if (g.seats[1] != null) return [409, { error: "full", names: g.names }];
      g.seats[1] = pid; g.names[1] = name;
      await pipe(R, [["HSET", K(id), "seats", JSON.stringify(g.seats), "names", JSON.stringify(g.names), "h1", now], ["EXPIRE", K(id), TTL]]);
      return [200, { seat: 1 }];
    }
    case "claim": {
      if (!ID_RE.test(id)) return [400, { error: "bad id" }];
      const s = Number(b.seat);
      if (s !== 0 && s !== 1) return [400, { error: "bad seat" }];
      const g = await load(R, id);
      if (!g) return [404, { error: "no such game" }];
      g.seats[s] = pid;
      await pipe(R, [["HSET", K(id), "seats", JSON.stringify(g.seats), "h" + s, now]]);
      return [200, { seat: s }];
    }
    case "move": {
      if (!ID_RE.test(id)) return [400, { error: "bad id" }];
      const state = b.state;
      if (typeof state !== "string" || state.length > MAX_STATE || !isObj(parse(state))) return [400, { error: "bad state" }];
      const out = await pipe(R, [["EVAL", MOVE_LUA, 1, K(id), Number(b.base) || 0, state, pid, now, TTL]]);
      const r = Array.isArray(out[0]) ? out[0].map(Number) : [-1, 0];
      if (r[0] === -1) return [404, { error: "no such game" }];
      if (r[0] === -2) return [403, { error: "not your game" }];
      if (r[0] === 0) return [409, { error: "stale", v: r[1] }];
      return [200, { v: r[1] }];
    }
    case "name": {
      if (!ID_RE.test(id)) return [400, { error: "bad id" }];
      const g = await load(R, id);
      if (!g) return [404, { error: "no such game" }];
      const s = g.seats.indexOf(pid), name = cleanName(b.name);
      if (s < 0 || !name) return [400, { error: "can't rename" }];
      g.names[s] = name;
      await pipe(R, [["HSET", K(id), "names", JSON.stringify(g.names)]]);
      return [200, { ok: true }];
    }
    case "react": {
      if (!ID_RE.test(id)) return [400, { error: "bad id" }];
      const e = String(b.e);
      if (!EMOJI.includes(e)) return [400, { error: "bad emoji" }];
      const g = await load(R, id);
      if (!g) return [404, { error: "no such game" }];
      const s = g.seats.indexOf(pid);
      if (s < 0) return [403, { error: "not your game" }];
      const n = (isObj(g.r) ? Number(g.r.n) || 0 : 0) + 1;
      await pipe(R, [["HSET", K(id), "r", JSON.stringify({ s, e, n })]]);
      return [200, { n }];
    }
    case "list": {
      const ids = Array.isArray(b.ids) ? b.ids.filter((x): x is string => typeof x === "string" && ID_RE.test(x)).slice(0, 30) : [];
      if (!ids.length) return [200, { games: [] }];
      const out = await pipe(R, ids.map((g) => ["HGETALL", K(g)]));
      const games: Obj[] = [];
      ids.forEach((gid, i) => {
        const g = gameOf(toObj(out[i]));
        if (g) games.push(summary(gid, g, pid, now));
        else games.push({ id: gid, gone: true });
      });
      return [200, { games }];
    }
  }
  return [400, { error: "bad op" }];
}

export async function GET() {
  return reply(200, { ok: true, store: !!store() });
}

export async function POST(request: Request) {
  const R = store();
  if (!R) return reply(503, { error: "no-store" });
  let b: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_STATE + 4096) return reply(400, { error: "too big" });
    b = JSON.parse(text);
  } catch { return reply(400, { error: "bad json" }); }
  if (!isObj(b) || !PID_RE.test(String(b.pid ?? ""))) return reply(400, { error: "bad player id" });
  try {
    const [code, body] = await run(R, b);
    return reply(code, body);
  } catch { return reply(502, { error: "store unavailable" }); }
}

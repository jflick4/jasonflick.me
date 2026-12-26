// Word Clash (public/upwords/, source github.com/jflick4/upwords) online games between two browsers.
// No accounts: each browser makes up a random player id (pid) and keeps it. Whoever holds a seat's pid plays that seat.
// One Redis hash per game, wc:g:<id>, kept 60 days after its last write:
//   mode      "clash" | "classic"
//   seats     JSON [pid0, pid1|null]       (never sent to browsers; they only learn which seat is theirs)
//   names     JSON [name0, name1]
//   state     the game's full state as JSON, written by whoever just moved
//   v         state version, bumped on every move (moves carry the version they were based on, so a stale phone can't overwrite)
//   p0 / p1   Clash only: each seat's locked-in move for the round on the board (JSON plan). Kept out of the shared state so
//             both players can move at the same time; the other seat only learns that it's in, until both are.
//   pv0 / pv1 the state version each plan was made for (a plan for an older version is over and ignored)
//   no        this game's number among the two players' games ("Mom, game 2"), kept so a rematch or a new phone can reuse it
//   h0 / h1   last time each seat's page checked in (ms): "here now" dots
//   r         last reaction JSON {s: seat, e: emoji, n: counter}
//   next      id of the rematch, once someone starts one
// And one hash per pair of players, wc:p:<pid>:<pid>: game id -> number, for the games they have going. Both players read
// their numbers from it, so "game 2" is the same game on both screens.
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
const pairKey = (seats: (string | null)[]) =>
  seats[0] && seats[1] && seats[0] !== seats[1] ? "wc:p:" + [...seats].sort().join(":") : null;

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
if ARGV[6] == '1' and redis.call('HGET', KEYS[1], 'pv1') == tostring(v) then
  redis.call('HSET', KEYS[1], 'pv1', v + 1)
end
redis.call('EXPIRE', KEYS[1], ARGV[5])
return {1, v + 1}`;

// Lock in one seat's Clash move for the board at version ARGV[1]. The first one a seat sends stands, so a phone that
// retries after losing its connection can't change it. Atomic, so two moves at the same instant both count.
const PLAN_LUA = `
if redis.call('EXISTS', KEYS[1]) == 0 then return {-1, 0} end
local v = tonumber(redis.call('HGET', KEYS[1], 'v') or '0')
if v ~= tonumber(ARGV[1]) or v == 0 then return {0, v} end
local seats = cjson.decode(redis.call('HGET', KEYS[1], 'seats'))
local s = -1
if seats[1] == ARGV[3] then s = 0 elseif seats[2] == ARGV[3] then s = 1 end
if s < 0 then return {-2, v} end
if redis.call('HGET', KEYS[1], 'pv' .. s) ~= tostring(v) then
  redis.call('HSET', KEYS[1], 'p' .. s, ARGV[2], 'pv' .. s, v, 'at', ARGV[4])
end
redis.call('HSET', KEYS[1], 'h' .. s, ARGV[4])
redis.call('EXPIRE', KEYS[1], ARGV[5])
return {1, v}`;

// Give a game its number: the one it had if that's free, otherwise the lowest free one. Atomic, so both players asking at
// once get the same answer.
const NUMBER_LUA = `
local mine = redis.call('HGET', KEYS[1], ARGV[1])
if not mine then
  local used = {}
  for _, n in ipairs(redis.call('HVALS', KEYS[1])) do used[tonumber(n)] = true end
  local n = tonumber(ARGV[2])
  if n < 1 or used[n] then n = 1 while used[n] do n = n + 1 end end
  mine = tostring(n)
  redis.call('HSET', KEYS[1], ARGV[1], mine)
  redis.call('HSET', KEYS[2], 'no', mine)
end
redis.call('EXPIRE', KEYS[1], ARGV[3])
return tonumber(mine)`;

// Hand seat 0's locked-in move to a page from before both-at-once play (see forOldPage).
const HANDOVER_LUA = `
if redis.call('HGET', KEYS[1], 'v') ~= ARGV[1] then return 0 end
if redis.call('HGET', KEYS[1], 'pv0') ~= ARGV[1] or redis.call('HGET', KEYS[1], 'pv1') == ARGV[1] then return 0 end
redis.call('HSET', KEYS[1], 'state', ARGV[2], 'v', tonumber(ARGV[1]) + 1)
return 1`;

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

type Game = { seats: (string | null)[]; names: string[]; mode: string; v: number; at: number; h: number[]; r: Json; next: string | null; state: string | null; plans: (Obj | null)[]; no: number };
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
    plans: [0, 1].map((i) => {
      const p = h["pv" + i] !== undefined && h["pv" + i] === (h.v || "0") ? parse(h["p" + i]) : null;
      return isObj(p) ? p : null;
    }),
    no: Number(h.no || 0),
  };
}
const phaseOf = (g: Game): string => { const s = parse(g.state ?? undefined); return isObj(s) && typeof s.phase === "string" ? s.phase : ""; };
/** Clash: which seats have locked in this round. Seat 0 also counts when an older page saved its move in the state itself. */
function readyOf(g: Game, phase: string): [boolean, boolean] {
  return [!!g.plans[0] || phase === "clash_pass" || phase === "clash_p2", !!g.plans[1]];
}

/** A locked-in Clash move: letters played, letters swapped or a pass, plus coins spent on hints. Null if it isn't one. */
function cleanPlan(x: unknown): Obj | null {
  if (!isObj(x)) return null;
  const letter = (l: unknown): l is string => typeof l === "string" && /^[A-Z]$/.test(l);
  const c = Math.max(0, Math.min(999, Math.floor(Number(x.c) || 0)));
  if (x.k === "skip") return { k: "skip", c };
  if (x.k === "swap") {
    const t = Array.isArray(x.t) ? x.t : [];
    return t.length > 0 && t.length <= 7 && t.every(letter) ? { k: "swap", t, c } : null;
  }
  if (x.k === "play") {
    const m = Array.isArray(x.m) ? x.m : [];
    const ok = m.length > 0 && m.length <= 7 && m.every((p) => isObj(p) && letter(p.letter) &&
      [p.row, p.col].every((n) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 9));
    return ok ? { k: "play", m: m.map((p) => { const q = p as Obj; return { row: q.row, col: q.col, letter: q.letter }; }), c } : null;
  }
  return null;
}

/**
 * Pages opened before both-at-once play still take Clash rounds one after the other: seat 1 waits for a state that says
 * seat 0 has gone. When such a page asks and seat 0 has locked in, write that state, so a game that is open on
 * someone's screen when a new version goes live carries on without a refresh. Safe to drop once no such pages are left.
 */
function forOldPage(g: Game): string | null {
  const s = parse(g.state ?? undefined), plan = g.plans[0];
  if (!isObj(s) || !plan || g.plans[1] || (s.phase !== "clash_p1" && s.phase !== "clash_reveal")) return null;
  const pl = Array.isArray(s.players) ? s.players : [];
  const me = pl[0];
  if (!isObj(me) || !Array.isArray(me.hand) || !Array.isArray(s.tileBag)) return null;
  const hand = [...me.hand], bag = [...s.tileBag];
  const take = (l: Json) => { const i = hand.indexOf(l); if (i < 0) return false; hand.splice(i, 1); return true; };
  let moves: Json[] = [];
  if (plan.k === "play") {
    moves = plan.m as Json[];
    if (!moves.every((p) => take((p as Obj).letter))) return null;
  } else if (plan.k === "swap") {
    const t = plan.t as Json[];
    if (t.length > bag.length || !t.every(take)) return null;
    for (let i = 0; i < t.length; i++) hand.push(...bag.splice(randomInt(bag.length), 1));
    bag.push(...t);
  }
  const fresh = s.phase === "clash_reveal";
  const old = s.clashResult;
  return JSON.stringify({
    ...s,
    players: [{ ...me, hand, coins: Math.max(0, (Number(me.coins) || 0) - (Number(plan.c) || 0)) }, pl[1]],
    tileBag: bag,
    phase: "clash_pass",
    currentPlayer: 1,
    boardBeforeClash: fresh ? s.board : s.boardBeforeClash,
    hotCells: fresh ? (isObj(old) && Array.isArray(old.conflictCells) ? old.conflictCells : []) : s.hotCells,
    clashResult: null,
    placedThisTurn: [],
    selectedHandIndex: null,
    p1ClashMoves: moves,
    swappedThisRound: plan.k === "swap",
    message: "",
  });
}
/** What a browser may see: names, which seat is theirs, who's around. Never the other player's id. */
function view(id: string, g: Game, pid: string, now: number): Obj {
  const seat = g.seats[0] === pid ? 0 : g.seats[1] === pid ? 1 : -1;
  const out: Obj = {
    id, mode: g.mode, v: g.v, at: g.at, names: g.names, seat,
    open: g.seats[1] == null,                                   // seat 2 is still waiting for a friend
    here: g.h.map((t) => now - t < 15000),
    r: g.r, next: g.next,
  };
  if (g.mode === "clash") {
    const ready = readyOf(g, phaseOf(g));
    out.ready = ready;                                          // who has locked in, never what they played...
    if (seat >= 0) {
      out.mine = g.plans[seat];
      out.plans = ready[0] && ready[1] ? g.plans : null;        // ...until both have
    }
  }
  return out;
}
/** Lobby chip for "my games": whose move, scores, how it stands. Read from the stored state without trusting its shape. */
function summary(id: string, g: Game, pid: string, now: number): Obj {
  const out = view(id, g, pid, now);
  const s = parse(g.state);
  if (isObj(s)) {
    out.phase = typeof s.phase === "string" ? s.phase : "";
    const cur = s.currentPlayer === 1 ? 1 : 0, seat = Number(out.seat);
    // Pivot saves "pass_device" with whoever just played still marked current, so it's the other player's move.
    out.turn = out.phase === "pass_device" ? 1 - cur : cur;
    // Clash: it's your move until you've locked in, whatever the other player has done.
    if (g.mode === "clash" && seat >= 0) {
      const ready = readyOf(g, String(out.phase));
      out.turn = !ready[seat] || ready[1 - seat] ? seat : 1 - seat;
    }
    const pl = Array.isArray(s.players) ? s.players : [];
    out.score = [0, 1].map((i) => (isObj(pl[i]) && typeof (pl[i] as Obj).score === "number" ? ((pl[i] as Obj).score as number) : 0));
  }
  return out;
}

/**
 * Numbers for the games `pid` has going, by game id. Only where the same two people have more than one: a single game
 * needs no number. Games from before numbering get theirs the first time either player looks.
 */
async function countUp(R: Store, pid: string, games: [string, Game][], prune: boolean): Promise<Record<string, number>> {
  const going = games.filter(([, g]) => g.seats.includes(pid) && pairKey(g.seats) && phaseOf(g) !== "game_over");
  const keys = [...new Set(going.map(([, g]) => pairKey(g.seats)!))];
  if (!keys.length) return {};
  const got = await pipe(R, keys.map((k) => ["HGETALL", k]));
  const pairs = new Map(keys.map((k, i) => [k, toObj(got[i])]));
  if (prune) {                                                  // forget games that have expired
    const seen = new Set(games.map(([id]) => id));
    const check = keys.flatMap((k) => Object.keys(pairs.get(k)!).filter((id) => !seen.has(id)).map((id) => [k, id]));
    const alive = check.length ? await pipe(R, check.map(([, id]) => ["EXISTS", K(id)])) : [];
    const dead = check.filter((_, i) => !Number(alive[i]));
    for (const [k, id] of dead) delete pairs.get(k)![id];
    if (dead.length) await pipe(R, dead.map(([k, id]) => ["HDEL", k, id]));
  }
  for (const [id, g] of [...going].sort((a, b) => a[1].at - b[1].at)) {
    const k = pairKey(g.seats)!, pair = pairs.get(k)!;
    if (!pair[id]) pair[id] = String((await pipe(R, [["EVAL", NUMBER_LUA, 2, k, K(id), id, g.no, TTL]]))[0]);
  }
  const out: Record<string, number> = {};
  for (const [id, g] of going) {
    const pair = pairs.get(pairKey(g.seats)!)!;
    if (Object.keys(pair).length > 1) out[id] = Number(pair[id]);
  }
  return out;
}

/** The numbers are a nicety: if they can't be had, the game itself still loads. */
async function numbers(R: Store, pid: string, games: [string, Game][], prune = false): Promise<Record<string, number>> {
  try { return await countUp(R, pid, games, prune); } catch { return {}; }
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
      if (old?.no) f.push("no", old.no);                         // a rematch of game 2 is game 2 again, if that's free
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
      let g = await load(R, id);
      if (!g) return [404, { error: "no such game" }];
      const seat = g.seats.indexOf(pid);
      if (g.mode === "clash" && seat === 1 && Number(b.cv || 1) < 2) {
        const st = forOldPage(g);
        if (st) {
          await pipe(R, [["EVAL", HANDOVER_LUA, 1, K(id), String(g.v), st]]);
          g = (await load(R, id)) ?? g;
        }
      }
      if (seat >= 0) { await pipe(R, [["HSET", K(id), "h" + seat, now]]); g.h[seat] = now; }
      const out = view(id, g, pid, now);
      if (seat >= 0) out.no = (await numbers(R, pid, [[id, g]]))[id] ?? null;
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
      const was = pairKey(g.seats);
      g.seats[s] = pid;
      if (was && was !== pairKey(g.seats)) await pipe(R, [["HDEL", was, id]]);   // numbered again with the new phone's games
      await pipe(R, [["HSET", K(id), "seats", JSON.stringify(g.seats), "h" + s, now]]);
      return [200, { seat: s }];
    }
    case "move": {
      if (!ID_RE.test(id)) return [400, { error: "bad id" }];
      const state = b.state;
      const st = typeof state === "string" && state.length <= MAX_STATE ? parse(state) : null;
      if (typeof state !== "string" || !isObj(st)) return [400, { error: "bad state" }];
      // An older page saving seat 0's half of a round: seat 1 may already be locked in, and that still stands.
      const keep = st.phase === "clash_pass" ? 1 : 0;
      const out = await pipe(R, [["EVAL", MOVE_LUA, 1, K(id), Number(b.base) || 0, state, pid, now, TTL, keep]]);
      const r = Array.isArray(out[0]) ? out[0].map(Number) : [-1, 0];
      if (r[0] === -1) return [404, { error: "no such game" }];
      if (r[0] === -2) return [403, { error: "not your game" }];
      if (r[0] === 0) return [409, { error: "stale", v: r[1] }];
      if (st.phase === "game_over") {                            // over: its number is free again
        const g = await load(R, id), k = g && pairKey(g.seats);
        if (k) await pipe(R, [["HDEL", k, id]]);
      }
      return [200, { v: r[1] }];
    }
    case "plan": {
      // Clash: lock in this seat's move for the round. Answers with both moves once both are in; whichever page sees
      // that first works out the round and saves it with "move".
      if (!ID_RE.test(id)) return [400, { error: "bad id" }];
      const plan = cleanPlan(b.plan);
      if (!plan) return [400, { error: "bad plan" }];
      const out = await pipe(R, [
        ["EVAL", PLAN_LUA, 1, K(id), Number(b.base) || 0, JSON.stringify(plan), pid, now, TTL],
        ["HGETALL", K(id)],
      ]);
      const r = Array.isArray(out[0]) ? out[0].map(Number) : [-1, 0];
      const g = gameOf(toObj(out[1]));
      if (r[0] === -1 || !g) return [404, { error: "no such game" }];
      if (r[0] === -2) return [403, { error: "not your game" }];
      if (r[0] === 0) return [409, { error: "stale", v: r[1] }];
      return [200, view(id, g, pid, now)];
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
      const ids = Array.isArray(b.ids) ? b.ids.filter((x): x is string => typeof x === "string" && ID_RE.test(x)).slice(0, 60) : [];
      if (!ids.length) return [200, { games: [] }];
      const out = await pipe(R, ids.map((g) => ["HGETALL", K(g)]));
      const games: Obj[] = [];
      const loaded = ids.map((_, i) => gameOf(toObj(out[i])));
      const no = await numbers(R, pid, ids.flatMap((gid, i): [string, Game][] => (loaded[i] ? [[gid, loaded[i]!]] : [])), true);
      ids.forEach((gid, i) => {
        const g = loaded[i];
        if (g) games.push({ ...summary(gid, g, pid, now), no: no[gid] ?? null });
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

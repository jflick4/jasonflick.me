// Hostile Takeover (public/hostile-takeover/) versus mode: two to four players and a private code.
// There are no accounts: each browser makes up a secret pid and keeps it. The other players only ever see a name.
//   ht:r:<code>  hash, one match, gone a day after the last move
//     n     how many seats, 2 to 4            c0..  who has the seat (hash of pid)   n0..  names   t0..  last seen
//     g r   game and round, from 0            w0..  rounds won                       done  seat that won the match
//     a0..  JSON army for this round          seed  for this round's battle
//     j0..  this seat's one corporate merger of the match, "round:step:legend"
//     bonus what the pot is multiplied by, 1 to 2, from how early the deciding round turned (see turn.ts)
//     stake what each player put up             pot   what was actually taken   paid:<ref>  settled up (see ledger.ts)
//     s0..  each player's "wins:losses:streak"  q0..  what each wants for a rematch: 0 no stake, 1 the same, 2 double
//     v0..  winner each phone reported        vt    when the first report came in
// Every phone runs the same battle from the same seed and armies, so nothing is streamed. An army stays hidden until
// all are in, is checked against the game's own unit list, and a round goes to whoever most phones say won it.
// A merger is pressed mid-fight, so a phone that is already past that step rewinds to it. To make that safe, a merger is
// refused once any phone has reported a result, and a result is refused if it was worked out without every merger.
import { createHash, randomInt } from "crypto";
import "../../../../public/hostile-takeover/units.js";
import { hasStore, hash, one, pipe, type Cmd } from "../midnight-lot/store";
import * as cup from "./cup";
import * as ledger from "./ledger";
import { bonusOf } from "./turn";
import { nameProblem, tidy } from "../midnight-lot/words";

type Unit = { cost: number; secret?: boolean };
type Row = [string, number, number, number];
type Zone = { sx: number; sz: number };
type Match = Record<string, string>;
type Body = Record<string, unknown>;
const { VERSUS, MAPS, DRAW, MERGERS, byId, zone, inZone } = (globalThis as unknown as {
  DATA: { VERSUS: { v: number; seats: number; wins: number[]; max: number[]; rounds: [string, number][] }; DRAW: number; MERGERS: string[]; zone: (n: number, seat: number, round: number) => Zone; inZone: (z: Zone, x: number, y: number, gap: number) => boolean; MAPS: Record<string, { w: number; d: number }>; byId: Record<string, Unit> };
}).DATA;

const PID = /^[a-z0-9]{20,40}$/, CODE = /^[a-z]{5}$/, KEEP = 24 * 3600, ALONE = 25_000, GONE = 45_000, FORFEIT = 180_000;
export const maxDuration = 60;
const R = (code: string) => "ht:r:" + code;
const idOf = (pid: string) => createHash("sha256").update("hostile-takeover:" + pid).digest("hex").slice(0, 16);
const seed = () => randomInt(1, 2_000_000_000);
const roundOf = (r: number) => VERSUS.rounds[Math.min(r, VERSUS.rounds.length - 1)];
const load = async (code: string) => hash(await one("HGETALL", R(code)));

const seatsOf = (m: Match) => Array.from({ length: Number(m.n ?? 2) }, (_, i) => i);
const armiesIn = (m: Match) => seatsOf(m).every((i) => !!m["a" + i]);
const mergersOf = (m: Match) => seatsOf(m).flatMap((by) => { const [r, t, who] = (m["j" + by] ?? "").split(":"); return who && r === m.r ? [{ t: Number(t), by, who }] : []; });
const clear = (m: Match) => ["HDEL", "vt", ...seatsOf(m).flatMap((i) => ["a" + i, "v" + i])];

// These two race each other, so each checks and writes in one step inside Redis. ARGV: seat, game, round, seats, ...
const OPEN = `local k,h=KEYS[1],function(f) return redis.call('HGET',KEYS[1],f) end
if h('g')~=ARGV[2] or h('r')~=ARGV[3] or h('done') then return 0 end
local seen=0 for i=0,ARGV[4]-1 do if not h('a'..i) then return 0 end local j=h('j'..i) if j and string.sub(j,1,#ARGV[3]+1)==ARGV[3]..':' then seen=seen+1 end end `;
const SIGN = OPEN + `for i=0,ARGV[4]-1 do if h('v'..i) then return 0 end end return redis.call('HSETNX',k,'j'..ARGV[1],ARGV[5])`;
const REPORT = OPEN + `if seen~=tonumber(ARGV[5]) then return 0 end redis.call('HSETNX',k,'vt',ARGV[7]) return redis.call('HSETNX',k,'v'..ARGV[1],ARGV[6])`;

const joined = (m: Match) => seatsOf(m).every((i) => m["c" + i] && m["n" + i]);
const refOf = (code: string, m: Match) => `m:${code}:${m.g}`;
// Everybody else has gone and stayed gone: whoever is left may take the match.
const deserted = (m: Match, me: number, now: number) => joined(m) && m.done === undefined && seatsOf(m).every((i) => i === me || now - Number(m["t" + i] ?? 0) > FORFEIT);

function view(code: string, m: Match, me: number, now: number) {
  const r = Number(m.r), [map, budget] = roundOf(r), S = seatsOf(m);
  return {
    code, me, names: S.map((i) => m["n" + i] ?? null), game: Number(m.g), round: r, map, budget, wins: S.map((i) => Number(m["w" + i] ?? 0)), done: m.done === undefined ? null : Number(m.done),
    ready: S.map((i) => !!m["a" + i]), voted: S.map((i) => m["v" + i] !== undefined), away: S.map((i) => i !== me && now - Number(m["t" + i] ?? 0) > 15_000),
    stake: Number(m.stake ?? 0), pot: Number(m.pot ?? 0), bonus: Number(m.bonus ?? 1), again: S.map((i) => (m["q" + i] === undefined ? null : Number(m["q" + i]))), form: S.map((i) => (m["s" + i] ?? "0:0:0").split(":").map(Number)), deserted: deserted(m, me, now),
    merged: S.map((i) => m["j" + i] !== undefined), mergers: mergersOf(m),
    clash: armiesIn(m) ? { seed: Number(m.seed), armies: S.map((i) => JSON.parse(m["a" + i]) as Row[]) } : null,
  };
}

function checkArmy(v: unknown, seat: number, r: number, n: number): Row[] | string {
  const [map, budget] = roundOf(r), { w, d } = MAPS[map], q = zone(n, seat, r), max = VERSUS.max[n];
  if (!Array.isArray(v) || !v.length || v.length > max) return "Hire between 1 and " + max + " people.";
  const out: Row[] = []; let sum = 0;
  for (const a of v as unknown[]) {
    if (!Array.isArray(a)) return "That team didn't come through.";
    const [id, , x, z] = a as unknown[], u = typeof id === "string" && Object.hasOwn(byId, id) ? byId[id] : null;
    if (!u || u.secret || typeof x !== "number" || typeof z !== "number" || !(Math.abs(x) <= w / 2) || !(Math.abs(z) <= d / 2) || !inZone(q, x, z, 1.1)) return "That team didn't come through.";
    sum += u.cost; out.push([id as string, seat, x, z]);
  }
  return sum > budget ? "That team is over budget." : out;
}

// With three or four players, somebody who has left must not hold up the rest: their company sits the round out.
async function absent(code: string, m: Match, now: number) {
  const S = seatsOf(m), late = S.filter((i) => !m["a" + i]);
  if (S.length < 3 || !late.length || S.length - late.length < 2 || m.done !== undefined || S.some((i) => !m["c" + i]) || late.some((i) => now - Number(m["t" + i] ?? 0) < GONE)) return m;
  await pipe(late.map((i): Cmd => ["HSETNX", R(code), "a" + i, "[]"])); return load(code);
}

// The match is decided: pay the pot and write it into everyone's record. Safe to call twice.
async function finish(code: string, m: Match) {
  const S = seatsOf(m), ids = S.map((i) => m["c" + i]); await ledger.pay(R(code), refOf(code, m), ids, S.map((i) => m["n" + i]), Number(m.done), "match", Number(m.bonus ?? 1));
  await one("HSET", R(code), ...(await Promise.all(S.map(async (i) => ["s" + i, ledger.tag(await ledger.open(ids[i]))]))).flat()); return load(code);
}

// Close the round once every phone has reported, or one has and the rest have gone quiet. Runs once per round.
async function settle(code: string, m: Match, now: number) {
  const S = seatsOf(m), votes = S.flatMap((i) => (m["v" + i] === undefined ? [] : [Number(m["v" + i])]));
  if (!votes.length || (votes.length < S.length && !(now - Number(m.vt) > ALONE))) return m;
  const win = votes.find((w) => votes.filter((v) => v === w).length > votes.length / 2) ?? DRAW, over = win !== DRAW && Number(m["w" + win] ?? 0) + 1 >= VERSUS.wins[S.length];
  const bonus = over && Number(m.pot ?? 0) ? bonusOf({ map: roundOf(Number(m.r))[0], seed: Number(m.seed), armies: S.map((i) => JSON.parse(m["a" + i]) as Row[]), deals: mergersOf(m).sort((a, b) => a.t - b.t || a.by - b.by) }, win) : 1;
  if (!Number(await one("HSETNX", R(code), `x${m.g}:${m.r}`, 1))) return load(code);
  const cmds: Cmd[] = [[clear(m)[0], R(code), ...clear(m).slice(1)], ["HSET", R(code), "seed", seed()], ["HINCRBY", R(code), "r", 1]];
  if (win !== DRAW) { cmds.push(["HINCRBY", R(code), "w" + win, 1]); if (over) cmds.push(["HSET", R(code), "done", win, "bonus", bonus]); }
  await pipe(cmds); m = await load(code); return m.done === undefined ? m : finish(code, m);
}

async function act(op: string, id: string, b: Body, ip: string, now: number): Promise<[number, unknown]> {
  if (Number(b.v) !== VERSUS.v) return [409, { error: "There's a newer version of the game. Reload the page." }];
  const name = tidy(b.name, 16);
  if (op === "me" || op === "bailout") return [200, await ledger.profile(id, now, op === "bailout")];
  if (op === "host" || op === "join" || op === "cup-enter") { const bad = nameProblem(name); if (bad) return [400, { error: bad }]; }
  if (op.startsWith("cup")) {
    if (op === "cup-host") { const [n] = await pipe([["INCR", "ht:ip:" + ip], ["EXPIRE", "ht:ip:" + ip, 3600]]); if (Number(n) > 40) return [429, { error: "Too many new tournaments from here. Try again later." }]; }
    return cup.act(op, id, b, name, now, (army, room) => checkArmy(army, 0, room, 2));
  }
  if (op === "host") {
    const size = [2, 3, 4].includes(b.size as number) ? (b.size as number) : 2;
    const stake = ledger.STAKES.includes(b.stake as number) ? (b.stake as number) : 0, mine = await ledger.open(id); if (Number(mine.bal) < stake) return [400, { error: "You don't have that many options." }];
    const [n] = await pipe([["INCR", "ht:ip:" + ip], ["EXPIRE", "ht:ip:" + ip, 3600]]); if (Number(n) > 40) return [429, { error: "Too many new matches from here. Try again later." }];
    for (let i = 0; i < 6; i++) {
      const code = Array.from({ length: 5 }, () => "abcdefghjkmnpqrstuvwxyz"[randomInt(23)]).join("");
      if (!Number(await one("HSETNX", R(code), "c0", id))) continue;
      await pipe([["HSET", R(code), "n", size, "n0", name, "t0", now, "stake", stake, "s0", ledger.tag(mine), "g", 0, "r", 0, "seed", seed()], ["EXPIRE", R(code), KEEP]]);
      return [200, view(code, await load(code), 0, now)];
    }
    return [503, { error: "Couldn't set up a match. Try again." }];
  }
  const code = String(b.code ?? "").toLowerCase(); if (!CODE.test(code)) return [400, { error: "Codes are five letters." }];
  let m = await load(code); if (!m.c0 || m.g === undefined) return [404, { error: "No match with that code. They last a day." }];
  if (op === "peek") return [200, { names: seatsOf(m).map((i) => m["n" + i] ?? null), stake: Number(m.stake ?? 0), mine: seatsOf(m).some((i) => m["c" + i] === id) }];
  if (op === "join" && !seatsOf(m).some((i) => m["c" + i] === id)) {
    if (seatsOf(m).some((i) => m["n" + i]?.toLowerCase() === name.toLowerCase())) return [400, { error: "Somebody in this match already has that name." }];
    const mine = await ledger.open(id); if (Number(mine.bal) < Number(m.stake ?? 0)) return [400, { error: `This match is for ${m.stake} options each, and you have ${mine.bal}.` }];
    for (const i of seatsOf(m).slice(1)) if (!m["c" + i] && Number(await one("HSETNX", R(code), "c" + i, id))) { await pipe([["HSET", R(code), "n" + i, name, "t" + i, now, "s" + i, ledger.tag(mine)]]); break; }
    m = await load(code);
  }
  const me = seatsOf(m).find((i) => m["c" + i] === id) ?? -1; if (me < 0) return [403, { error: "That match is full." }];
  await pipe([["HSET", R(code), "t" + me, now], ["EXPIRE", R(code), KEEP]]);
  const S = seatsOf(m), key = R(code), here = Number(b.game) === Number(m.g) && Number(b.round) === Number(m.r) && m.done === undefined;
  if (op === "begin" && me === 0) { // the host stops waiting for more people
    const n = S.filter((i) => m["c" + i] && m["n" + i]).length; if (n < 2) return [400, { error: "Somebody has to join first." }];
    if (n < S.length && m.g === "0" && m.r === "0") { await one("HSET", key, "n", n); m = await load(code); }
  }
  if (op === "ready" && here && !armiesIn(m)) {
    const army = checkArmy(b.army, me, Number(m.r), S.length); if (typeof army === "string") return [400, { error: army }];
    await one("HSET", key, "a" + me, JSON.stringify(army)); m = await load(code);
  }
  if (op === "unready" && here && !armiesIn(m)) { await one("HDEL", key, "a" + me); m = await load(code); }
  if (op === "merge" && here && Number.isInteger(b.t) && (b.t as number) > 0 && (b.t as number) < 9000) {
    await one("EVAL", SIGN, 1, key, me, m.g, m.r, S.length, `${m.r}:${b.t}:${MERGERS[randomInt(MERGERS.length)]}`); m = await load(code);
  }
  if (op === "result" && here && (b.win === DRAW || S.includes(b.win as number)) && Number.isInteger(b.mergers)) {
    await one("EVAL", REPORT, 1, key, me, m.g, m.r, S.length, b.mergers as number, b.win as number, now); m = await load(code);
  }
  if (m.done !== undefined && m["paid:" + refOf(code, m)] === undefined) m = await finish(code, m); // in case we were cut off before paying
  if (op === "claim" && deserted(m, me, now) && Number(await one("HSETNX", key, "done", me))) m = await finish(code, await load(code));
  // With nothing at stake anyone can start the rematch. With a stake everyone has to ask, and the smallest ask is what they play for.
  if (op === "rematch" && m.done !== undefined) {
    const stake = Number(m.stake ?? 0), ask = [0, 1, 2].includes(b.want as number) ? (b.want as number) : 1; let next = 0;
    if (stake) { await one("HSET", key, "q" + me, ask); m = await load(code); const all = S.map((i) => m["q" + i]); next = all.some((q) => q === undefined) ? -1 : stake * Math.min(...all.map(Number)); }
    if (next >= 0 && m.done !== undefined && Number(await one("HDEL", key, "done"))) {
      await pipe([[clear(m)[0], key, ...clear(m).slice(1), "pot", "bonus", ...S.flatMap((i) => ["w" + i, "j" + i, "q" + i])], ["HSET", key, "r", 0, "seed", seed(), "stake", next], ["HINCRBY", key, "g", 1]]); m = await load(code);
    }
  }
  if (Number(m.stake ?? 0) && m.pot === undefined && m.done === undefined && joined(m)) { await ledger.take(key, refOf(code, m), Number(m.stake), S.map((i) => m["c" + i])); m = await load(code); }
  m = await absent(code, m, now);
  return [200, view(code, await settle(code, m, now), me, now)];
}

export async function POST(request: Request) {
  const reply = (code: number, body: unknown) => Response.json(body, { status: code, headers: { "Cache-Control": "no-store" } });
  if (!hasStore()) return reply(503, { error: "Versus isn't switched on." });
  let b: Body;
  try { const t = await request.text(); if (t.length > 20000) return reply(413, { error: "Too big." }); b = JSON.parse(t) as Body; } catch { return reply(400, { error: "Bad request." }); }
  if (!b || typeof b !== "object" || !PID.test(String(b.pid ?? ""))) return reply(400, { error: "Bad request." });
  const id = idOf(String(b.pid)), op = String(b.op ?? ""), now = Date.now();
  const ip = createHash("sha256").update((request.headers.get("x-forwarded-for") ?? "local").split(",")[0]).digest("hex").slice(0, 16);
  try {
    const lim = `ht:rl:${ip}:${Math.floor(now / 60_000)}`, [n] = await pipe([["INCR", lim], ["EXPIRE", lim, 90]]);
    if (Number(n) > 900) return reply(429, { error: "Slow down a little." });
    return reply(...(await act(op, id, b, ip, now)));
  } catch (e) { console.error("hostile-takeover", op, e instanceof Error ? e.message : e); return reply(502, { error: "Can't reach the match right now." }); }
}

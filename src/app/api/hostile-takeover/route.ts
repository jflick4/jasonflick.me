// Hostile Takeover (public/hostile-takeover/) versus mode: two players, a private code, first to three rounds.
// There are no accounts: each browser makes up a secret pid and keeps it. The other player only ever sees a name.
//   ht:r:<code>  hash, one match, gone a day after the last move
//     c0 c1  who has the seat (hash of pid)   n0 n1  names        t0 t1  last seen
//     g r    game and round, from 0           w0 w1  rounds won   done   seat that won the match
//     a0 a1  JSON army for this round         seed   for this round's battle
//     v0 v1  winner each phone reported       vt     when the first report came in
// Both phones run the same battle from the same seed and armies, so nothing is streamed. An army stays hidden until
// both are in, is checked against the game's own unit list, and a round only counts if the two phones agree.
import { createHash, randomInt } from "crypto";
import "../../../../public/hostile-takeover/units.js";
import { hasStore, hash, one, pipe, type Cmd } from "../midnight-lot/store";
import { nameProblem, tidy } from "../midnight-lot/words";

type Unit = { cost: number; secret?: boolean };
type Row = [string, number, number, number];
type Body = Record<string, unknown>;
const { VERSUS, MAPS, byId } = (globalThis as unknown as {
  DATA: { VERSUS: { v: number; wins: number; max: number; rounds: [string, number][] }; MAPS: Record<string, { w: number; d: number }>; byId: Record<string, Unit> };
}).DATA;

const PID = /^[a-z0-9]{20,40}$/, CODE = /^[a-z]{5}$/, KEEP = 24 * 3600, ALONE = 25_000;
const R = (code: string) => "ht:r:" + code;
const idOf = (pid: string) => createHash("sha256").update("hostile-takeover:" + pid).digest("hex").slice(0, 16);
const seed = () => randomInt(1, 2_000_000_000);
const roundOf = (r: number) => VERSUS.rounds[Math.min(r, VERSUS.rounds.length - 1)];
const load = async (code: string) => hash(await one("HGETALL", R(code)));

function view(code: string, m: Record<string, string>, me: number, now: number) {
  const r = Number(m.r), [map, budget] = roundOf(r), both = !!(m.a0 && m.a1);
  return {
    code, me, names: [m.n0, m.n1 ?? null], game: Number(m.g), round: r, map, budget, wins: [Number(m.w0), Number(m.w1)], done: m.done === undefined ? null : Number(m.done),
    ready: [!!m.a0, !!m.a1], voted: [m.v0 !== undefined, m.v1 !== undefined], away: now - Number(m["t" + (1 - me)] ?? 0) > 15_000,
    clash: both ? { seed: Number(m.seed), armies: [JSON.parse(m.a0) as Row[], JSON.parse(m.a1) as Row[]] } : null,
  };
}

function checkArmy(v: unknown, seat: number, r: number): Row[] | string {
  const [map, budget] = roundOf(r), { w, d } = MAPS[map];
  if (!Array.isArray(v) || !v.length || v.length > VERSUS.max) return "Hire between 1 and " + VERSUS.max + " people.";
  const out: Row[] = []; let sum = 0;
  for (const a of v as unknown[]) {
    if (!Array.isArray(a)) return "That team didn't come through.";
    const [id, , x, z] = a as unknown[], u = typeof id === "string" && Object.hasOwn(byId, id) ? byId[id] : null;
    if (!u || u.secret || typeof x !== "number" || typeof z !== "number" || !(Math.abs(x) <= w / 2) || !(Math.abs(z) <= d / 2 && Math.abs(z) >= 1.1) || z > 0 !== (seat === 0)) return "That team didn't come through.";
    sum += u.cost; out.push([id as string, seat, x, z]);
  }
  return sum > budget ? "That team is over budget." : out;
}

// Close the round once both phones have reported, or one has and the other has gone quiet. Runs once per round.
async function settle(code: string, m: Record<string, string>, now: number) {
  const both = m.v0 !== undefined && m.v1 !== undefined, lone = !both && m.vt !== undefined && now - Number(m.vt) > ALONE;
  if (!both && !lone) return m;
  if (!Number(await one("HSETNX", R(code), `x${m.g}:${m.r}`, 1))) return load(code);
  const say = m.v0 ?? m.v1, win = both && m.v0 !== m.v1 ? 2 : Number(say), cmds: Cmd[] = [["HDEL", R(code), "a0", "a1", "v0", "v1", "vt"], ["HSET", R(code), "seed", seed()], ["HINCRBY", R(code), "r", 1]];
  if (win < 2) { cmds.push(["HINCRBY", R(code), "w" + win, 1]); if (Number(m["w" + win]) + 1 >= VERSUS.wins) cmds.push(["HSET", R(code), "done", win]); }
  await pipe(cmds); return load(code);
}

async function act(op: string, id: string, b: Body, ip: string, now: number): Promise<[number, unknown]> {
  if (Number(b.v) !== VERSUS.v) return [409, { error: "There's a newer version of the game. Reload the page." }];
  const name = tidy(b.name, 16);
  if (op === "host" || op === "join") { const bad = nameProblem(name); if (bad) return [400, { error: bad }]; }
  if (op === "host") {
    const [n] = await pipe([["INCR", "ht:ip:" + ip], ["EXPIRE", "ht:ip:" + ip, 3600]]); if (Number(n) > 40) return [429, { error: "Too many new matches from here. Try again later." }];
    for (let i = 0; i < 6; i++) {
      const code = Array.from({ length: 5 }, () => "abcdefghjkmnpqrstuvwxyz"[randomInt(23)]).join("");
      if (!Number(await one("HSETNX", R(code), "c0", id))) continue;
      await pipe([["HSET", R(code), "n0", name, "t0", now, "g", 0, "r", 0, "w0", 0, "w1", 0, "seed", seed()], ["EXPIRE", R(code), KEEP]]);
      return [200, view(code, await load(code), 0, now)];
    }
    return [503, { error: "Couldn't set up a match. Try again." }];
  }
  const code = String(b.code ?? "").toLowerCase(); if (!CODE.test(code)) return [400, { error: "Codes are five letters." }];
  let m = await load(code); if (!m.c0 || m.g === undefined) return [404, { error: "No match with that code. They last a day." }];
  if (op === "join" && m.c0 !== id && !m.c1 && Number(await one("HSETNX", R(code), "c1", id))) { await one("HSET", R(code), "n1", name); m = await load(code); }
  const me = m.c0 === id ? 0 : m.c1 === id ? 1 : -1; if (me < 0) return [403, { error: "That match already has two players." }];
  await pipe([["HSET", R(code), "t" + me, now], ["EXPIRE", R(code), KEEP]]);
  const here = Number(b.game) === Number(m.g) && Number(b.round) === Number(m.r) && m.done === undefined;
  if (op === "ready" && here && !(m.a0 && m.a1)) {
    const army = checkArmy(b.army, me, Number(m.r)); if (typeof army === "string") return [400, { error: army }];
    await one("HSET", R(code), "a" + me, JSON.stringify(army)); m = await load(code);
  }
  if (op === "unready" && here && !(m.a0 && m.a1)) { await one("HDEL", R(code), "a" + me); m = await load(code); }
  if (op === "result" && here && m.a0 && m.a1 && [0, 1, 2].includes(b.win as number)) {
    await pipe([["HSETNX", R(code), "v" + me, b.win as number], ["HSETNX", R(code), "vt", now]]); m = await load(code);
  }
  if (op === "rematch" && m.done !== undefined && Number(await one("HDEL", R(code), "done"))) {
    await pipe([["HDEL", R(code), "a0", "a1", "v0", "v1", "vt"], ["HSET", R(code), "r", 0, "w0", 0, "w1", 0, "seed", seed()], ["HINCRBY", R(code), "g", 1]]); m = await load(code);
  }
  return [200, view(code, await settle(code, m, now), me, now)];
}

export async function POST(request: Request) {
  const reply = (code: number, body: unknown) => Response.json(body, { status: code, headers: { "Cache-Control": "no-store" } });
  if (!hasStore()) return reply(503, { error: "Versus isn't switched on." });
  let b: Body;
  try { const t = await request.text(); if (t.length > 8192) return reply(413, { error: "Too big." }); b = JSON.parse(t) as Body; } catch { return reply(400, { error: "Bad request." }); }
  if (!b || typeof b !== "object" || !PID.test(String(b.pid ?? ""))) return reply(400, { error: "Bad request." });
  const id = idOf(String(b.pid)), op = String(b.op ?? ""), now = Date.now();
  const ip = createHash("sha256").update((request.headers.get("x-forwarded-for") ?? "local").split(",")[0]).digest("hex").slice(0, 16);
  try {
    const lim = `ht:rl:${ip}:${Math.floor(now / 60_000)}`, [n] = await pipe([["INCR", lim], ["EXPIRE", lim, 90]]);
    if (Number(n) > 240) return reply(429, { error: "Slow down a little." });
    return reply(...(await act(op, id, b, ip, now)));
  } catch (e) { console.error("hostile-takeover", op, e instanceof Error ? e.message : e); return reply(502, { error: "Can't reach the match right now." }); }
}

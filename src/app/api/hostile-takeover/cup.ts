// Hostile Takeover tournaments. Everyone sets three teams ahead of time, one per room, and nobody has to be online after that.
//   ht:t:<code>  hash, one tournament, gone 30 days after the last visit that changed it
//     n size   v game version   stake pot   end when it starts by itself (0: only when full)   on when it started
//     c0.. who (hash of pid; "bot" for the house)   n0.. names   e0.. JSON teams, one per room
//     br   JSON order of seats in the bracket, drawn at the start      sd  JSON seeds, three per match, drawn at the start
//     m0.. JSON result of each match: {a, b, w, f: [{w, sum}]}         done  seat that won it all
//     bonus what the pot is multiplied by, from how early the last room of the final turned (see turn.ts)
// The fights are plain arithmetic, so the server plays them itself with the game's own engine, a few each time somebody
// looks. Seeds are fixed at the start, so it makes no difference who looks or when. Phones replay the same fights to watch.
import { randomInt } from "crypto";
import "../../../../public/hostile-takeover/units.js";
import "../../../../public/hostile-takeover/sim.js";
import { hash, one, pipe, type Cmd } from "../midnight-lot/store";
import * as ledger from "./ledger";
import { bonusOf } from "./turn";

type Row = [string, number, number, number];
type Unit = { id: string; cost: number; secret?: boolean; shot?: unknown; scale: number };
type Fight = { w: number; sum: number };
type Result = { a: number; b: number; w: number; f: Fight[] };
type Battle = { add(id: string, team: number, x: number, z: number): void; start(): void; step(): void; over: { winner: number | "draw"; sum: number } | null; events: unknown[] };
type Check = (army: unknown, room: number) => Row[] | string;
const G = globalThis as unknown as {
  Sim: new (map: string, seed: number, sides: number) => Battle;
  DATA: { VERSUS: { v: number; rounds: [string, number][] }; UNITS: Unit[]; MAPS: Record<string, { w: number; d: number; boxes: { x: number; z: number; w: number; d: number }[] }>; flip: (map: string, army: Row[]) => Row[]; CUP: { sizes: number[]; rooms: number; need: number; hours: number[] } };
};
const { VERSUS, UNITS, MAPS, flip, CUP } = G.DATA, KEEP = 30 * 86400, BUDGET_MS = 5000, DRAW = 9;
const T = (code: string) => "ht:t:" + code, load = async (code: string) => hash(await one("HGETALL", T(code)));
const HOUSE = ["The Interns", "Accounts Payable", "The Night Shift", "Facilities", "Team Synergy", "Middle Mgmt", "The Printers"];
const seats = (m: Record<string, string>) => Array.from({ length: Number(m.n) }, (_, i) => i);

function houseTeam(room: number): Row[] {
  const [map, budget] = VERSUS.rounds[room], m = MAPS[map], out: Row[] = [], pool = UNITS.filter((u) => !u.secret && u.cost <= budget * 0.45).map((u) => ({ u, k: randomInt(1e6) })).sort((a, b) => a.k - b.k).slice(0, 4).map((p) => p.u);
  for (let left = budget, i = 0; i < 400 && out.length < 40; i++) {
    const u = pool[randomInt(pool.length)]; if (u.cost > left) { if (!pool.some((p) => p.cost <= left)) break; continue; }
    const x = (randomInt(1001) / 1000 - 0.5) * (m.w - 6), z = (u.shot ? 8.5 : 4.5) + randomInt(1001) / 250;
    if (out.some((o) => Math.hypot(o[2] - x, o[3] - z) < 0.9 * u.scale) || m.boxes.some((b) => Math.abs(x - b.x) < b.w / 2 + 0.6 && Math.abs(z - b.z) < b.d / 2 + 0.6)) continue;
    out.push([u.id, 0, Math.round(x * 100) / 100, Math.round(z * 100) / 100]); left -= u.cost;
  }
  return out;
}

function fight(room: number, seed: number, a: Row[], b: Row[]): Fight {
  const map = VERSUS.rounds[room][0], s = new G.Sim(map, seed, 2); for (const r of [...a, ...flip(map, b)]) s.add(...r);
  s.start(); for (let i = 0; i < 9100 && !s.over; i++) { s.step(); s.events.length = 0; }
  return { w: !s.over || s.over.winner === "draw" ? DRAW : s.over.winner, sum: s.over?.sum ?? 0 };
}

// Who plays match k: the first n/2 matches come from the draw, each later one from the winners of two earlier ones.
function pair(m: Record<string, string>, k: number): [number, number] | null {
  const n = Number(m.n), br = JSON.parse(m.br) as number[]; if (k < n / 2) return [br[k * 2], br[k * 2 + 1]];
  const from = (k - n / 2) * 2, a = m["m" + from], b = m["m" + (from + 1)]; return a && b ? [(JSON.parse(a) as Result).w, (JSON.parse(b) as Result).w] : null;
}

// Take a seat and hand in the teams in one step, so a tournament can't start halfway through an entry. Returns the seat, or -1.
const ENTER = `local k=KEYS[1] if redis.call('HEXISTS',k,'on')==1 then return -1 end local s=-1
for i=0,ARGV[4]-1 do local c=redis.call('HGET',k,'c'..i) if c==ARGV[1] then s=i break elseif not c and s<0 then s=i end end
if s>=0 then redis.call('HSET',k,'c'..s,ARGV[1],'n'..s,ARGV[2],'e'..s,ARGV[3]) end return s`;

async function begin(code: string, m: Record<string, string>, now: number) {
  if (!Number(await one("HSETNX", T(code), "on", now))) return load(code);
  m = await load(code); const S = seats(m), real = S.filter((i) => m["e" + i]), cmds: Cmd[] = [], names = HOUSE.map((h) => ({ h, k: randomInt(1e6) })).sort((a, b) => a.k - b.k);
  for (const i of S) if (!m["e" + i]) cmds.push(["HSET", T(code), "c" + i, "bot", "n" + i, names.pop()!.h, "e" + i, JSON.stringify(Array.from({ length: CUP.rooms }, (_, r) => houseTeam(r)))]);
  const mix = (l: number[]) => l.map((i) => [randomInt(1e6), i]).sort((a, b) => a[0] - b[0]).map((p) => p[1]), order = [...mix(real), ...mix(S.filter((i) => !real.includes(i)))], half = S.length / 2;
  // people first across the top of each pairing, so two of them only meet in the first round when they have to
  const br = Array.from({ length: half }, (_, k) => [order[k], order[S.length - 1 - k]]).flat();
  cmds.push(["HSET", T(code), "br", JSON.stringify(br), "sd", JSON.stringify(Array.from({ length: (S.length - 1) * CUP.rooms }, () => randomInt(1, 2_000_000_000))), "v", VERSUS.v]);
  await pipe(cmds); return load(code);
}

async function advance(code: string, m: Record<string, string>) {
  if (!m.on || !m.br || m.done !== undefined) return m;
  if ((await one("SET", "ht:tl:" + code, 1, "NX", "EX", 40)) === null) return m;
  try {
    m = await load(code); const sd = JSON.parse(m.sd) as number[], last = Number(m.n) - 2, t0 = Date.now();
    for (let k = 0; k <= last && Date.now() - t0 < BUDGET_MS; k++) {
      if (m["m" + k]) continue; const p = pair(m, k); if (!p) break;
      const [a, b] = p, A = JSON.parse(m["e" + a]) as Row[][], B = JSON.parse(m["e" + b]) as Row[][], won = [0, 0], f: Fight[] = [];
      for (let r = 0; r < CUP.rooms && Math.max(...won) < CUP.need; r++) { const x = fight(r, sd[k * CUP.rooms + r], A[r], B[r]); f.push(x); if (x.w < 2) won[x.w]++; }
      const res: Result = { a, b, f, w: won[0] === won[1] ? (sd[k * CUP.rooms] % 2 ? a : b) : won[0] > won[1] ? a : b };
      m["m" + k] = JSON.stringify(res); await one("HSET", T(code), "m" + k, m["m" + k]);
    }
    if (m["m" + last]) { const S = seats(m).filter((i) => m["c" + i] !== "bot"), F = JSON.parse(m["m" + last]) as Result, w = F.w, r = F.f.length - 1, side = w === F.a ? 0 : 1, teams = [F.a, F.b].map((i) => (JSON.parse(m["e" + i]) as Row[][])[r]);
      const bonus = Number(m.pot ?? 0) && S.includes(w) && F.f[r].w === side ? bonusOf({ map: VERSUS.rounds[r][0], seed: sd[last * CUP.rooms + r], armies: [teams[0], flip(VERSUS.rounds[r][0], teams[1])] }, side) : 1;
      await ledger.pay(T(code), "t:" + code, S.map((i) => m["c" + i]), S.map((i) => m["n" + i]), S.indexOf(w), "cup", bonus); await one("HSET", T(code), "bonus", bonus, "done", w); }
  } finally { await pipe([["DEL", "ht:tl:" + code], ["EXPIRE", T(code), KEEP]]); }
  return load(code);
}

function view(code: string, m: Record<string, string>, id: string, now: number) {
  const S = seats(m), me = S.find((i) => m["c" + i] === id) ?? -1, on = !!m.br;
  return {
    code, size: S.length, stake: Number(m.stake), pot: Number(m.pot ?? 0), bonus: Number(m.bonus ?? 1), host: m.host === id, me, left: m.on ? 0 : Math.max(0, Number(m.end) - now), full: Number(m.end) === 0, on, v: Number(m.v), done: m.done === undefined ? null : Number(m.done),
    names: S.map((i) => m["n" + i] ?? null), bots: S.map((i) => m["c" + i] === "bot"), teams: S.map((i) => (m["e" + i] && (on || i === me) ? (JSON.parse(m["e" + i]) as Row[][]) : null)),
    order: on ? JSON.parse(m.br) : null, seeds: on ? JSON.parse(m.sd) : null, matches: on ? Array.from({ length: S.length - 1 }, (_, k) => (m["m" + k] ? JSON.parse(m["m" + k]) : null)) : [],
  };
}

export async function act(op: string, id: string, b: Record<string, unknown>, name: string, now: number, check: Check): Promise<[number, unknown]> {
  if (op === "cup-host") {
    const size = CUP.sizes.includes(b.size as number) ? (b.size as number) : 4, stake = ledger.STAKES.includes(b.stake as number) ? (b.stake as number) : 0, hours = CUP.hours.includes(b.hours as number) ? (b.hours as number) : 0;
    for (let i = 0; i < 6; i++) {
      const code = Array.from({ length: 6 }, () => "abcdefghjkmnpqrstuvwxyz"[randomInt(23)]).join(""); if (!Number(await one("HSETNX", T(code), "host", id))) continue;
      await pipe([["HSET", T(code), "n", size, "stake", stake, "pot", 0, "v", VERSUS.v, "end", hours ? now + hours * 3600_000 : 0], ["EXPIRE", T(code), KEEP]]); return [200, view(code, await load(code), id, now)];
    }
    return [503, { error: "Couldn't set up a tournament. Try again." }];
  }
  const code = String(b.code ?? "").toLowerCase(); if (!/^[a-z]{6}$/.test(code)) return [400, { error: "Tournament codes are six letters." }];
  let m = await load(code); if (!m.host || !m.n) return [404, { error: "No tournament with that code. They last a month." }];
  const S = seats(m), entered = () => S.filter((i) => m["e" + i]).length;
  if (op === "cup-enter" && !m.on) {
    if (!Array.isArray(b.teams) || b.teams.length !== CUP.rooms) return [400, { error: "Set a team for every room first." }];
    const teams: Row[][] = []; for (const [r, t] of b.teams.entries()) { const ok = check(t, r); if (typeof ok === "string") return [400, { error: ok }]; teams.push(ok); }
    const known = S.some((i) => m["c" + i] === id);
    if (!known) {
      if (S.some((i) => m["n" + i]?.toLowerCase() === name.toLowerCase())) return [400, { error: "Somebody in this tournament already has that name." }];
      await ledger.open(id); if (!(await ledger.stakeOne(T(code), "t:" + code, Number(m.stake), id))) return [400, { error: `Entry costs ${m.stake} options, and you don't have that many.` }];
    }
    if (Number(await one("EVAL", ENTER, 1, T(code), id, name, JSON.stringify(teams), S.length)) < 0) { if (!known) await ledger.unstake(T(code), "t:" + code, id); return [403, { error: "Too late. That tournament is full or has started." }]; }
    await one("EXPIRE", T(code), KEEP); m = await load(code);
  }
  if (!m.on && entered() && (entered() === S.length || (Number(m.end) > 0 && now > Number(m.end)) || (op === "cup-start" && m.host === id))) m = await begin(code, m, now);
  m = await advance(code, m);
  return [200, view(code, m, id, now)];
}

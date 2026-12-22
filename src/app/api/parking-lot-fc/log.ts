// Anonymous usage log for Parking Lot FC: which screens people open, which games they start, finish or leave, how shots go, and errors.
// No names, no player ids and no game ids are ever stored. `s` is a random id for one visit (one browser tab) and is not linked to a player.
//   plfc:log           newest 5000 batches, each {at, s, ev: [...]}; gone after 30 days without play   (plfc:log:preview outside production)
// Read it with GET ?usage=1&days=7 (totals only, public) or GET ?log=1&days=7 with header x-log-key = PLFC_LOG_KEY (every visit, step by step).
type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Obj = { [k: string]: Json };

export const LOG_KEY = process.env.VERCEL_ENV === "production" ? "plfc:log" : "plfc:log:preview";
export const LOG_KEEP = 5000, LOG_TTL = 30 * 24 * 3600;
const KINDS = ["open", "scr", "game", "shot", "over", "quit", "away", "back", "share", "join", "alert", "err"];
const MAX_EVENTS = 40, MAX_BYTES = 6000;

const isObj = (x: unknown): x is Obj => !!x && typeof x === "object" && !Array.isArray(x);

/* Only known kinds with a few short plain values get in, whatever a client sends. */
export function cleanBatch(ev: unknown, s: string, now: number): string | null {
  if (!Array.isArray(ev)) return null;
  const out: Obj[] = [];
  for (const e of ev.slice(0, MAX_EVENTS)) {
    if (!isObj(e) || typeof e.k !== "string" || !KINDS.includes(e.k)) continue;
    const o: Obj = { k: e.k };
    for (const [f, v] of Object.entries(e).slice(0, 16)) {
      if (f === "k" || !/^[a-z]{1,4}$/.test(f)) continue;
      if (typeof v === "number" && Number.isFinite(v)) o[f] = Math.round(v * 100) / 100;
      else if (typeof v === "string") o[f] = v.replace(/[^\w .:,()'\/-]/g, "").slice(0, 160);
    }
    out.push(o);
  }
  if (!out.length) return null;
  const j = JSON.stringify({ at: now, s, ev: out });
  return j.length > MAX_BYTES ? null : j;
}

type Batch = { at: number; s: string; ev: Obj[] };
export function readBatches(raw: unknown, since: number): Batch[] {
  const list: Batch[] = [];
  for (const x of Array.isArray(raw) ? raw : []) {
    try { const b = JSON.parse(String(x)); if (isObj(b) && Number(b.at) >= since && Array.isArray(b.ev)) list.push(b as unknown as Batch); } catch { /* skip a bad line */ }
  }
  return list;
}

/* Every visit as one timeline, newest first. */
export function visits(list: Batch[]): { s: string; at: number; ev: Obj[] }[] {
  const by = new Map<string, { s: string; at: number; ev: Obj[] }>();
  for (const b of list) {
    const v = by.get(b.s);
    if (v) v.ev.push(...b.ev); else by.set(b.s, { s: b.s, at: b.at, ev: [...b.ev] });
  }
  return [...by.values()].sort((a, b) => b.at - a.at);
}

const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : null);
export function summarize(list: Batch[], days: number): Obj {
  const vs = visits(list);
  const add = (o: Map<string, number>, k: Json | undefined) => { if (typeof k === "string" && k) o.set(k, (o.get(k) || 0) + 1); };
  const top = (o: Map<string, number>, n = 20): Obj => Object.fromEntries([...o.entries()].sort((a, b) => b[1] - a[1]).slice(0, n));
  const device = new Map<string, number>(), screens = new Map<string, number>(), leftAt = new Map<string, number>(), themes = new Map<string, number>();
  const errors = new Map<string, number>(), alerts = new Map<string, number>();
  const modes = new Map<string, { started: number; resumed: number; finished: number; quit: number; shots: number; hit: number; goals: number; own: number; turbo: number; aim: number; aimN: number }>();
  const mode = (m: Json | undefined) => {
    const k = typeof m === "string" && m ? m : "?";
    let v = modes.get(k);
    if (!v) { v = { started: 0, resumed: 0, finished: 0, quit: 0, shots: 0, hit: 0, goals: 0, own: 0, turbo: 0, aim: 0, aimN: 0 }; modes.set(k, v); }
    return v;
  };
  let shared = 0, joined = 0;
  for (const v of vs) {
    let where = "";
    for (const e of v.ev) {
      if (typeof e.sc === "string") where = e.sc;
      switch (e.k) {
        case "open": add(device, e.d); break;
        case "scr": add(screens, e.sc); break;
        case "game": if (e.r === 1) mode(e.m).resumed++; else { mode(e.m).started++; add(themes, e.th); } break;
        case "over": mode(e.m).finished++; break;
        case "quit": mode(e.m).quit++; break;
        case "shot": {
          const o = mode(e.m);
          o.shots++; if (e.hit === 1) o.hit++; if (e.g === 1) o.goals++; if (e.g === -1) o.own++; if (e.nit === 1) o.turbo++;
          if (typeof e.aim === "number") { o.aim += e.aim; o.aimN++; }
          break;
        }
        case "share": shared++; break;
        case "join": joined++; break;
        case "alert": add(alerts, e.a); break;
        case "err": add(errors, e.msg); break;
      }
    }
    add(leftAt, where);
  }
  const byMode: Obj = {};
  for (const [k, o] of modes) byMode[k] = {
    started: o.started, resumed: o.resumed, finished: o.finished, quit: o.quit, shots: o.shots, hitBallPct: pct(o.hit, o.shots),
    goals: o.goals, ownGoals: o.own, turboPct: pct(o.turbo, o.shots), aimSeconds: o.aimN ? Math.round((10 * o.aim) / o.aimN) / 10 : null,
  };
  return {
    ok: true, days, visits: vs.length, devices: top(device), modes: byMode, themes: top(themes), screens: top(screens), leftAt: top(leftAt),
    linksShared: shared, seatsTaken: joined, alerts: top(alerts), errors: top(errors),
  };
}

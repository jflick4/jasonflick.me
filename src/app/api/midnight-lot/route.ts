// Midnight Lot (public/midnight-lot/) multiplayer. Up to eight players share a block and see each other's lots.
// There are no accounts: each browser makes up a secret pid and keeps it. Other players only ever see an id made from its hash.
//   ml:p:<id>    hash  name, block, muted
//   ml:n:<name>  who owns a user name
//   ml:b:<code>  hash, one block, so a sync is one read:
//     s:<0-7>    who has the seat         p:<id>  JSON snapshot of their lot, written only by them
//     sh:<id>    safe until (ms)          lk:<id> lock ready at        cd:<id> next agent at       gd:<id> guards hired (0-5)
//     rv:<id>:<who>  JSON revenge owed to id     m:<mission>  JSON agent on its way
//     pn / pu    party meter / party until       bt  when a computer neighbour last sent someone
//   ml:in:<id>   list of things that happened to a player, removed once their game says it has them
//   ml:f:<id>    hash  other id -> "out" (asked) "in" (was asked) "yes" (friends) "no" (blocked)
//   ml:dm:<a>:<b> last 40 messages between two friends     ml:open  blocks by last activity
// The game itself still runs in the browser, so what a player owns is what their browser says. The server decides
// everything that happens between players, and every gain is capped by the attacker's own income.
import { createHash, randomInt } from "crypto";
import { hasStore, hash, one, pipe, type Cmd } from "./store";
import { PHRASES, leaks, madeUp, nameProblem, rude, tidy } from "./words";

type Snap = { name: string; seen: number; place: number; lv: number[]; skin: string; hd: boolean; rate: number; cash: number; ideas: string[]; say?: { q: number; t: number }; bot?: boolean };
type Mission = { id: string; from: string; to: string; kind: Kind; t0: number; t1: number; rev?: number };
type Kind = "burglar" | "saboteur" | "spy";
type Body = Record<string, unknown>;
type Reply = [number, Record<string, unknown>];

const SEATS = 8, ONLINE = 32_000, TRAVEL = 22_000, KEEP = 60 * 24 * 3600, MIN = 60_000, HOUR = 60 * MIN;
const PID = /^[a-z0-9]{20,40}$/, ID = /^u[0-9a-f]{16}$/, CODE = /^[a-z]{5}$/, BOT = /^bot[0-2]$/;
const ODDS: Record<Kind, number> = { burglar: 0.75, saboteur: 0.75, spy: 0.7 };
const SKINS = ["street", "candy", "neon", "haunt", "ice", "gold"];
const idOf = (pid: string) => "u" + createHash("sha256").update("midnight-lot:" + pid).digest("hex").slice(0, 16);
const P = (id: string) => "ml:p:" + id, B = (code: string) => "ml:b:" + code, IN = (id: string) => "ml:in:" + id, F = (id: string) => "ml:f:" + id;
const DM = (a: string, b: string) => "ml:dm:" + [a, b].sort().join(":");
const rnd = () => randomInt(1_000_000) / 1_000_000;
const key = (n: number) => Array.from({ length: n }, () => "abcdefghjkmnpqrstuvwxyz"[randomInt(23)]).join("");
const num = (v: unknown, max = 1e33) => (typeof v === "number" && isFinite(v) ? Math.max(0, Math.min(max, v)) : 0);
const parse = <T,>(v: string | undefined | null): T | null => { try { return v ? (JSON.parse(v) as T) : null; } catch { return null; } };
const strong = (s: Snap) => s.place > 0 || s.lv[3] > 0; // new players are left alone, and cannot attack either

// Computer neighbours keep a quiet block lively. They are made from the block code and the date, so everyone sees the same ones.
const BOTS = ["Kenji", "Rosa", "Dez"];
function bot(code: string, i: number, now: number): Snap {
  const h = createHash("sha256").update(code + i + Math.floor(now / (24 * HOUR))).digest(), grow = (now % (24 * HOUR)) / (24 * HOUR);
  const lv = [0, 1, 2, 3, 4].map((k) => Math.floor((8 + (h[k] % 26)) * (0.5 + grow) * (1 - k * 0.14)));
  return { name: BOTS[i], seen: now, place: [0, 2, 1][i], lv, skin: SKINS[h[7] % SKINS.length], hd: false, rate: 0, cash: 0, ideas: [["ghost ramen", "neon boots"], ["frozen lobster hat", "lava tea"], ["space tacos", "a golden phone"]][i], bot: true };
}
type Block = { code: string; raw: Record<string, string>; players: Record<string, Snap>; seats: Record<number, string>; missions: Mission[] };
function readBlock(code: string, raw: Record<string, string>, now: number): Block {
  const b: Block = { code, raw, players: {}, seats: {}, missions: [] };
  for (const [k, v] of Object.entries(raw)) {
    if (k.startsWith("s:")) b.seats[+k.slice(2)] = v;
    else if (k.startsWith("p:")) { const p = parse<Snap>(v); if (p) b.players[k.slice(2)] = p; }
    else if (k.startsWith("m:")) { const m = parse<Mission>(v); if (m) b.missions.push(m); }
  }
  const empty = Array.from({ length: SEATS }, (_, i) => i).filter((i) => !b.seats[i]), humans = SEATS - empty.length;
  for (let i = 0; i < 3 && humans + i < 4 && empty.length; i++) { b.seats[empty.pop()!] = "bot" + i; b.players["bot" + i] = bot(code, i, now); }
  return b;
}
const loadBlock = async (code: string, now: number) => readBlock(code, hash(await one("HGETALL", B(code))), now);
const at = (b: Block, f: string) => Number(b.raw[f] ?? 0);
async function tell(id: string, event: Record<string, unknown>) {
  if (!ID.test(id)) return;
  const n = Number(await one("INCR", "ml:seq"));
  await pipe([["RPUSH", IN(id), JSON.stringify({ ...event, n })], ["LTRIM", IN(id), -60, -1], ["EXPIRE", IN(id), KEEP]]);
}

function snapshot(v: unknown, name: string, now: number, old: Snap | null): Snap {
  const s = (v && typeof v === "object" ? v : {}) as Body, lv = Array.isArray(s.lv) ? s.lv : [];
  return {
    name, seen: now, place: Math.floor(num(s.place, 3)), lv: [0, 1, 2, 3, 4].map((i) => Math.floor(num(lv[i], 5000))), skin: SKINS.includes(String(s.skin)) ? String(s.skin) : "street", hd: s.hd === true, rate: num(s.rate), cash: num(s.cash),
    ideas: (Array.isArray(s.ideas) ? s.ideas : []).slice(0, 3).map((t) => tidy(t, 60)).filter((t) => t && !rude(t) && !leaks(t)), say: old?.say,
  };
}

async function sit(id: string, code: string, now: number): Promise<boolean> { // take a free seat, or one nobody has used for a week
  for (let k = 0; k < SEATS; k++) if (Number(await one("HSETNX", B(code), "s:" + k, id))) return true;
  const raw = hash(await one("HGETALL", B(code)));
  for (let k = 0; k < SEATS; k++) {
    const who = raw["s:" + k], p = parse<Snap>(raw["p:" + who]);
    if (now - (p?.seen ?? 0) > 7 * 24 * HOUR) { await pipe([["HDEL", B(code), "p:" + who], ["HSET", B(code), "s:" + k, id], ["HDEL", P(who), "block"]]); return true; }
  }
  await one("ZREM", "ml:open", code);
  return false;
}
async function settle(id: string, now: number, want?: string): Promise<string | null> {
  const from = String((await one("HGET", P(id), "block")) ?? "");
  if (want && want === from) return want;
  if (want && !Number(await one("EXISTS", B(want)))) return null;
  const open = want ? [want] : ((await one("ZREVRANGE", "ml:open", 0, 7)) as string[]).filter((c) => c !== from);
  let code = "";
  for (const c of open) if (await sit(id, c, now)) { code = c; break; }
  if (!code && want) return null;
  if (!code) { if (from) return from; code = key(5); await sit(id, code, now); }
  const cmds: Cmd[] = [["HSET", P(id), "block", code], ["EXPIRE", B(code), KEEP], ["ZADD", "ml:open", now, code]];
  if (from) {
    const old = hash(await one("HGETALL", B(from)));
    for (const f of ["p", "sh", "lk", "cd", "gd"]) if (old[f + ":" + id]) cmds.push(["HSET", B(code), f + ":" + id, old[f + ":" + id]], ["HDEL", B(from), f + ":" + id]);
    for (const [f, v] of Object.entries(old)) if ((f.startsWith("s:") && v === id) || f.startsWith(`rv:${id}:`) || (f.startsWith("rv:") && f.endsWith(":" + id))) cmds.push(["HDEL", B(from), f]);
    if (!Object.entries(old).some(([f, v]) => f.startsWith("s:") && v !== id)) cmds.push(["DEL", B(from)], ["ZREM", "ml:open", from]); // nobody left
  }
  await pipe(cmds);
  return code;
}

// An agent has arrived. Whoever's sync notices first settles it; HDEL makes sure it only happens once.
async function resolve(b: Block, m: Mission, now: number) {
  if (!Number(await one("HDEL", B(b.code), "m:" + m.id))) return;
  b.missions = b.missions.filter((x) => x !== m);
  const a = b.players[m.from], v = b.players[m.to];
  if (!a || !v) return;
  const live = v.bot || now - v.seen < ONLINE, safe = at(b, "sh:" + m.to) > now;
  const chance = Math.max(0.2, ODDS[m.kind] - 0.1 * at(b, "gd:" + m.to) + (m.rev ? 0.2 : 0)), ok = !safe && rnd() < chance;
  const out: Record<string, unknown> = { kind: m.kind, ok, safe, rev: !!m.rev };
  if (ok) {
    if (m.kind === "burglar") {
      const cap = a.bot ? v.rate * 60 : Math.max(500, a.rate * 600);
      out.sum = Math.floor(v.bot ? Math.max(300, a.rate * 75) : Math.max(Math.min(v.cash * 0.08, v.rate * 180, cap) * (live ? 1 : 0.5), Math.min(m.rev ?? 0, cap)));
    }
    if (m.kind === "saboteur") { const up = [0, 1, 2, 3, 4].filter((i) => v.lv[i] > 0); out.stall = up[randomInt(up.length)] ?? 0; out.secs = live ? 180 : 60; }
    if (m.kind === "spy") out.idea = v.ideas.length ? v.ideas[randomInt(v.ideas.length)] : "";
    if (!v.bot) { // a hit buys the victim some peace, and a shot at revenge
      const cmds: Cmd[] = [["HSET", B(b.code), "sh:" + m.to, now + (live ? 6 * MIN : 3 * HOUR)]];
      if (!a.bot) cmds.push(["HSET", B(b.code), `rv:${m.to}:${m.from}`, JSON.stringify({ until: now + 12 * HOUR, sum: out.sum ?? 0 })]);
      await pipe(cmds); b.raw["sh:" + m.to] = String(now + (live ? 6 * MIN : 3 * HOUR));
    }
  }
  await tell(m.from, { t: "sent", who: m.to, name: v.name, ...out });
  await tell(m.to, { t: "hit", who: m.from, name: a.name, ...out, at: now });
}

async function sync(id: string, me: Record<string, string>, b: Body, now: number): Promise<Reply> {
  let code = me.block ?? "", name = me.name ?? "";
  if (!name) { for (let i = 0; i < 6 && !name; i++) { const n = madeUp(rnd); if (await one("SET", "ml:n:" + n.toLowerCase(), id, "NX", "EX", KEEP)) name = n; } name ||= "Player " + id.slice(1, 6); await one("HSET", P(id), "name", name); }
  let missed = false;
  if (typeof b.block === "string" && CODE.test(b.block)) { const c = await settle(id, now, b.block); if (c) code = c; else missed = true; }
  if (!code) code = (await settle(id, now))!;
  let B0 = await loadBlock(code, now);
  if (!Object.values(B0.seats).includes(id)) { await one("HDEL", P(id), "block"); code = (await settle(id, now))!; B0 = await loadBlock(code, now); } // gone for a week and the seat was needed
  // Nobody else has ever moved in here? On arrival, go and look for a block with people on it.
  if (b.hello && !missed && Object.values(B0.seats).filter((x) => ID.test(x)).length === 1) { const c = await settle(id, now); if (c && c !== code) { code = c; B0 = await loadBlock(code, now); } }
  const mine = snapshot(b.snap, name, now, B0.players[id] ?? null), fresh = b.hello === true || rnd() < 0.05;
  B0.players[id] = mine;
  const humans = Object.entries(B0.players).filter(([, p]) => !p.bot), here = humans.filter(([, p]) => now - p.seen < ONLINE).length, goal = 120 * here, taps = Math.floor(num(b.taps, 80));
  const cmds: Cmd[] = [["HSET", B(code), "p:" + id, JSON.stringify(mine)], ["LRANGE", IN(id), 0, -1], ["HGETALL", F(id)], ["ZADD", "ml:open", now, code], ["HINCRBY", B(code), "pn", at(B0, "pu") > now ? 0 : taps]];
  if (fresh) cmds.push(["EXPIRE", B(code), KEEP], ["EXPIRE", P(id), KEEP], ["EXPIRE", F(id), KEEP], ["EXPIRE", "ml:n:" + name.toLowerCase(), KEEP], ["ZREMRANGEBYRANK", "ml:open", 0, -500]);
  const [, inbox, fr, , pn] = await pipe(cmds);
  let party = Number(pn), until = at(B0, "pu");
  if (party >= goal && until < now) { until = now + MIN; party = 0; await pipe([["HSET", B(code), "pu", until, "pn", 0]]); }
  for (const m of [...B0.missions]) if (m.t1 <= now) await resolve(B0, m, now);
  // A computer neighbour tries its luck now and then.
  const bots = Object.keys(B0.players).filter((k) => BOT.test(k));
  if (b.hello) await one("HSETNX", B(code), "bt", now); // nobody is robbed in their first few minutes
  if (bots.length && strong(mine) && now - at(B0, "bt") > 7 * MIN && at(B0, "sh:" + id) < now && !b.hello && rnd() < 0.05 && !B0.missions.some((m) => m.to === id)) {
    const m: Mission = { id: key(8), from: bots[randomInt(bots.length)], to: id, kind: (["burglar", "saboteur", "burglar"] as Kind[])[randomInt(3)], t0: now, t1: now + TRAVEL };
    await pipe([["HSET", B(code), "m:" + m.id, JSON.stringify(m), "bt", now]]); B0.missions.push(m);
  }
  const events = (inbox as string[]).map((e) => parse<{ n: number }>(e)).filter((e): e is { n: number } => !!e), ack = num(b.ack), done = events.filter((e) => e.n <= ack).length;
  if (done) await one("LTRIM", IN(id), done, -1);
  const friends = hash(fr);
  const show = Object.entries(B0.seats).filter(([, k]) => B0.players[k]).map(([seat, k]) => {
    const p = B0.players[k], q = friends[k];
    return { id: k, seat: +seat, name: q === "no" ? "Blocked player" : p.name, on: !!p.bot || now - p.seen < ONLINE, seen: p.seen, place: p.place, lv: p.lv, skin: p.skin, hd: p.hd, rate: p.rate, cash: p.cash, ideas: q === "no" ? 0 : p.ideas.length, bot: !!p.bot, safe: at(B0, "sh:" + k), guards: at(B0, "gd:" + k), fresh: !strong(p), say: p.say && now - p.say.t < 12_000 ? { q: PHRASES[p.say.q], t: p.say.t } : null, friend: q ?? "" };
  });
  const rev: Record<string, number> = {};
  for (const [f, v] of Object.entries(B0.raw)) if (f.startsWith(`rv:${id}:`)) { const r = parse<{ until: number }>(v); if (r && r.until > now) rev[f.split(":")[2]] = r.until; }
  return [200, { now, id, name, code, missed, muted: !!me.muted, players: show, missions: B0.missions.map(({ rev: r, ...m }) => ({ ...m, rev: !!r })), events: events.filter((e) => e.n > ack), lock: at(B0, "lk:" + id), cool: at(B0, "cd:" + id), rev, party: { n: party, goal, until }, asks: Object.values(friends).filter((v) => v === "in").length, live: here }];
}

async function setFriend(id: string, name: string, other: string): Promise<Reply> { // ask, or accept if they already asked
  if (other === id) return [400, { error: "That is you." }];
  const [mine, theirs] = (await pipe([["HGET", F(id), other], ["HGET", F(other), id]])) as (string | null)[];
  if (mine === "yes") return [200, { friend: "yes" }];
  if (theirs === "no") return [200, { friend: "out" }]; // they blocked you: say nothing
  if (Number(await one("HLEN", F(id))) >= 100) return [400, { error: "Your friends list is full." }];
  const yes = mine === "in" || theirs === "out";
  await pipe([["HSET", F(id), other, yes ? "yes" : "out"], ["HSET", F(other), id, yes ? "yes" : "in"], ["EXPIRE", F(id), KEEP], ["EXPIRE", F(other), KEEP]]);
  if (mine !== "out") await tell(other, { t: yes ? "friends" : "ask", who: id, name });
  return [200, { friend: yes ? "yes" : "out" }];
}

async function act(op: string, id: string, me: Record<string, string>, b: Body, now: number): Promise<Reply> {
  const code = me.block, who = String(b.who ?? "");
  if (!code || !me.name) return [409, { error: "Join a block first." }];
  if (op === "leave") { // erase this player: their seat, name, friends and messages
    const raw = hash(await one("HGETALL", B(code))), seat = Object.keys(raw).filter((k) => k.startsWith("s:") && raw[k] === id), pals = Object.keys(hash(await one("HGETALL", F(id))));
    const mine = Object.keys(raw).filter((k) => ["p:", "sh:", "lk:", "cd:", "gd:"].some((x) => k === x + id) || (k.startsWith("rv:") && k.includes(id)) || (k.startsWith("m:") && raw[k].includes(id)));
    await pipe([["HDEL", B(code), ...seat, ...mine, "-"], ["DEL", P(id), IN(id), F(id), "ml:n:" + me.name.toLowerCase(), "ml:cd:" + id, ...pals.map((x) => DM(id, x))], ...pals.map((x): Cmd => ["HDEL", F(x), id])]);
    return [200, { gone: true }];
  }
  if (op === "name") {
    const n = tidy(b.name, 40), bad = nameProblem(n); if (bad) return [400, { error: bad }];
    const owner = await one("GET", "ml:n:" + n.toLowerCase()); if (owner && owner !== id) return [409, { error: "Somebody has that name." }];
    if (!owner && !(await one("SET", "ml:n:" + n.toLowerCase(), id, "NX", "EX", KEEP))) return [409, { error: "Somebody has that name." }];
    const p = parse<Snap>((await one("HGET", B(code), "p:" + id)) as string | null), cmds: Cmd[] = [["HSET", P(id), "name", n]];
    if (me.name.toLowerCase() !== n.toLowerCase()) cmds.push(["DEL", "ml:n:" + me.name.toLowerCase()]); if (p) cmds.push(["HSET", B(code), "p:" + id, JSON.stringify({ ...p, name: n })]);
    await pipe(cmds); return [200, { name: n }];
  }
  if (op === "friends") {
    const f = hash(await one("HGETALL", F(id))), ids = Object.keys(f).slice(0, 100), docs = (await pipe(ids.map((k) => ["HGETALL", P(k)]))).map(hash), snaps = (await pipe(ids.map((k, i) => ["HGET", B(docs[i].block || "none"), "p:" + k]))) as (string | null)[];
    return [200, { friends: ids.map((k, i) => { const p = parse<Snap>(snaps[i]), yes = f[k] === "yes"; return { id: k, state: f[k], name: docs[i].name ?? "Somebody", on: yes && !!p && now - p.seen < ONLINE, place: yes ? p?.place ?? 0 : 0, rate: yes ? p?.rate ?? 0 : 0, here: docs[i].block === code, code: yes ? docs[i].block ?? "" : "" }; }) }];
  }
  if (op === "befriend" && typeof b.name === "string") {
    const other = await one("GET", "ml:n:" + tidy(b.name, 40).toLowerCase()); if (!other) return [404, { error: "Nobody has that name." }];
    return setFriend(id, me.name, String(other));
  }
  if (op === "lock") {
    const [ready, until] = ((await one("HMGET", B(code), "lk:" + id, "sh:" + id)) as (string | null)[]).map(Number); if (ready > now) return [409, { error: "The lock is still recharging." }];
    await one("HSET", B(code), "lk:" + id, now + 6 * MIN, "sh:" + id, Math.max(until, now + 90_000)); return [200, {}];
  }
  if (op === "guard") {
    if (Number((await one("HGET", B(code), "gd:" + id)) ?? 0) >= 5) return [409, { error: "You have all five guards." }];
    return [200, { guards: Number(await one("HINCRBY", B(code), "gd:" + id, 1)) }];
  }
  if (op === "say") {
    const q = Math.floor(num(b.q, PHRASES.length - 1)), p = parse<Snap>((await one("HGET", B(code), "p:" + id)) as string | null); if (!p) return [409, { error: "Join a block first." }];
    await one("HSET", B(code), "p:" + id, JSON.stringify({ ...p, say: { q, t: now } }));
    if (ID.test(who) && who !== id) { const [f, there] = (await pipe([["HGET", F(who), id], ["HEXISTS", B(code), "p:" + who]])) as (string | number | null)[]; if (f !== "no" && (Number(there) || f === "yes")) await tell(who, { t: "say", who: id, name: me.name, text: PHRASES[q] }); }
    return [200, {}];
  }
  if (op === "catch") {
    const m = parse<Mission>((await one("HGET", B(code), "m:" + String(b.id ?? "").slice(0, 12))) as string | null);
    if (!m || m.to !== id || m.t1 <= now || !Number(await one("HDEL", B(code), "m:" + m.id))) return [409, { error: "Too late, they got away." }];
    const blk = await loadBlock(code, now), a = blk.players[m.from];
    await tell(m.from, { t: "caught", who: id, name: me.name, kind: m.kind }); return [200, { name: a?.name ?? "Somebody", kind: m.kind }];
  }
  if (op === "send") {
    const kind = b.kind as Kind; if (!(kind in ODDS) || !(ID.test(who) || BOT.test(who)) || who === id) return [400, { error: "Pick a neighbour." }];
    const blk = await loadBlock(code, now), a = blk.players[id], v = blk.players[who];
    if (!a || !v) return [409, { error: "They have left the block." }];
    if (!strong(a)) return [409, { error: "Open your fourth stall before you hire agents." }];
    if (!v.bot && !strong(v)) return [409, { error: "They are still new. Give them a chance." }];
    if (at(blk, "sh:" + who) > now) return [409, { error: "They are protected right now." }];
    if (blk.missions.some((m) => m.from === id)) return [409, { error: "Your last agent is still out." }];
    if (blk.missions.some((m) => m.to === who)) return [409, { error: "Someone is already on their way there." }];
    if (!(await one("SET", "ml:cd:" + id, 1, "NX", "PX", 75_000))) return [409, { error: "Your agents need a minute." }];
    const r = parse<{ until: number; sum: number }>(blk.raw[`rv:${id}:${who}`]), m: Mission = { id: key(8), from: id, to: who, kind, t0: now, t1: now + TRAVEL, ...(r && r.until > now ? { rev: r.sum + 1 } : {}) };
    const cmds: Cmd[] = [["HSET", B(code), "m:" + m.id, JSON.stringify(m), "cd:" + id, now + 75_000], ["HDEL", B(code), "sh:" + id]]; // attacking gives up your own protection
    if (m.rev) cmds.push(["HDEL", B(code), `rv:${id}:${who}`]);
    await pipe(cmds); return [200, { mission: { ...m, rev: !!m.rev } }];
  }
  if (!ID.test(who) || who === id) return [400, { error: "Pick a player." }];
  if (op === "befriend") return setFriend(id, me.name, who);
  if (op === "unfriend") { await pipe([["HDEL", F(id), who], ["HDEL", F(who), id], ["DEL", DM(id, who)]]); return [200, { friend: "" }]; }
  if (op === "block") {
    const them = await one("HGET", F(who), id), cmds: Cmd[] = [["HSET", F(id), who, "no"], ["DEL", DM(id, who)]]; if (them && them !== "no") cmds.push(["HDEL", F(who), id]);
    if (b.report) cmds.push(["SADD", "ml:rep:" + who, id], ["EXPIRE", "ml:rep:" + who, KEEP]); await pipe(cmds);
    if (b.report && Number(await one("SCARD", "ml:rep:" + who)) >= 3) await one("HSET", P(who), "muted", 1); // three different reporters switches typing off
    return [200, { friend: "no" }];
  }
  const both = ((await pipe([["HGET", F(id), who], ["HGET", F(who), id]])) as string[]).every((v) => v === "yes");
  if (!both) return [403, { error: "You can type messages once you are both friends." }];
  if (op === "thread") return [200, { thread: ((await one("LRANGE", DM(id, who), 0, -1)) as string[]).map((m) => parse<{ f: string; x: string; t: number }>(m)).filter((m) => !!m).map((m) => ({ me: m!.f === id, text: m!.x, t: m!.t })) }];
  if (op === "text") {
    const x = tidy(b.text, 140); if (!x) return [400, { error: "Type something first." }];
    if (me.muted) return [403, { error: "Typing is switched off for you. Quick messages still work." }];
    if (leaks(x)) return [400, { error: "Links, numbers and handles can't be sent here." }]; if (rude(x)) return [400, { error: "Try saying that another way." }];
    await pipe([["RPUSH", DM(id, who), JSON.stringify({ f: id, x, t: now })], ["LTRIM", DM(id, who), -40, -1], ["EXPIRE", DM(id, who), 30 * 24 * 3600]]);
    await tell(who, { t: "text", who: id, name: me.name, text: x }); return [200, {}];
  }
  return [400, { error: "Unknown request." }];
}

export async function POST(request: Request) {
  const reply = (code: number, body: unknown) => Response.json(body, { status: code, headers: { "Cache-Control": "no-store" } });
  if (!hasStore()) return reply(503, { error: "Multiplayer isn't switched on." });
  let b: Body;
  try { const t = await request.text(); if (t.length > 4096) return reply(413, { error: "Too big." }); b = JSON.parse(t) as Body; } catch { return reply(400, { error: "Bad request." }); }
  if (!b || typeof b !== "object" || !PID.test(String(b.pid ?? ""))) return reply(400, { error: "Bad request." });
  const id = idOf(String(b.pid)), op = String(b.op ?? ""), now = Date.now();
  try {
    const slot = Math.floor(now / MIN), lim = `ml:rl:${op === "sync" ? "s" : "a"}:${id}:${slot}`;
    const [me0, n] = await pipe([["HGETALL", P(id)], ["INCR", lim], ["EXPIRE", lim, 90]]), me = hash(me0);
    if (Number(n) > (op === "sync" ? 40 : 30)) return reply(429, { error: "Slow down a little." });
    if (!me.name) { // a brand new player: a few an hour per address is plenty
      const ip = "ml:ip:" + createHash("sha256").update((request.headers.get("x-forwarded-for") ?? "local").split(",")[0]).digest("hex").slice(0, 16), [c] = await pipe([["INCR", ip], ["EXPIRE", ip, 3600]]);
      if (Number(c) > 40) return reply(429, { error: "Too many new players from here. Try again later." });
    }
    const [code, body] = op === "sync" ? await sync(id, me, b, now) : await act(op, id, me, b, now);
    return reply(code, body);
  } catch (e) { console.error("midnight-lot", op, e instanceof Error ? e.message : e); return reply(502, { error: "The block can't be reached right now." }); }
}

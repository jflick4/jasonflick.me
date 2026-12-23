// Parking Lot FC (public/parking-lot-fc/) game state: online rivalries between two phones.
// One Redis hash per rivalry, stored through Upstash's REST API (no client library):
//   d:<key>  document fields (seats, names, paint, record, match, taunt, v) as JSON
//   v        document version, bumped on every write
//   e:<n>    recent live events (shot / nitro / honk), about the last 24 kept
//   p:<pid>  each player's presence and heartbeat time
// Play-by-text games keep a mailbox: the latest move link code, so a phone that already has the game can
// notice the other player's move without waiting for the text. It lives in Redis (plfc:m:<game>) when there
// is one, otherwise in Vercel Blob (private file plfc/<game>.json). Blob's free tier is 2k writes and 10k reads
// a month, so the game polls it sparingly.
// Text games also share a live view while both pages are open (Redis only): plfc:tp:<game> holds each side's
// heartbeat (every ~10s, kept up to 6h) and current aim, so the waiting player can watch the other one aim.
// Everything that happens in a game is also PUBLISHed to plfc:ch:<game>; stream/route.ts forwards that to the
// phones as Server-Sent Events, so moves, aim and presence arrive in about a second without polling.
// Needs a Redis database connected to the Vercel project. Either kind from Vercel's Storage tab works:
//   Upstash (REST: KV_REST_API_URL + KV_REST_API_TOKEN, preferred)  or  any Redis via REDIS_URL (TCP).
// Without one, POST answers 503 and the game shows that online play isn't switched on.
import { createClient } from "redis";
import { tcpUrl } from "./redis-url";
import { get as blobGet, put as blobPut, del as blobDel } from "@vercel/blob";
import { promises as fs } from "fs";
import { after } from "next/server";
import { createHash, randomInt } from "crypto";
import { LOG_KEY, LOG_KEEP, LOG_TTL, cleanBatch, readBatches, summarize, visits } from "./log";
import { planNotes, sendJobs, getVapid, cleanSub, SUB_KEY, SUB_TTL, type PushJob } from "./push";

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Obj = { [k: string]: Json };
type Store = { kind: "rest"; url: string; token: string } | { kind: "tcp"; url: string };
type Result = [number, Obj];

const DOC_KEYS = ["v", "seats", "names", "paint", "record", "match", "taunt", "bots"];   // bots: {drv: who runs the computer seats, lvl}
const TOPICS = ["shot", "nitro", "honk"];
const TTL = 60 * 24 * 3600;
const ID_RE = /^[a-z0-9]{6,24}$/;
const PID_RE = /^[a-z0-9]{8,32}$/;
const CH = (id: string) => "plfc:ch:" + id;
const IDX = "plfc:idx";                          // sorted set of every game, scored by its last write (ms): the lobby list reads this instead of scanning
const STAT = "plfc:stat";                        // lifetime counters: started (a match's first shot) and finished (a match won)
// A pid is the only proof of who somebody is (there is no login), so it never leaves the server except to its own phone.
// Everyone else sees an alias: always the same for one player, useless for playing as them (PID_RE rejects it).
const alias = (pid: string) => "x_" + createHash("sha256").update("plfc-alias:" + pid).digest("hex").slice(0, 24);
const seenBy = (holder: Json, me: string): Json => (typeof holder === "string" && holder && holder !== "cpu" && holder !== me ? alias(holder) : holder);
function docFor(doc: Obj | null, me: string): Obj | null {
  if (!doc) return doc;
  const d: Obj = { ...doc };
  if (isObj(d.seats)) d.seats = Object.fromEntries(Object.entries(d.seats).map(([k, v]) => [k, seenBy(v, me)]));
  if (isObj(d.bots) && "drv" in d.bots) d.bots = { ...d.bots, drv: seenBy(d.bots.drv, me) };
  return d;
}
/* What a player may write about seats: sit down themselves, stand up, or add and remove a computer. Never move somebody else. */
function ownSeats(src: Obj, cur: Obj, me: string): void {
  if (isObj(src.seats)) src.seats = Object.fromEntries(Object.entries(src.seats).filter(([k, v]) => {
    const c = cur[k] ?? null, free = c === null || c === "cpu" || c === me;
    return v === me || ((v === null || v === "cpu") && free);
  }));
  if (isObj(src.bots) && "drv" in src.bots && src.bots.drv !== me) { const b = { ...src.bots }; delete b.drv; src.bots = b; }
}
const pubCmd = (id: string, msg: Obj): string[] => ["PUBLISH", CH(id), JSON.stringify(msg)];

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
  // Connected with a custom prefix? Recognise the values instead of the names.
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

// One connection per warm function instance; dropped and rebuilt on any connection error.
type Tcp = { sendCommand(args: string[]): Promise<unknown> };
let tcp: Promise<Tcp> | null = null;
function tcpClient(url: string): Promise<Tcp> {
  if (!tcp) {
    // RESP2 so HGETALL comes back as a flat [field, value, ...] list, same as Upstash REST.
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

// ---- Vercel Blob (mailbox only) ----
type BlobCfg = { token?: string; storeId?: string; dir?: string };
function blobCfg(): BlobCfg | null {
  const env = process.env;
  if (env.PLFC_FAKE_BLOB_DIR) return { dir: env.PLFC_FAKE_BLOB_DIR };          // local testing only
  for (const k of ["BLOB_READ_WRITE_TOKEN", ...Object.keys(env).filter((k) => /_READ_WRITE_TOKEN$/.test(k))]) {
    if (env[k] && env[k]!.startsWith("vercel_blob_rw_")) return { token: env[k] };
  }
  for (const k of ["BLOB_STORE_ID", ...Object.keys(env).filter((k) => /BLOB_STORE_ID$/.test(k))]) {
    if (env[k]) return { storeId: env[k] };                                      // OIDC auth, handled by the SDK
  }
  return null;
}
const blobPath = (gid: string) => "plfc/" + gid + ".json";
async function blobRead(B: BlobCfg, gid: string): Promise<Obj | null> {
  if (B.dir) { try { const v = parse(await fs.readFile(B.dir + "/" + gid + ".json", "utf8")); return isObj(v) ? v : null; } catch { return null; } }
  const r = await blobGet(blobPath(gid), { access: "private", useCache: false, token: B.token, storeId: B.storeId });
  if (!r || r.statusCode !== 200 || !r.stream) return null;
  const v = parse(await new Response(r.stream).text());
  return isObj(v) ? v : null;
}
async function blobWrite(B: BlobCfg, gid: string, v: Obj): Promise<void> {
  const body = JSON.stringify(v);
  if (B.dir) { await fs.mkdir(B.dir, { recursive: true }); await fs.writeFile(B.dir + "/" + gid + ".json", body); return; }
  await blobPut(blobPath(gid), body, { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json", cacheControlMaxAge: 60, token: B.token, storeId: B.storeId });
}
async function blobDelete(B: BlobCfg, gid: string): Promise<void> {
  if (B.dir) { await fs.rm(B.dir + "/" + gid + ".json", { force: true }); return; }
  await blobDel(blobPath(gid), { token: B.token, storeId: B.storeId });
}
// Short per-instance memory so overlapping checks of the same game don't each cost a Blob read.
const seen = new Map<string, { at: number; v: Obj | null }>();
async function mailRead(B: BlobCfg, gid: string, fresh = false): Promise<Obj | null> {
  const c = seen.get(gid);
  if (!fresh && c && Date.now() - c.at < 8000) return c.v;
  const v = await blobRead(B, gid);
  seen.set(gid, { at: Date.now(), v });
  if (seen.size > 500) seen.clear();
  return v;
}
async function mailBlob(B: BlobCfg, b: Obj): Promise<Result> {
  const id = String(b.id), now = Date.now();
  switch (b.op) {
    case "mail_put": {
      const code = b.code, mn = Number(b.mn), seq = Number(b.seq), by = b.by;
      if (typeof code !== "string" || !/^[zj][A-Za-z0-9_-]{8,8000}$/.test(code) || !Number.isInteger(mn) || !Number.isInteger(seq) || (by !== "blue" && by !== "red")) return [400, { error: "bad move" }];
      const cur = await mailRead(B, id, true);
      const cmn = Number(cur?.mn ?? 0), cseq = Number(cur?.seq ?? -1);
      if (cmn > mn || (cmn === mn && cseq >= seq)) return [200, { stored: false }];   // never replace a newer move
      const v: Obj = { code, mn, seq, by, at: now };
      await blobWrite(B, id, v);
      seen.set(id, { at: now, v });
      return [200, { stored: true }];
    }
    case "mail_check": {
      const ids = Array.isArray(b.ids) ? b.ids.filter((x): x is string => typeof x === "string" && ID_RE.test(x)).slice(0, 6) : [];
      const games: Obj = {};
      for (const g of ids) { const v = await mailRead(B, g); if (v) games[g] = { mn: Number(v.mn), seq: Number(v.seq), by: String(v.by), at: Number(v.at) }; }
      return [200, { games }];
    }
    case "mail_get": {
      const v = await mailRead(B, id, true);
      if (!v || typeof v.code !== "string") return [404, { error: "no move" }];
      return [200, { code: v.code, mn: Number(v.mn), seq: Number(v.seq), by: String(v.by) }];
    }
  }
  return [400, { error: "bad op" }];
}

const isObj = (x: unknown): x is Obj => !!x && typeof x === "object" && !Array.isArray(x);
function toObj(v: Json): Record<string, string> {
  const o: Record<string, string> = {};
  if (Array.isArray(v)) for (let i = 0; i + 1 < v.length; i += 2) o[String(v[i])] = String(v[i + 1]);
  return o;
}
function merge(a: Obj, b: Obj): Obj {
  for (const k of Object.keys(b)) {
    const av = a[k], bv = b[k];
    if (isObj(bv) && isObj(av)) merge(av, bv);
    else a[k] = bv;
  }
  return a;
}
function parse(s: string | null | undefined): Json {
  if (s == null) return null;
  try { return JSON.parse(s) as Json; } catch { return null; }
}
function docOf(h: Record<string, string>): Obj | null {
  const d: Obj = {};
  let any = false;
  for (const k of DOC_KEYS) if (h["d:" + k] != null) { d[k] = parse(h["d:" + k]); any = true; }
  return any ? d : null;
}
const reply = (code: number, body: Obj) =>
  Response.json(body, { status: code, headers: { "Cache-Control": "no-store" } });
const replyCached = (body: Obj) =>        // public lobby numbers: the edge may keep them for a few seconds so a crowd doesn't hammer Redis
  Response.json(body, { status: 200, headers: { "Cache-Control": "public, s-maxage=10, stale-while-revalidate=30" } });

// Games that existed before the index and counters did: read them once and fill both in. Safe to run twice; one instance at a time.
let seeded = false;
async function ensureSeed(R: Store): Promise<void> {
  if (seeded) return;
  if (Number((await pipe(R, [["EXISTS", "plfc:seeded"]]))[0]) === 1) { seeded = true; return; }
  if ((await pipe(R, [["SET", "plfc:seed:lock", "1", "NX", "EX", 120]]))[0] !== "OK") return;
  const now = Date.now(), keys: string[] = [];
  let cur = "0";
  do {
    const r = (await pipe(R, [["SCAN", cur, "MATCH", "plfc:g:*", "COUNT", 500]]))[0];
    if (!Array.isArray(r)) break;
    cur = String(r[0]);
    for (const k of (Array.isArray(r[1]) ? r[1] : [])) if (!String(k).startsWith("plfc:g:selftest")) keys.push(String(k));
  } while (cur !== "0" && keys.length < 20000);
  let started = 0, finished = 0;
  for (let i = 0; i < keys.length; i += 150) {
    const batch = keys.slice(i, i + 150);
    const out = await pipe(R, batch.flatMap((k) => [["HMGET", k, "d:match", "d:record"], ["TTL", k]]));
    const adds: (string | number)[] = [];
    batch.forEach((k, j) => {
      const h = out[2 * j], ttl = Number(out[2 * j + 1]);
      if (!Array.isArray(h)) return;
      const m = parse(h[0] == null ? null : String(h[0])), rec = parse(h[1] == null ? null : String(h[1]));
      if (!isObj(m)) return;
      let fin = isObj(rec) ? Object.values(rec).reduce<number>((a, v) => a + (typeof v === "number" && v > 0 ? v : 0), 0) : 0;
      if (m.status === "over" && fin === 0) fin = 1;
      finished += fin; started += fin + (m.status === "play" && Number(m.seq) > 0 ? 1 : 0);
      adds.push(ttl > 0 ? now - (TTL - ttl) * 1000 : now, k.slice("plfc:g:".length));
    });
    if (adds.length) await pipe(R, [["ZADD", IDX, ...adds]]);
  }
  await pipe(R, [["HINCRBY", STAT, "started", started], ["HINCRBY", STAT, "finished", finished], ["SET", "plfc:seeded", "1"]]);
  seeded = true;
}
const clean16 = (s: unknown) => String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 16);
const RUDE = /H[I1]TLER|NAZI|\bKKK\b|N[I1]GG|FAGG?OT|\bRAPE|CUNT|FUCK|SH[I1]T/i;      // not on the public list; the seat's colour is shown instead
const SIDES_OF = (quad: boolean) => (quad ? ["blue", "red", "green", "gold"] : ["blue", "red"]);
/* One lobby row from a stored game. No ids of people, only what the board shows: who sits where, whose move it is, how it stands. */
function lobbyRow(gid: string, at: number, h: unknown[]): Obj | null {
  const m = parse(h[0] == null ? null : String(h[0])), seats = parse(h[1] == null ? null : String(h[1])), names = parse(h[2] == null ? null : String(h[2])), rec = parse(h[3] == null ? null : String(h[3]));
  if (!isObj(m)) return null;
  const quad = m.k === 4, sides = SIDES_OF(quad), S = isObj(seats) ? seats : {}, N = isObj(names) ? names : {};
  const who = sides.map((sd) => {
    const v = S[sd];
    if (v === "cpu") return { n: "CPU", c: "c" };
    if (typeof v === "string" && v) { const n = clean16(N[sd]); return { n: n && !RUDE.test(n) ? n : sd.toUpperCase(), c: "h" }; }
    return { n: "", c: "-" };
  });
  let done = isObj(rec) ? Object.values(rec).reduce<number>((a, v) => a + (typeof v === "number" && v > 0 ? v : 0), 0) : 0;
  if (m.status === "over" && done === 0) done = 1;
  const sc = isObj(m.score) ? m.score : {};
  return {
    id: gid, q: quad ? 1 : 0, at, who,
    st: m.status === "over" ? "over" : Number(m.seq) > 0 ? "play" : "new",
    turn: sides.indexOf(String(m.turn)), win: m.status === "over" ? sides.indexOf(String(m.winner)) : -1,
    score: sides.map((sd) => (typeof sc[sd] === "number" ? (sc[sd] as number) : 0)),
    shots: Math.max(0, Math.min(99999, Number(m.seq) || 0)), done,
  };
}
let lobbyCache: { at: number; body: Obj } | null = null;
async function lobby(R: Store): Promise<Obj> {
  const now = Date.now();
  if (lobbyCache && now - lobbyCache.at < (process.env.PLFC_NO_CACHE === "1" ? 0 : 8000)) return lobbyCache.body;      // (tests switch the cache off)
  await ensureSeed(R);
  await pipe(R, [["ZREMRANGEBYSCORE", IDX, "-inf", now - TTL * 1000]]);
  const out = await pipe(R, [["ZREVRANGE", IDX, 0, 249, "WITHSCORES"], ["ZCARD", IDX], ["HMGET", STAT, "started", "finished"]]);
  const flat = Array.isArray(out[0]) ? out[0] : [], ids: string[] = [], ats: number[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) { ids.push(String(flat[i])); ats.push(Number(flat[i + 1])); }
  const rows: Obj[] = [], gone: string[] = [];
  if (ids.length) {
    const docs = await pipe(R, ids.map((g) => ["HMGET", "plfc:g:" + g, "d:match", "d:seats", "d:names", "d:record"]));
    ids.forEach((g, i) => { const d = docs[i], row = Array.isArray(d) ? lobbyRow(g, ats[i], d) : null; if (row) rows.push(row); else if (Array.isArray(d) && d.every((x) => x == null)) gone.push(g); });
    if (gone.length) await pipe(R, [["ZREM", IDX, ...gone]]);
  }
  const st = Array.isArray(out[2]) ? out[2] : [];
  const body: Obj = { ok: true, now, total: Number(out[1]) || rows.length, started: Number(st[0]) || 0, finished: Number(st[1]) || 0, games: rows };
  lobbyCache = { at: now, body };
  return body;
}

async function run(R: Store, b: Obj, jobs?: PushJob[]): Promise<Result> {
  const id = String(b.id), pid = String(b.pid), K = "plfc:g:" + id, now = Date.now();
  switch (b.op) {
    case "poll": {
      const cmds: (string | number)[][] = [];
      if (b.pres !== undefined) {
        const pj = JSON.stringify({ p: isObj(b.pres) ? b.pres : {}, at: now });
        if (pj.length > 2048) return [400, { error: "presence too big" }];
        cmds.push(["HSET", K, "p:" + pid, pj]);
        cmds.push(pubCmd(id, { t: "pres2", pid: alias(pid), pres: isObj(b.pres) ? b.pres : {}, at: now }));
      }
      cmds.push(["HGETALL", K]);
      const out = await pipe(R, cmds);
      const h = toObj(out[out.length - 1]);
      const v = Number(h.v || 0);
      const ev: Obj[] = [], peers: Obj[] = [];
      const resp: Obj = { v, now, you: alias(pid), ev, peers };
      if (v !== b.v) resp.doc = docFor(docOf(h), pid);
      for (const k of Object.keys(h)) {
        if (k.startsWith("e:")) { const e = parse(h[k]); if (isObj(e)) ev.push({ ...e, from: seenBy(e.from, pid) }); }
        else if (k.startsWith("p:")) {
          const p = parse(h[k]);
          if (isObj(p) && typeof p.at === "number" && now - p.at < 60000) peers.push({ pid: seenBy(k.slice(2), pid), pres: p.p, at: p.at });
        }
      }
      ev.sort((x, y) => Number(x.n) - Number(y.n));
      return [200, resp];
    }
    case "get": {
      const h = toObj((await pipe(R, [["HGETALL", K]]))[0]);
      return [200, { v: Number(h.v || 0), doc: docFor(docOf(h), pid) }];
    }
    case "set":
    case "update": {
      const src = b.op === "set" ? b.doc : b.patch;
      if (!isObj(src) || JSON.stringify(src).length > 24000) return [400, { error: "bad document" }];
      // Only someone sitting in the game, or sitting down with this very write, may change it.
      const now0 = parse(((await pipe(R, [["HGET", K, "d:seats"]]))[0] as string | null) ?? null), held: Obj = isObj(now0) ? now0 : {};
      ownSeats(src, held, pid);
      const sits = Object.values(held).includes(pid) || (isObj(src.seats) && Object.values(src.seats).includes(pid));
      if (!sits || (b.op === "set" && isObj(now0) && !Object.values(held).includes(pid))) return [403, { error: "not in this game" }];
      const keys = Object.keys(src).filter((k) => DOC_KEYS.includes(k));
      const next: Obj = {};
      let before: { match: Json; seats: Json } | null = null;
      if (b.op === "update") {
        if (!keys.length) return [400, { error: "empty patch" }];
        const out = await pipe(R, [["HEXISTS", K, "v"], ["HMGET", K, ...keys.map((k) => "d:" + k)], ["HMGET", K, "d:match", "d:seats"]]);
        if (!Number(out[0])) return [400, { error: "no such game" }];
        const cur = Array.isArray(out[1]) ? out[1] : [];
        const was = Array.isArray(out[2]) ? out[2] : [];
        before = { match: parse(was[0] == null ? null : String(was[0])), seats: parse(was[1] == null ? null : String(was[1])) };
        keys.forEach((k, i) => {
          const c = parse(cur[i] == null ? null : String(cur[i]));
          next[k] = isObj(c) && isObj(src[k]) ? merge(c, src[k] as Obj) : src[k];
        });
      } else for (const k of DOC_KEYS) next[k] = k in src ? src[k] : null;
      const fields: string[] = [];
      for (const k of Object.keys(next)) fields.push("d:" + k, JSON.stringify(next[k]));
      const real = !id.startsWith("selftest");
      if (real) await ensureSeed(R);
      const out = await pipe(R, [["HSET", K, ...fields], ["HINCRBY", K, "v", 1], ["EXPIRE", K, TTL], ["HGETALL", K], pubCmd(id, { t: "doc", pid: alias(pid) }), ...(real ? [["ZADD", IDX, now, id]] : [])]);
      const h = toObj(out[3]);
      const doc = docOf(h);
      if (real && before && doc && isObj(before.match) && isObj(doc.match)) {          // lifetime counters: a match's first shot, and a match ending
        const om = before.match, nm = doc.match, bump: (string | number)[][] = [];
        if (Number(nm.seq) >= 1 && Number(om.seq) < 1 && nm.id === om.id) bump.push(["HINCRBY", STAT, "started", 1]);
        if (nm.status === "over" && om.status !== "over") bump.push(["HINCRBY", STAT, "finished", 1]);
        if (bump.length) await pipe(R, bump).catch(() => {});
      }
      if (before && doc && jobs) jobs.push(...planNotes({ gid: id, writer: pid, oldMatch: isObj(before.match) ? before.match : null, oldSeats: isObj(before.seats) ? before.seats : null, doc, hash: h, now }));
      return [200, { v: Number(h.v || 0), doc: docFor(doc, pid) }];
    }
    case "log": {                                  // anonymous usage events (see log.ts); pid here is a throwaway visit id, not the player's
      const line = cleanBatch(b.ev, pid, now);
      if (!line) return [400, { error: "bad log" }];
      await pipe(R, [["RPUSH", LOG_KEY, line], ["LTRIM", LOG_KEY, -LOG_KEEP, -1], ["EXPIRE", LOG_KEY, LOG_TTL]]);
      return [200, { ok: true }];
    }
    case "push_key": {
      return [200, { key: (await getVapid((c) => pipe(R, c))).pub }];
    }
    case "push_sub": {
      const sub = cleanSub(b.sub);
      if (!sub) return [400, { error: "bad subscription" }];
      await pipe(R, [["SET", SUB_KEY(pid), JSON.stringify(sub), "EX", SUB_TTL]]);
      return [200, { ok: true }];
    }
    case "push_off": {
      await pipe(R, [["DEL", SUB_KEY(pid)]]);
      return [200, { ok: true }];
    }
    case "push_has": {
      return [200, { on: Number((await pipe(R, [["EXISTS", SUB_KEY(pid)]]))[0]) === 1 }];
    }
    case "push_test": {
      const lim = await pipe(R, [["SET", "plfc:pt:" + pid, "1", "NX", "EX", 8]]);
      if (lim[0] !== "OK") return [429, { error: "too fast" }];
      const has = Number((await pipe(R, [["EXISTS", SUB_KEY(pid)]]))[0]) === 1;
      if (!has) return [200, { sent: false, why: "no-sub" }];
      await sendJobs((c) => pipe(R, c), [{ pid, gid: id, payload: { t: "Parking Lot FC", b: "Alerts are on. You'll hear about it here when it's your move.", u: "/parking-lot-fc", g: "test" } }]);
      return [200, { sent: true, still: Number((await pipe(R, [["EXISTS", SUB_KEY(pid)]]))[0]) === 1 }];
    }
    case "xfer_new": {
      // iPhone Home Screen apps keep their own storage: a short code carries "who I am and which games I have" across (30 minutes, single use).
      const bundle = b.bundle;
      if (!isObj(bundle) || JSON.stringify(bundle).length > BUNDLE_MAX) return [400, { error: "bad bundle" }];
      const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      let code = ""; for (let i = 0; i < 8; i++) code += A[randomInt(A.length)];
      await pipe(R, [["SET", "plfc:x:" + code, JSON.stringify({ pid, bundle }), "EX", 1800]]);
      return [200, { code }];
    }
    case "xfer_use": {
      const code = String(b.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (!/^[A-Z2-9]{8}$/.test(code)) return [400, { error: "bad code" }];
      const out = await pipe(R, [["GET", "plfc:x:" + code], ["DEL", "plfc:x:" + code]]);
      const v = parse(out[0] == null ? null : String(out[0]));
      if (!isObj(v) || typeof v.pid !== "string" || !PID_RE.test(v.pid) && !/^[a-z0-9]{12,32}$/.test(v.pid)) return [404, { error: "no such code" }];
      if (v.pid !== pid) await mergeInto(R, pid, v.pid, b.games);                      // whoever this browser was until now becomes the same player
      return [200, { pid: v.pid, bundle: isObj(v.bundle) ? v.bundle : {} }];
    }
    case "keep": {
      // A backup of this player's phone (name, games list, arcade progress), so a browser that lost its storage can pick up where it was. POST also sets the cookie.
      if (!isObj(b.bundle) || JSON.stringify(b.bundle).length > BUNDLE_MAX) return [400, { error: "bad bundle" }];
      await pipe(R, [["SET", "plfc:bk:" + pid, JSON.stringify(b.bundle), "EX", FR_TTL]]);
      return [200, { ok: true }];
    }
    case "emit": {
      if (typeof b.topic !== "string" || !TOPICS.includes(b.topic)) return [400, { error: "bad topic" }];
      const data = b.data === undefined ? null : b.data;
      if (JSON.stringify(data).length > 2048) return [400, { error: "event too big" }];
      const n = Number((await pipe(R, [["HINCRBY", K, "en", 1]]))[0]);
      await pipe(R, [
        ["HSET", K, "e:" + n, JSON.stringify({ n, t: now, topic: b.topic, data, from: pid })],
        ["HDEL", K, "e:" + (n - 24), "e:" + (n - 25), "e:" + (n - 26)],
        ["EXPIRE", K, TTL],
        pubCmd(id, { t: "ev", n, at: now, topic: b.topic, data, from: alias(pid) }),
      ]);
      return [200, { n }];
    }
    case "mail_put": {
      const code = b.code, mn = Number(b.mn), seq = Number(b.seq), by = b.by;
      if (typeof code !== "string" || !/^[zj][A-Za-z0-9_-]{8,8000}$/.test(code) || !Number.isInteger(mn) || !Number.isInteger(seq) || (by !== "blue" && by !== "red")) return [400, { error: "bad move" }];
      const MK = "plfc:m:" + id;
      const cur = toObj((await pipe(R, [["HGETALL", MK]]))[0]);
      const cmn = Number(cur.mn || 0), cseq = Number(cur.seq ?? -1);
      if (cmn > mn || (cmn === mn && cseq >= seq)) return [200, { stored: false }];   // never replace a newer move
      await pipe(R, [["HSET", MK, "code", code, "mn", mn, "seq", seq, "by", by, "at", now], ["EXPIRE", MK, TTL], pubCmd(id, { t: "move", by, mn, seq })]);
      return [200, { stored: true }];
    }
    case "mail_check": {
      const ids = Array.isArray(b.ids) ? b.ids.filter((x): x is string => typeof x === "string" && ID_RE.test(x)).slice(0, 12) : [];
      const games: Obj = {};
      if (ids.length) {
        const out = await pipe(R, ids.map((g) => ["HMGET", "plfc:m:" + g, "mn", "seq", "by", "at"]));
        ids.forEach((g, i) => { const r = out[i]; if (Array.isArray(r) && r[0] != null) games[g] = { mn: Number(r[0]), seq: Number(r[1]), by: String(r[2]), at: Number(r[3]) }; });
      }
      return [200, { games }];
    }
    case "mail_get": {
      const r = (await pipe(R, [["HMGET", "plfc:m:" + id, "code", "mn", "seq", "by"]]))[0];
      if (!Array.isArray(r) || r[0] == null) return [404, { error: "no move" }];
      return [200, { code: String(r[0]), mn: Number(r[1]), seq: Number(r[2]), by: String(r[3]) }];
    }
    case "tx_live": {
      const side = b.side;
      if (side !== "blue" && side !== "red") return [400, { error: "bad side" }];
      const aim = Array.isArray(b.aim) && b.aim.length === 4 && b.aim.every((n) => typeof n === "number" && Number.isFinite(n)) ? b.aim : null;
      const ph = typeof b.ph === "string" ? b.ph.slice(0, 8) : "";
      const PK = "plfc:tp:" + id, opp = side === "blue" ? "red" : "blue";
      const out = await pipe(R, [
        ["HSET", PK, side, JSON.stringify({ at: now, aim, ph })],
        ["EXPIRE", PK, 6 * 3600],
        ["HGET", PK, opp],
        ["HMGET", "plfc:m:" + id, "mn", "seq", "by"],
        pubCmd(id, { t: "pres", side, ph, aim }),
      ]);
      const o = parse(out[2] == null ? null : String(out[2])), m = out[3];
      return [200, {
        now,
        them: isObj(o) && typeof o.at === "number" ? { at: o.at, aim: Array.isArray(o.aim) ? o.aim : null, ph: typeof o.ph === "string" ? o.ph : "" } : null,
        mail: Array.isArray(m) && m[0] != null ? { mn: Number(m[0]), seq: Number(m[1]), by: String(m[2]) } : null,
      }];
    }
    case "tx_pub": {
      // Publish-only (nothing stored): the other player's aim, a shot as it's taken, its nitro tap, or "I left".
      const side = b.side;
      if (side !== "blue" && side !== "red") return [400, { error: "bad side" }];
      const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
      const int = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
      let msg: Obj;
      if (b.kind === "aim") {
        const a = b.aim;
        msg = { t: "aim", side, aim: Array.isArray(a) && a.length === 4 && a.every(num) ? a : null };
      } else if (b.kind === "shot") {
        if (!int(b.mn, 0, 1e6) || !int(b.seq, 0, 1e6) || !int(b.car, 0, 5) || !num(b.vx) || !num(b.vy) || Math.abs(b.vx) > 20 || Math.abs(b.vy) > 20) return [400, { error: "bad shot" }];
        msg = { t: "shot", side, mn: b.mn, seq: b.seq, car: b.car, vx: b.vx, vy: b.vy, jump: b.jump === 1 ? 1 : 0 };
      } else if (b.kind === "nitro") {
        if (!int(b.mn, 0, 1e6) || !int(b.seq, 0, 1e6) || !int(b.tick, 0, 3000)) return [400, { error: "bad nitro" }];
        msg = { t: "nitro", side, mn: b.mn, seq: b.seq, tick: b.tick };
      } else if (b.kind === "bye") {
        await pipe(R, [["HDEL", "plfc:tp:" + id, side], pubCmd(id, { t: "pres", side, here: false })]);
        return [200, { ok: true }];
      } else return [400, { error: "bad kind" }];
      await pipe(R, [pubCmd(id, msg)]);
      return [200, { ok: true }];
    }
    case "fr_sync":
    case "fr_add":
    case "fr_del":
    case "fr_inv":
      return friends(R, b, pid, now, jobs);
    case "acquire": {
      const ttl = Math.min(10000, Math.max(1000, Number(b.ttl) || 3000));
      const out = await pipe(R, [["SET", "plfc:l:" + id, pid, "NX", "PX", ttl]]);
      return [200, { acquired: out[0] === "OK" }];
    }
  }
  return [400, { error: "bad op" }];
}

// ---- SAME PERSON, ANOTHER BROWSER ----
// No accounts, so a player is a random id saved in the browser. Safari may wipe that storage after a week away, and a Home Screen app starts
// with empty storage. A cookie set by the server survives the first and is copied into the app (iOS 17.2+), so it quietly brings the player back.
const BUNDLE_MAX = 20000, ME_COOKIE = "plfc_me";
const meCookie = (pid: string) => ME_COOKIE + "=" + pid + "; Path=/api/parking-lot-fc; Max-Age=" + 400 * 24 * 3600 + "; HttpOnly; SameSite=Lax" + (process.env.VERCEL ? "; Secure" : "");
function meOf(request: Request): string | null {
  const m = /(?:^|;\s*)plfc_me=([a-z0-9]{12,32})(?:;|$)/.exec(request.headers.get("cookie") || "");
  return m ? m[1] : null;
}
/* The seats and friends of one id go to another. The caller proved both: it holds the old id, and a one-time code for the new one. */
async function mergeInto(R: Store, from: string, to: string, games: Json | undefined): Promise<void> {
  const ids = (Array.isArray(games) ? games : []).filter((x): x is string => typeof x === "string" && ID_RE.test(x)).slice(0, 40);
  if (ids.length) {
    const docs = await pipe(R, ids.map((g) => ["HMGET", "plfc:g:" + g, "d:seats", "d:bots"])), cmds: (string | number)[][] = [];
    ids.forEach((g, i) => {
      const h = docs[i] as (string | null)[], seats = parse(h?.[0]), bots = parse(h?.[1]);
      if (!isObj(seats) || Object.values(seats).includes(to)) return;
      const mine = Object.keys(seats).filter((k) => seats[k] === from);
      if (!mine.length) return;
      for (const k of mine) seats[k] = to;
      cmds.push(["HSET", "plfc:g:" + g, "d:seats", JSON.stringify(seats)]);
      if (isObj(bots) && bots.drv === from) cmds.push(["HSET", "plfc:g:" + g, "d:bots", JSON.stringify({ ...bots, drv: to })]);
      cmds.push(["HINCRBY", "plfc:g:" + g, "v", 1], pubCmd(g, { t: "doc", pid: alias(from) }));
    });
    if (cmds.length) await pipe(R, cmds);
  }
  const fr = (await pipe(R, [["SMEMBERS", "plfc:fr:" + from]]))[0], list = (Array.isArray(fr) ? fr : []).map(String).filter((x) => PID_RE.test(x) && x !== to).slice(0, 100);
  if (list.length) await pipe(R, [["SADD", "plfc:fr:" + to, ...list], ["EXPIRE", "plfc:fr:" + to, FR_TTL], ...list.flatMap((x) => [["SREM", "plfc:fr:" + x, from], ["SADD", "plfc:fr:" + x, to]]), ["DEL", "plfc:fr:" + from]]);
}

// ---- FRIENDS ----
// No accounts: a browser's pid is its identity, so it is never shown to anyone else. Each pid gets a short public friend code.
//   plfc:u:<pid>    profile JSON the phone sends (name, colour, what it's doing, stats, achievements, arcade progress) + at (last seen)
//   plfc:uc:<pid>   its friend code        plfc:fc:<code>  the pid behind a code
//   plfc:fr:<pid>   set of friends' pids (adding someone adds you to theirs too)
//   plfc:inv:<pid>  recent game invites to this player (newest first, last 10)
const FR_TTL = 180 * 24 * 3600, INV_TTL = 2 * 24 * 3600;
const CODE_ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_RE = /^[A-Z2-9]{6}$/;
const newCode = () => Array.from({ length: 6 }, () => CODE_ABC[randomInt(CODE_ABC.length)]).join("");
async function codeOf(R: Store, pid: string): Promise<string> {
  const have = (await pipe(R, [["GET", "plfc:uc:" + pid]]))[0];
  if (typeof have === "string" && CODE_RE.test(have)) { await pipe(R, [["EXPIRE", "plfc:uc:" + pid, FR_TTL], ["EXPIRE", "plfc:fc:" + have, FR_TTL]]); return have; }
  for (let i = 0; i < 8; i++) {
    const c = newCode(), ok = (await pipe(R, [["SET", "plfc:fc:" + c, pid, "NX", "EX", FR_TTL]]))[0];
    if (ok === "OK") { await pipe(R, [["SET", "plfc:uc:" + pid, c, "EX", FR_TTL]]); return c; }
  }
  throw new Error("no code");
}
async function pidOf(R: Store, code: unknown): Promise<string | null> {
  const c = String(code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!CODE_RE.test(c)) return null;
  const v = (await pipe(R, [["GET", "plfc:fc:" + c]]))[0];
  return typeof v === "string" && PID_RE.test(v) ? v : null;
}
async function profiles(R: Store, pids: string[]): Promise<Obj[]> {
  if (!pids.length) return [];
  const cmds: (string | number)[][] = [];
  for (const p of pids) cmds.push(["GET", "plfc:u:" + p], ["GET", "plfc:uc:" + p]);
  const out = await pipe(R, cmds), list: Obj[] = [];
  for (let i = 0; i < pids.length; i++) {
    const pr = parse(out[2 * i] as string), code = out[2 * i + 1];
    if (typeof code !== "string") continue;
    list.push({ ...(isObj(pr) ? pr : { n: "PLAYER" }), code });
  }
  return list;
}
async function friends(R: Store, b: Obj, pid: string, now: number, jobs?: PushJob[]): Promise<Result> {
  const me = "plfc:u:" + pid;
  if (b.op === "fr_sync") {                       // heartbeat: save my profile, get my code, my friends and my invites
    const code = await codeOf(R, pid);
    const cmds: (string | number)[][] = [];
    if (isObj(b.prof)) {
      const pj = JSON.stringify({ ...b.prof, at: now });
      if (pj.length > 6000) return [400, { error: "profile too big" }];
      cmds.push(["SET", me, pj, "EX", FR_TTL]);
    }
    cmds.push(["SMEMBERS", "plfc:fr:" + pid], ["LRANGE", "plfc:inv:" + pid, 0, 9]);
    const out = await pipe(R, cmds), fr = out[out.length - 2], inv = out[out.length - 1];
    const pids = (Array.isArray(fr) ? fr : []).map(String).filter((x) => PID_RE.test(x)).slice(0, 100);
    const invites = (Array.isArray(inv) ? inv : []).map((x) => parse(String(x))).filter((x): x is Obj => isObj(x) && typeof x.at === "number" && now - x.at < INV_TTL * 1000);
    return [200, { code, now, friends: await profiles(R, pids), invites }];
  }
  const other = await pidOf(R, b.code);
  if (!other) return [404, { error: "no such code" }];
  if (other === pid) return [400, { error: "that's you" }];
  const nm = String(isObj(b.prof) && typeof b.prof.n === "string" ? b.prof.n : "A friend").toUpperCase().replace(/[^A-Z0-9 !?.'\-]/g, "").slice(0, 8) || "A FRIEND";
  if (b.op === "fr_add") {
    const myCode = await codeOf(R, pid);
    const added = (await pipe(R, [["SADD", "plfc:fr:" + pid, other], ["SADD", "plfc:fr:" + other, pid], ["EXPIRE", "plfc:fr:" + pid, FR_TTL], ["EXPIRE", "plfc:fr:" + other, FR_TTL]]))[1];
    if (Number(added) === 1 && jobs) jobs.push({ pid: other, gid: "friends", payload: { t: "Parking Lot FC", b: nm + " added you as a friend (" + myCode + ").", u: "/parking-lot-fc?fr=1", g: "friends" } });
    return [200, { ok: true, friend: (await profiles(R, [other]))[0] || null }];
  }
  if (b.op === "fr_del") {
    await pipe(R, [["SREM", "plfc:fr:" + pid, other], ["SREM", "plfc:fr:" + other, pid]]);
    return [200, { ok: true }];
  }
  // fr_inv: tell a friend about a game I just made
  if (!ID_RE.test(String(b.gid ?? ""))) return [400, { error: "bad game" }];
  const isFriend = (await pipe(R, [["SISMEMBER", "plfc:fr:" + pid, other]]))[0];
  if (Number(isFriend) !== 1) return [403, { error: "not a friend" }];
  const myCode = await codeOf(R, pid), q = b.q ? 1 : 0, gid = String(b.gid);
  const inv = JSON.stringify({ from: myCode, n: nm, gid, q, at: now });
  await pipe(R, [["LPUSH", "plfc:inv:" + other, inv], ["LTRIM", "plfc:inv:" + other, 0, 9], ["EXPIRE", "plfc:inv:" + other, INV_TTL]]);
  if (jobs) jobs.push({ pid: other, gid, payload: { t: "Parking Lot FC", b: nm + " wants to play you! Tap to join.", u: "/parking-lot-fc?g=" + gid + (q ? "&p=4" : ""), g: gid } });
  return [200, { ok: true }];
}

async function selftest(R: Store): Promise<Obj> {
  const id = "selftest" + Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, "0");
  const pid = "selftestpid01", steps: string[] = [];
  const step = async (name: string, b: Obj) => { const [code, r] = await run(R, { id, pid, ...b }); steps.push(name + ":" + code); return r; };
  await step("set", { op: "set", doc: { v: 1, seats: { blue: pid, red: null }, match: { seq: 0 } } });
  const u = await step("update", { op: "update", pid: "otherpid1", patch: { seats: { red: "otherpid1" } } });
  await step("stranger", { op: "update", pid: "strangerpid1", patch: { match: { seq: 9 } } });                       // must be refused (403)
  await step("emit", { op: "emit", topic: "honk", data: { t: 1 } });
  const p = await step("poll", { op: "poll", v: -1, pres: { side: "blue" } });
  await pipe(R, [["DEL", "plfc:g:" + id]]);
  const seats = isObj(u.doc) && isObj(u.doc.seats) ? u.doc.seats : {};
  const ok = seats.blue === alias(pid) && seats.red === "otherpid1" && steps.includes("stranger:403") && Array.isArray(p.ev) && p.ev.length === 1 && Array.isArray(p.peers) && p.peers.length === 1;
  return { ok, steps };
}

// Publish through the normal path, receive through a TCP subscriber (exactly what the live stream does).
async function pubsubTest(R: Store): Promise<Obj> {
  const url = tcpUrl();
  if (!url) return { ok: false, error: "no redis:// connection address found, so the live stream can't run" };
  const ch = "plfc:ch:selftest" + Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, "0");
  const sub = createClient({ url, RESP: 2, socket: { connectTimeout: 5000, reconnectStrategy: false } });
  sub.on("error", () => {});
  try {
    await sub.connect();
    let t0 = 0, resolve!: (ms: number) => void;
    const got = new Promise<number>((r) => { resolve = r; });
    await sub.subscribe(ch, () => resolve(Date.now() - t0));
    t0 = Date.now();
    await pipe(R, [["PUBLISH", ch, "ping"]]);
    const ms = await Promise.race([got, new Promise<number>((r) => setTimeout(() => r(-1), 3000))]);
    return ms >= 0 ? { ok: true, via: R.kind, latencyMs: ms } : { ok: false, error: "published, but nothing arrived in 3s" };
  } catch (e) {
    return { ok: false, error: String((e as Error).message || e).slice(0, 200) };
  } finally {
    try { sub.destroy(); } catch { /* ignore */ }
  }
}

// Open the live stream the way a phone does (through the public address, so any buffering in between shows up),
// publish a message once it is open, and check the message arrives while the connection is still open.
async function streamHttpTest(request: Request, R: Store): Promise<Obj> {
  const gid = "selftest" + Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, "0");
  const url = new URL(request.url);
  url.pathname = url.pathname.replace(/\/+$/, "") + "/stream";
  url.search = "?g=" + gid;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
    if (!res.ok || !res.body) return { ok: false, status: res.status, error: "the stream didn't open (" + res.status + ")" };
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let text = "", published = false, t0 = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return { ok: false, error: "the stream closed before the test message arrived (buffered or cut off)" };
      text += dec.decode(value, { stream: true });
      if (!published && text.includes('"hi"')) { published = true; t0 = Date.now(); await pipe(R, [["PUBLISH", CH(gid), JSON.stringify({ t: "selftest" })]]); }
      if (published && text.includes('"selftest"')) { ctrl.abort(); return { ok: true, latencyMs: Date.now() - t0, contentType: res.headers.get("content-type") }; }
    }
  } catch (e) {
    return { ok: false, error: ctrl.signal.aborted ? "nothing arrived within 8s: the stream is probably being buffered" : String((e as Error).message || e).slice(0, 200) };
  } finally {
    clearTimeout(timer);
  }
}

// GET: health check (?selftest=1 runs a write/read round trip against the store).
export async function GET(request: Request) {
  const R = store(), B = blobCfg();
  const mail = R ? "redis" : B ? "blob" : null;
  const q = new URL(request.url).searchParams;
  if (q.get("selftest") && (R || B)) {
    const out: Obj = { ok: true, mail };
    if (R) { try { const t = await selftest(R); out.redis = t; out.ok = out.ok && t.ok === true; } catch (e) { out.ok = false; out.redis = { ok: false, error: String((e as Error).message || e) }; } }
    // Live streaming is an extra: if it can't run the game falls back to polling, so it doesn't fail the self-test, it's reported as `live`.
    if (R) { try { const v = await getVapid((c) => pipe(R, c)); out.push = { ok: v.pub.length > 60 }; } catch (e) { out.push = { ok: false, error: String((e as Error).message || e).slice(0, 200) }; } }   // turn alerts: reported, not required
    if (R) { out.stream = await pubsubTest(R); }
    if (R && (out.stream as Obj).ok === true) { out.streamHttp = await streamHttpTest(request, R); }
    out.live = !!R && (out.stream as Obj | undefined)?.ok === true && (out.streamHttp as Obj | undefined)?.ok === true;
    if (B) {
      const gid = "selftest" + Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, "0");
      try {
        await blobWrite(B, gid, { code: "jselftest01", mn: 1, seq: 1, by: "blue", at: Date.now() });
        const v = await blobRead(B, gid);
        await blobDelete(B, gid);
        const ok = !!v && v.code === "jselftest01";
        out.blob = { ok, steps: ["write", "read:" + (v ? "found" : "missing"), "delete"] }; out.ok = out.ok && ok;
      } catch (e) { out.ok = false; out.blob = { ok: false, error: String((e as Error).message || e).slice(0, 300) }; }
    }
    return reply(out.ok ? 200 : 502, out);
  }
  if ((q.get("counts") || q.get("games")) && R) {
    try {
      const body = await lobby(R);
      return replyCached(q.get("games") ? body : { ok: true, started: body.started, finished: body.finished });
    } catch (e) { return reply(502, { ok: false, error: String((e as Error).message || e).slice(0, 200) }); }
  }
  if ((q.get("usage") || q.get("log")) && R) {
    const full = !!q.get("log"), key = process.env.PLFC_LOG_KEY || "";
    if (full && (key.length < 16 || request.headers.get("x-log-key") !== key)) return reply(403, { ok: false, error: "needs the log key" });
    const days = Math.min(30, Math.max(1, Math.floor(Number(q.get("days"))) || 7));
    try {
      const list = readBatches((await pipe(R, [["LRANGE", LOG_KEY, 0, -1]]))[0], Date.now() - days * 24 * 3600 * 1000);
      return full ? reply(200, { ok: true, days, visits: visits(list) }) : replyCached(summarize(list, days));
    } catch { return reply(502, { ok: false, error: "store unavailable" }); }
  }
  if (q.get("diag")) {
    // Names only, never values: which settings look like a Redis/Upstash connection?
    const env = process.env;
    const names = Object.keys(env).filter((k) => /REDIS|UPSTASH|KV_|_REST_API_/i.test(k) || /^rediss?:\/\/|\.upstash\.io/i.test(env[k] || "")).sort();
    return reply(200, { ok: true, store: !!R, mail, redisLike: names });
  }
  return reply(200, { ok: true, store: !!R, mail, stream: !!R && !!tcpUrl() });
}

export async function POST(request: Request) {
  const R = store(), B = blobCfg();
  if (!R && !B) return reply(503, { error: "no-store" });
  let b: unknown;
  try {
    const text = await request.text();
    if (text.length > 64 * 1024) return reply(400, { error: "too big" });
    b = JSON.parse(text);
  } catch { return reply(400, { error: "bad json" }); }
  if (!isObj(b) || !ID_RE.test(String(b.id ?? "")) || !PID_RE.test(String(b.pid ?? ""))) return reply(400, { error: "bad id" });
  try {
    if (b.op === "who") {                                                    // an empty browser asks: do you know me?
      const me = meOf(request);
      if (!R || !me) return reply(200, { pid: null });
      const bk = parse((await pipe(R, [["GET", "plfc:bk:" + me]]))[0] as string | null);
      return reply(200, { pid: me, bundle: isObj(bk) ? bk : {} });
    }
    const isMail = typeof b.op === "string" && b.op.startsWith("mail_");
    if (!R && b.op === "tx_live") return reply(200, { live: false });        // live view needs Redis; say so quietly
    if (!R && !isMail) return reply(503, { error: "no-store" });             // live rivalries need Redis
    const jobs: PushJob[] = [];
    const [code, body] = R ? await run(R, b, jobs) : await mailBlob(B!, b);
    if (R && jobs.length) after(() => sendJobs((c) => pipe(R, c), jobs).catch(() => {}));     // alerts go out after the shot has been answered
    const res = reply(code, body);
    if (code === 200 && b.op === "keep") res.headers.append("Set-Cookie", meCookie(String(b.pid)));
    if (code === 200 && b.op === "xfer_use") res.headers.append("Set-Cookie", meCookie(String(body.pid)));
    return res;
  }
  catch { return reply(502, { error: "store unavailable" }); }
}

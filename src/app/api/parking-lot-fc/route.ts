// Parking Lot FC (public/parking-lot-fc/) game state: online rivalries between two phones.
// One Redis hash per rivalry, stored through Upstash's REST API (no client library):
//   d:<key>  document fields (seats, names, paint, record, match, taunt, v) as JSON
//   v        document version, bumped on every write
//   e:<n>    recent live events (shot / nitro / honk), about the last 24 kept
//   p:<pid>  each player's presence and heartbeat time
// Needs an Upstash for Redis database connected to the Vercel project (KV_REST_API_URL / KV_REST_API_TOKEN).
// Without one, POST answers 503 and the game shows that online play isn't switched on.

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Obj = { [k: string]: Json };
type Store = { url: string; token: string };
type Result = [number, Obj];

const DOC_KEYS = ["v", "seats", "names", "paint", "record", "match", "taunt"];
const TOPICS = ["shot", "nitro", "honk"];
const TTL = 60 * 24 * 3600;
const ID_RE = /^[a-z0-9]{6,24}$/;
const PID_RE = /^[a-z0-9]{8,32}$/;

function store(): Store | null {
  const env = process.env;
  for (const [u, t] of [["KV_REST_API_URL", "KV_REST_API_TOKEN"], ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"]]) {
    if (env[u] && env[t]) return { url: env[u]!, token: env[t]! };
  }
  for (const k of Object.keys(env)) {
    if (/(KV_REST_API|REDIS_REST)_URL$/.test(k)) {
      const t = k.replace(/URL$/, "TOKEN");
      if (env[k] && env[t]) return { url: env[k]!, token: env[t]! };
    }
  }
  return null;
}

async function pipe(R: Store, cmds: (string | number)[][]): Promise<Json[]> {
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

async function run(R: Store, b: Obj): Promise<Result> {
  const id = String(b.id), pid = String(b.pid), K = "plfc:g:" + id, now = Date.now();
  switch (b.op) {
    case "poll": {
      const cmds: (string | number)[][] = [];
      if (b.pres !== undefined) {
        const pj = JSON.stringify({ p: isObj(b.pres) ? b.pres : {}, at: now });
        if (pj.length > 2048) return [400, { error: "presence too big" }];
        cmds.push(["HSET", K, "p:" + pid, pj]);
      }
      cmds.push(["HGETALL", K]);
      const out = await pipe(R, cmds);
      const h = toObj(out[out.length - 1]);
      const v = Number(h.v || 0);
      const ev: Obj[] = [], peers: Obj[] = [];
      const resp: Obj = { v, now, ev, peers };
      if (v !== b.v) resp.doc = docOf(h);
      for (const k of Object.keys(h)) {
        if (k.startsWith("e:")) { const e = parse(h[k]); if (isObj(e)) ev.push(e); }
        else if (k.startsWith("p:")) {
          const p = parse(h[k]);
          if (isObj(p) && typeof p.at === "number" && now - p.at < 60000) peers.push({ pid: k.slice(2), pres: p.p, at: p.at });
        }
      }
      ev.sort((x, y) => Number(x.n) - Number(y.n));
      return [200, resp];
    }
    case "get": {
      const h = toObj((await pipe(R, [["HGETALL", K]]))[0]);
      return [200, { v: Number(h.v || 0), doc: docOf(h) }];
    }
    case "set":
    case "update": {
      const src = b.op === "set" ? b.doc : b.patch;
      if (!isObj(src) || JSON.stringify(src).length > 24000) return [400, { error: "bad document" }];
      const keys = Object.keys(src).filter((k) => DOC_KEYS.includes(k));
      const next: Obj = {};
      if (b.op === "update") {
        if (!keys.length) return [400, { error: "empty patch" }];
        const out = await pipe(R, [["HEXISTS", K, "v"], ["HMGET", K, ...keys.map((k) => "d:" + k)]]);
        if (!Number(out[0])) return [400, { error: "no such game" }];
        const cur = Array.isArray(out[1]) ? out[1] : [];
        keys.forEach((k, i) => {
          const c = parse(cur[i] == null ? null : String(cur[i]));
          next[k] = isObj(c) && isObj(src[k]) ? merge(c, src[k] as Obj) : src[k];
        });
      } else for (const k of DOC_KEYS) next[k] = k in src ? src[k] : null;
      const fields: string[] = [];
      for (const k of Object.keys(next)) fields.push("d:" + k, JSON.stringify(next[k]));
      const out = await pipe(R, [["HSET", K, ...fields], ["HINCRBY", K, "v", 1], ["EXPIRE", K, TTL], ["HGETALL", K]]);
      const h = toObj(out[3]);
      return [200, { v: Number(h.v || 0), doc: docOf(h) }];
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
      ]);
      return [200, { n }];
    }
    case "acquire": {
      const ttl = Math.min(10000, Math.max(1000, Number(b.ttl) || 3000));
      const out = await pipe(R, [["SET", "plfc:l:" + id, pid, "NX", "PX", ttl]]);
      return [200, { acquired: out[0] === "OK" }];
    }
  }
  return [400, { error: "bad op" }];
}

async function selftest(R: Store): Promise<Obj> {
  const id = "selftest" + Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, "0");
  const pid = "selftestpid01", steps: string[] = [];
  const step = async (name: string, b: Obj) => { const [code, r] = await run(R, { id, pid, ...b }); steps.push(name + ":" + code); return r; };
  await step("set", { op: "set", doc: { v: 1, seats: { blue: pid, red: null }, match: { seq: 0 } } });
  const u = await step("update", { op: "update", patch: { seats: { red: "otherpid1" } } });
  await step("emit", { op: "emit", topic: "honk", data: { t: 1 } });
  const p = await step("poll", { op: "poll", v: -1, pres: { side: "blue" } });
  await pipe(R, [["DEL", "plfc:g:" + id]]);
  const seats = isObj(u.doc) && isObj(u.doc.seats) ? u.doc.seats : {};
  const ok = seats.blue === pid && seats.red === "otherpid1" && Array.isArray(p.ev) && p.ev.length === 1 && Array.isArray(p.peers) && p.peers.length === 1;
  return { ok, steps };
}

// GET: health check (?selftest=1 runs a write/read round trip against the store).
export async function GET(request: Request) {
  const R = store();
  const q = new URL(request.url).searchParams;
  if (q.get("selftest") && R) {
    try { return reply(200, await selftest(R)); } catch (e) { return reply(502, { ok: false, error: String((e as Error).message || e) }); }
  }
  return reply(200, { ok: true, store: !!R });
}

export async function POST(request: Request) {
  const R = store();
  if (!R) return reply(503, { error: "no-store" });
  let b: unknown;
  try {
    const text = await request.text();
    if (text.length > 64 * 1024) return reply(400, { error: "too big" });
    b = JSON.parse(text);
  } catch { return reply(400, { error: "bad json" }); }
  if (!isObj(b) || !ID_RE.test(String(b.id ?? "")) || !PID_RE.test(String(b.pid ?? ""))) return reply(400, { error: "bad id" });
  try { const [code, body] = await run(R, b); return reply(code, body); }
  catch { return reply(502, { error: "store unavailable" }); }
}

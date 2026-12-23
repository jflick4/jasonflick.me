// The "Also say hi" form (/hi) and Jason's private inbox for it (/hi/inbox).
//   hi:v1 (hi:v1:preview outside production)  one Redis hash, <id> -> JSON entry
// Files go straight from the browser to private Vercel Blob storage (hi/<id>/<n>.<ext>), are only ever opened through
// one-hour signed links handed to the inbox, and are deleted after a year.
// The entry is saved before any file is sent, so a failed upload never loses the message.
// The entry id is random and known only to the browser that sent it: it authorises that browser's uploads and its "take it back".
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { del, issueSignedToken, presignUrl } from "@vercel/blob";
import { handleUploadPresigned, type HandleUploadPresignedBody } from "@vercel/blob/client";
import { store, cmd } from "./store";

type Obj = Record<string, unknown>;
type HiFile = { path: string; type: string; size: number; name: string; ok: boolean };
type Entry = { id: string; at: number; name: string; reach: string; offer: string; met: string; flag: string; rain: string; news: string; talk: string; files: HiFile[] };
type R = NonNullable<ReturnType<typeof store>>;

// The inbox key is a long random token; only its SHA-256 is in this public repository.
const INBOX_HASH = "51cabe4b36385657724c2004598eaadbcb7d5c4e93bd835ad2b60bcd23929e74";
const KEY = process.env.VERCEL_ENV === "production" ? "hi:v1" : "hi:v1:preview";
const MAX_ENTRIES = 500, MAX_FILES = 10, MB = 1024 * 1024;
const UPLOAD_WINDOW = 60 * 60 * 1000;
const TYPES: Record<string, [ext: string, max: number]> = {
  "image/jpeg": ["jpg", 10 * MB], "image/gif": ["gif", 10 * MB],
  "video/mp4": ["mp4", 100 * MB], "video/quicktime": ["mov", 100 * MB], "video/webm": ["webm", 100 * MB],
  "audio/mpeg": ["mp3", 30 * MB], "audio/mp4": ["m4a", 30 * MB], "audio/x-m4a": ["m4a", 30 * MB], "audio/aac": ["aac", 30 * MB],
  "audio/wav": ["wav", 30 * MB], "audio/x-wav": ["wav", 30 * MB], "audio/ogg": ["ogg", 30 * MB], "audio/webm": ["weba", 30 * MB],
};

const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "");
const idOk = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{32}$/.test(v);
const reply = (status: number, body: unknown) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });

function blobAuth(): { token?: string; storeId?: string } {
  const env = process.env, keys = Object.keys(env);
  for (const k of ["BLOB_READ_WRITE_TOKEN", ...keys.filter((k) => /_READ_WRITE_TOKEN$/.test(k))]) {
    if (env[k]?.startsWith("vercel_blob_rw_")) return { token: env[k] };
  }
  for (const k of ["BLOB_STORE_ID", ...keys.filter((k) => /BLOB_STORE_ID$/.test(k))]) if (env[k]) return { storeId: env[k] };
  return {};
}

function isOwner(request: Request): boolean {
  const key = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
  return timingSafeEqual(createHash("sha256").update(key).digest(), Buffer.from(INBOX_HASH, "hex"));
}

/** Counts one use of `name`; false once it has passed `max` within `seconds`. */
async function under(r: R, name: string, max: number, seconds: number): Promise<boolean> {
  const k = `${KEY}:rate:${name}`;
  const n = Number(await cmd(r, ["INCR", k]));
  if (n === 1) await cmd(r, ["EXPIRE", k, seconds]);
  return n <= max;
}

async function load(r: R, id: string): Promise<Entry | null> {
  const raw = await cmd(r, ["HGET", KEY, id]);
  return typeof raw === "string" ? (JSON.parse(raw) as Entry) : isObj(raw) ? (raw as unknown as Entry) : null;
}
const save = (r: R, e: Entry) => cmd(r, ["HSET", KEY, e.id, JSON.stringify(e)]);

async function remove(r: R, e: Entry) {
  if (e.files.length) await del(e.files.map((f) => f.path), blobAuth());
  await cmd(r, ["HDEL", KEY, e.id]);
}

async function start(r: R, b: Obj, request: Request) {
  const name = clean(b.name, 60), reach = clean(b.reach, 120);
  if (!name || reach.length < 4) return reply(400, { error: "I need a name and a way to reach you." });
  if (clean(b.website, 200)) return reply(200, { id: randomBytes(16).toString("hex"), paths: [] }); // a bot filled in the hidden field
  const files: HiFile[] = [];
  const id = randomBytes(16).toString("hex");
  for (const f of Array.isArray(b.files) ? b.files : []) {
    const kind = isObj(f) && typeof f.type === "string" ? TYPES[f.type] : undefined;
    const size = isObj(f) ? Number(f.size) : 0;
    if (!kind || !(size > 0) || size > kind[1] || files.length >= MAX_FILES) return reply(400, { error: "One of those files is too big, or a kind I can't take." });
    files.push({ path: `hi/${id}/${files.length}.${kind[0]}`, type: String((f as Obj).type), size, name: clean((f as Obj).name, 80), ok: false });
  }
  const ip = createHash("sha256").update((request.headers.get("x-forwarded-for") || "").split(",")[0]).digest("hex").slice(0, 16);
  if (!(await under(r, ip, 8, 3600)) || !(await under(r, "all", 100, 86400))) return reply(429, { error: "That's a lot of term sheets. Try again in an hour." });
  if (Number(await cmd(r, ["HLEN", KEY])) >= MAX_ENTRIES) return reply(503, { error: "My inbox is full. Email me instead: hello@jasonflick.me" });
  await save(r, {
    id, at: Date.now(), name, reach, offer: clean(b.offer, 60), met: clean(b.met, 300), flag: clean(b.flag, 300),
    rain: clean(b.rain, 60), news: clean(b.news, 300), talk: clean(b.talk, 300), files,
  });
  return reply(200, { id, paths: files.map((f) => f.path) });
}

/** Everything in the inbox, newest first, with one-hour links to the files that arrived. */
async function inbox(r: R) {
  const raw = await cmd(r, ["HGETALL", KEY]);
  const values = Array.isArray(raw) ? raw.filter((_, i) => i % 2) : isObj(raw) ? Object.values(raw) : [];
  const entries = values.map((v) => (typeof v === "string" ? JSON.parse(v) : v) as Entry).sort((a, b) => b.at - a.at);
  const auth = blobAuth(), validUntil = Date.now() + 3600_000;
  return Promise.all(entries.map(async (e) => ({
    ...e,
    files: await Promise.all(e.files.filter((f) => f.ok).map(async (f) => {
      const t = await issueSignedToken({ ...auth, pathname: f.path, operations: ["get"], validUntil });
      return { name: f.name, type: f.type, url: (await presignUrl(t, { access: "private", operation: "get", pathname: f.path, validUntil })).presignedUrl };
    })),
  })));
}

export async function POST(request: Request) {
  const r = store();
  if (!r) return reply(503, { error: "This isn't switched on yet. Email me instead: hello@jasonflick.me" });
  let b: unknown;
  try {
    const text = await request.text();
    if (text.length > 16384) return reply(413, { error: "That's too long." });
    b = JSON.parse(text);
  } catch { return reply(400, { error: "Bad request." }); }
  if (!isObj(b)) return reply(400, { error: "Bad request." });
  try {
    if (b.type === "blob.generate-presigned-url") {
      const out = await handleUploadPresigned({
        request, body: b as unknown as HandleUploadPresignedBody,
        webhookPublicKey: "unused", // only checks upload-finished callbacks, which this route never asks for or accepts
        getSignedToken: async (pathname, id) => {
          const e = idOk(id) ? await load(r, id) : null;
          const f = e?.files.find((x) => x.path === pathname && !x.ok);
          if (!e || !f || Date.now() - e.at > UPLOAD_WINDOW) throw new Error("not allowed");
          const limits = { allowedContentTypes: [f.type], maximumSizeInBytes: TYPES[f.type][1], validUntil: Date.now() + UPLOAD_WINDOW };
          const token = await issueSignedToken({ ...blobAuth(), pathname, operations: ["put"], ...limits });
          return { token, urlOptions: { ...limits, addRandomSuffix: false, allowOverwrite: true, ttlDays: 365 } };
        },
      });
      return reply(200, out);
    }
    if (b.op === "start") return await start(r, b, request);
    if (b.op === "inbox" || b.op === "delete") {
      if (!isOwner(request)) return reply(403, { error: "That key doesn't open this inbox." });
      if (b.op === "delete") {
        const e = idOk(b.id) ? await load(r, b.id) : null;
        if (e) await remove(r, e);
        return reply(200, { ok: true });
      }
      return reply(200, { entries: await inbox(r) });
    }
    if (b.op === "done" || b.op === "undo") {
      const e = idOk(b.id) ? await load(r, b.id) : null;
      if (!e) return reply(b.op === "undo" ? 200 : 404, { ok: b.op === "undo" });
      if (b.op === "undo") await remove(r, e);
      else {
        const sent = Array.isArray(b.sent) ? b.sent : [];
        e.files = e.files.map((f) => ({ ...f, ok: sent.includes(f.path) }));
        await save(r, e);
      }
      return reply(200, { ok: true });
    }
    return reply(400, { error: "Bad request." });
  } catch (err) {
    console.error("hi:", err instanceof Error ? err.message : err);
    return reply(502, { error: "Something broke on my end. Try once more, or email hello@jasonflick.me" });
  }
}

// Turn alerts for Parking Lot FC: who to tell when a game changes, and sending it through the browser's push service.
// Everything is keyed by the same anonymous per-browser id the game already uses; no accounts, no phone numbers.
import { generateVAPIDKeys, sendNotification } from "web-push";

type Obj = { [k: string]: unknown };
type Cmd = (string | number)[];
export type Pipe = (cmds: Cmd[]) => Promise<unknown[]>;
export type PushJob = { pid: string; gid: string; payload: { t: string; b: string; u: string; g: string } };

const isObj = (x: unknown): x is Obj => !!x && typeof x === "object" && !Array.isArray(x);
const SUBJECT = "https://www.jasonflick.me";
export const SUB_KEY = (pid: string) => "plfc:ps:" + pid;
export const SUB_TTL = 120 * 24 * 3600;

/* Only genuine browser push services are ever called (the address comes from the client, so it must not be an open door to anywhere). */
const HOSTS = /(^|\.)(googleapis\.com|push\.apple\.com|mozilla\.com|windows\.com|push\.services\.mozilla\.com)$/;
export function endpointOk(u: unknown): boolean {
  if (typeof u !== "string" || u.length > 700) return false;
  let url: URL; try { url = new URL(u); } catch { return false; }
  if (process.env.PLFC_PUSH_ALLOW_LOCAL === "1" && (url.hostname === "localhost" || url.hostname === "127.0.0.1")) return true;   // local testing only
  return url.protocol === "https:" && HOSTS.test(url.hostname);
}
export function cleanSub(s: unknown): { endpoint: string; keys: { p256dh: string; auth: string } } | null {
  if (!isObj(s) || !endpointOk(s.endpoint) || !isObj(s.keys)) return null;
  const { p256dh, auth } = s.keys as Obj;
  if (typeof p256dh !== "string" || typeof auth !== "string" || !/^[A-Za-z0-9_-]{60,120}$/.test(p256dh) || !/^[A-Za-z0-9_-]{10,40}$/.test(auth)) return null;
  return { endpoint: s.endpoint as string, keys: { p256dh, auth } };
}

/* The server's own VAPID key pair: made on first use and kept in Redis (set VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY to supply your own). */
let cached: { pub: string; priv: string } | null = null;
const parse = (s: unknown) => { try { return typeof s === "string" ? JSON.parse(s) : null; } catch { return null; } };
export async function getVapid(pipe: Pipe): Promise<{ pub: string; priv: string }> {
  if (cached) return cached;
  const ep = process.env.VAPID_PUBLIC_KEY, es = process.env.VAPID_PRIVATE_KEY;
  if (ep && es) return (cached = { pub: ep, priv: es });
  let v = parse((await pipe([["HGET", "plfc:cfg", "vapid"]]))[0]);
  if (!v || !v.pub || !v.priv) {
    const k = generateVAPIDKeys();
    await pipe([["HSETNX", "plfc:cfg", "vapid", JSON.stringify({ pub: k.publicKey, priv: k.privateKey })]]);     // first writer wins
    v = parse((await pipe([["HGET", "plfc:cfg", "vapid"]]))[0]);
  }
  if (!v || !v.pub || !v.priv) throw new Error("no vapid keys");
  return (cached = { pub: String(v.pub), priv: String(v.priv) });
}

const clean = (s: unknown) => String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 16);

/* Who should hear about this change? Pure: given what the document was and is, returns the people to tell (never the person who just acted,
   never a computer seat, never someone who is on the page right now: they can see it). */
export function planNotes(o: { gid: string; writer: string; oldMatch: Obj | null; oldSeats: Obj | null; doc: Obj; hash: Record<string, string>; now: number }): PushJob[] {
  const seats = isObj(o.doc.seats) ? o.doc.seats : {}, names = isObj(o.doc.names) ? o.doc.names : {}, m = isObj(o.doc.match) ? o.doc.match : null;
  const sideOf = (pid: string) => Object.keys(seats).find((k) => seats[k] === pid);
  const nm = (side: unknown) => clean(names[String(side)]) || String(side).toUpperCase();
  const here = (pid: string) => {            // looking at the game right now: fresh heartbeat and the page isn't in the background
    const p = parse(o.hash["p:" + pid]);
    return !!p && typeof p.at === "number" && o.now - p.at < 20000 && !(isObj(p.p) && p.p.vis === 0);
  };
  const url = "/parking-lot-fc?g=" + o.gid + (m && m.k === 4 ? "&p=4" : "");
  const jobs: PushJob[] = [];
  const add = (pid: unknown, body: string) => {
    if (typeof pid !== "string" || pid === "cpu" || pid === o.writer || here(pid) || jobs.some((j) => j.pid === pid)) return;
    jobs.push({ pid, gid: o.gid, payload: { t: "Parking Lot FC", b: body, u: url, g: o.gid } });
  };
  const ws = sideOf(o.writer);
  const who = m && isObj(m.last) && typeof m.last.side === "string" ? nm(m.last.side) : ws ? nm(ws) : "Someone";     // whoever took the shot, a computer seat included
  if (m && o.oldMatch) {
    const om = o.oldMatch, goal = isObj(m.last) && !!m.last.goal;
    if (m.status === "over" && om.status !== "over") {
      for (const pid of Object.values(seats)) add(pid, (typeof m.winner === "string" ? nm(m.winner) : "Someone") + " won the game.");
    } else if (m.id !== om.id) {
      add(seats[String(m.turn)], "New game! " + (m.turn === ws ? who : "You") + " kick" + (m.turn === ws ? "s" : "") + " off.");
    } else if (m.status === "play" && (m.seq !== om.seq || m.turn !== om.turn)) {
      add(seats[String(m.turn)], m.seq !== om.seq ? who + " shot" + (goal ? " and it's a GOAL" : "") + ". Your move!" : who + " skipped a turn. Your move!");
    }
  }
  if (o.oldSeats && o.writer) {                    // the writer just sat down: tell the people already there
    for (const side of Object.keys(seats)) if (seats[side] === o.writer && o.oldSeats[side] !== o.writer) for (const [s2, p2] of Object.entries(seats)) if (s2 !== side) add(p2, nm(side) + " joined your game.");
  }
  return jobs;
}

export async function sendJobs(pipe: Pipe, jobs: PushJob[]): Promise<void> {
  if (!jobs.length) return;
  let v: { pub: string; priv: string }; try { v = await getVapid(pipe); } catch { return; }
  await Promise.allSettled(jobs.map(async (j) => {
    const sub = cleanSub(parse((await pipe([["GET", SUB_KEY(j.pid)]]))[0]));
    if (!sub) return;
    try {
      await sendNotification(sub, JSON.stringify(j.payload), { TTL: 3 * 24 * 3600, urgency: "high", topic: j.gid.slice(0, 32), vapidDetails: { subject: SUBJECT, publicKey: v.pub, privateKey: v.priv } });
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await pipe([["DEL", SUB_KEY(j.pid)]]).catch(() => {});      // that phone is gone or switched alerts off
    }
  }));
}

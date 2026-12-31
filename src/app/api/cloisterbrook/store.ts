// Redis helper for Cloisterbrook multiplayer (Upstash REST or TCP REDIS_URL/KV_URL).
// All Cloisterbrook keys are prefixed with "cloisterbrook:".
import { createClient } from "redis";

export type Cmd = (string | number)[];
type Tcp = { sendCommand(args: string[]): Promise<unknown> };
let tcp: Promise<Tcp> | null = null;

export function tcpUrl(): string | null {
  const env = process.env;
  const keys = Object.keys(env);
  for (const k of ["REDIS_URL", "KV_URL", ...keys.filter((k) => /REDIS_URL$/.test(k)), ...keys]) {
    const v = env[k];
    if (v && /^rediss?:\/\//.test(v)) return v;
  }
  return null;
}

function rest(): { url: string; token: string } | null {
  const env = process.env;
  for (const [u, t] of [
    ["KV_REST_API_URL", "KV_REST_API_TOKEN"],
    ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
  ]) {
    if (env[u] && env[t]) return { url: env[u]!, token: env[t]! };
  }
  const keys = Object.keys(env);
  for (const k of keys) {
    if (/(KV_REST_API|REDIS_REST)_URL$/.test(k)) {
      const token = env[k.replace(/URL$/, "TOKEN")];
      if (env[k] && token) return { url: env[k]!, token };
    }
  }
  for (const k of keys) {
    if (/_URL$/.test(k) && /^https:\/\/[a-z0-9.-]+\.upstash\.io\/?$/i.test(env[k] || "")) {
      const token = env[k.replace(/URL$/, "TOKEN")];
      if (token) return { url: env[k]!, token };
    }
  }
  return null;
}

export const hasStore = () => !!(rest() || tcpUrl());

function client(url: string): Promise<Tcp> {
  if (tcp) return tcp;
  const c = createClient({ url, RESP: 2, socket: { connectTimeout: 5000, reconnectStrategy: false } });
  c.on("error", () => {
    tcp = null;
    c.destroy();
  });
  tcp = c
    .connect()
    .then(() => c as unknown as Tcp)
    .catch((e) => {
      tcp = null;
      throw e;
    });
  return tcp;
}

export async function pipe(cmds: Cmd[]): Promise<unknown[]> {
  if (!cmds.length) return [];
  const R = rest();
  if (!R) {
    const c = await client(tcpUrl()!);
    return Promise.all(cmds.map((cmd) => c.sendCommand(cmd.map(String))));
  }
  const r = await fetch(R.url.replace(/\/$/, "") + "/pipeline", {
    method: "POST",
    cache: "no-store",
    headers: { Authorization: "Bearer " + R.token, "Content-Type": "application/json" },
    body: JSON.stringify(cmds.map((c) => c.map(String))),
  });
  if (!r.ok) throw new Error("redis http " + r.status);
  return ((await r.json()) as { result?: unknown; error?: string }[]).map((o) => {
    if (o?.error) throw new Error("redis: " + o.error);
    return o?.result ?? null;
  });
}

export const one = async (...cmd: Cmd) => (await pipe([cmd]))[0];

export function hash(v: unknown): Record<string, string> {
  const o: Record<string, string> = {};
  if (Array.isArray(v)) {
    for (let i = 0; i + 1 < v.length; i += 2) o[String(v[i])] = String(v[i + 1]);
  }
  return o;
}

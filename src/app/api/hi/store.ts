// Redis access for /hi. Same database as the games (Upstash REST, or any Redis by URL).
import { createClient } from "redis";

type Store = { kind: "rest"; url: string; token: string } | { kind: "tcp"; url: string };
type Tcp = { sendCommand(args: string[]): Promise<unknown> };

export function store(): Store | null {
  const env = process.env, keys = Object.keys(env);
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", ...keys.filter((k) => /(KV_REST_API|REDIS_REST)_URL$/.test(k)), ...keys.filter((k) => /_URL$/.test(k) && /^https:\/\/[a-z0-9.-]+\.upstash\.io\/?$/i.test(env[k] || ""))]) {
    const url = env[k], token = env[k.replace(/URL$/, "TOKEN")];
    if (url && token) return { kind: "rest", url, token };
  }
  for (const k of ["REDIS_URL", "KV_URL", ...keys]) {
    const url = env[k];
    if (url && /^rediss?:\/\//.test(url)) return { kind: "tcp", url };
  }
  return null;
}

let tcp: Promise<Tcp> | null = null;
function client(url: string): Promise<Tcp> {
  if (!tcp) {
    const c = createClient({ url, RESP: 2, socket: { connectTimeout: 5000, reconnectStrategy: false } });
    c.on("error", () => { tcp = null; try { c.destroy(); } catch { /* already closed */ } });
    tcp = c.connect().then(() => c as unknown as Tcp).catch((e) => { tcp = null; throw e; });
  }
  return tcp;
}

export async function cmd(R: Store, args: (string | number)[]): Promise<unknown> {
  const a = args.map(String);
  if (R.kind === "tcp") return (await client(R.url)).sendCommand(a);
  const res = await fetch(R.url.replace(/\/$/, ""), {
    method: "POST",
    headers: { Authorization: "Bearer " + R.token, "Content-Type": "application/json" },
    body: JSON.stringify(a),
    cache: "no-store",
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error("redis http " + res.status);
  return ((await res.json()) as { result?: unknown }).result ?? null;
}

// The plain Redis connection address (redis:// or rediss://), whatever the setting is called.
// Live streaming needs this (a long-lived subscription); ordinary reads and writes can also use Upstash's REST API.
export function tcpUrl(): string | null {
  const env = process.env;
  const keys = Object.keys(env);
  for (const k of ["REDIS_URL", "KV_URL", ...keys.filter((k) => /REDIS_URL$/.test(k)), ...keys]) {
    const v = env[k];
    if (v && /^rediss?:\/\//.test(v)) return v;
  }
  return null;
}

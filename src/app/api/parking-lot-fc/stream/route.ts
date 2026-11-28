// Parking Lot FC live stream: a Server-Sent Events connection per phone. Everything that happens in a game
// (the other player's aim, their arrival, a shot as it's taken, a finished move) is published to the Redis
// channel plfc:ch:<game> by route.ts, and this handler forwards it to the browser the moment it arrives,
// so nothing has to poll for it.
//
// Vercel functions can't stay open forever, so each stream closes itself after 50 seconds; the browser's
// EventSource reconnects on its own after `retry` milliseconds, and the page re-syncs its state when it does.
// Needs a plain Redis connection (REDIS_URL / KV_URL). Without one this answers 501 and the game quietly
// falls back to polling.
import { createClient } from "redis";
import { tcpUrl } from "../redis-url";

export const maxDuration = 60;

const ID_RE = /^[a-z0-9]{6,24}$/;
const LIFE_MS = 50_000;
const HEARTBEAT_MS = 15_000;

export async function GET(request: Request) {
  const g = new URL(request.url).searchParams.get("g") ?? "";
  if (!ID_RE.test(g)) return new Response("bad game", { status: 400 });
  const url = tcpUrl();
  if (!url) return new Response("no stream", { status: 501, headers: { "Cache-Control": "no-store" } });

  const enc = new TextEncoder();
  const sub = createClient({ url, RESP: 2, socket: { connectTimeout: 5000, reconnectStrategy: false } });
  let closed = false;
  let hb: ReturnType<typeof setInterval> | undefined;
  let life: ReturnType<typeof setTimeout> | undefined;
  let ctl: ReadableStreamDefaultController<Uint8Array> | undefined;

  const close = () => {
    if (closed) return;
    closed = true;
    clearInterval(hb);
    clearTimeout(life);
    try { sub.destroy(); } catch { /* already gone */ }
    try { ctl?.close(); } catch { /* already closed */ }
  };
  const send = (s: string) => {
    if (closed) return;
    try { ctl?.enqueue(enc.encode(s)); } catch { close(); }
  };

  sub.on("error", close);
  request.signal.addEventListener("abort", close);

  const stream = new ReadableStream<Uint8Array>({
    async start(c) {
      ctl = c;
      try {
        await sub.connect();
        await sub.subscribe("plfc:ch:" + g, (message: string) => send("data: " + message + "\n\n"));
      } catch {
        send("retry: 5000\n\n");
        close();
        return;
      }
      if (closed) return;
      // A real message right away and every 15s: the page treats 40s of silence as "this stream is being buffered
      // somewhere" and falls back to polling.
      send('retry: 1500\n\ndata: {"t":"hi"}\n\n');
      hb = setInterval(() => send('data: {"t":"hb"}\n\n'), HEARTBEAT_MS);
      life = setTimeout(close, LIFE_MS);
    },
    cancel() { close(); },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

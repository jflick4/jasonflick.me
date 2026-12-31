// Cloisterbrook live SSE stream: forwards Redis pub/sub events from cloisterbrook:ch:<CODE> to connected browsers.
// Mirrors Parking Lot FC's SSE stream pattern. Closes after 50s so Vercel functions stay within maxDuration;
// EventSource reconnects automatically and the client re-syncs state.
import { createClient } from "redis";
import { tcpUrl } from "../store";

export const maxDuration = 60;

const ROOM_RE = /^[A-Z0-9]{4,12}$/;
const LIFE_MS = 50_000;
const HEARTBEAT_MS = 15_000;

export async function GET(request: Request) {
  const room = (new URL(request.url).searchParams.get("room") ?? "").toUpperCase();
  if (!ROOM_RE.test(room)) return new Response("bad room", { status: 400 });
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
        await sub.subscribe("cloisterbrook:ch:" + room, (message: string) => send("data: " + message + "\n\n"));
      } catch {
        send("retry: 5000\n\n");
        close();
        return;
      }
      if (closed) return;
      send('retry: 1500\n\ndata: {"t":"hi"}\n\n');
      hb = setInterval(() => send('data: {"t":"hb"}\n\n'), HEARTBEAT_MS);
      life = setTimeout(close, LIFE_MS);
    },
    cancel() {
      close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

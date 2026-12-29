// Anonymous traffic counts for the site and its games. POST comes from public/t.js; GET ?days=7 returns totals only (public, like Parking Lot FC's ?usage=1).
//   pulse:<YYYY-MM-DD>  hash of counters for one Toronto day, kept 400 days ("pulse:preview:" outside production)
//     visits; new visits by r:<referring site>, c:<country>, d:<device>
//     v:<page> views, f:<page> visits that reached it, t:<page> active seconds, g:<page> real plays (20+ active seconds and 3+ taps), e:<page>|<message> errors, o:<site> outside links followed
//     n:<game> first-time players, b:<game> players back on a new day (each browser at most once a day); "all" is every game together, so someone who plays two games counts once
//     s:<game> times "More games" (public/more.js) was shown at the end of it, m:<game>><other game> taps on it
// GET ?top=1 is what "More games" asks: this week's games, most played first. It reads production's numbers from a preview too.
// Nothing about a person is stored: no address, no id, no cookie.
import { hasStore, hash, pipe, type Cmd } from "../midnight-lot/store";

const PREFIX = process.env.VERCEL_ENV === "production" ? "pulse:" : "pulse:preview:";
const TTL = 400 * 86400, MAX_FIELDS = 1500;
const SITE = new Set(["/", "/about", "/press", "/now", "/contact", "/wonder", "/experiment", "/all-of-it", "/all-of-it/media", "/simulation-clock"]);
const PRIVATE = /^\/(hi|retreat-lab|api)(\/|$)/;                       // never counted
const PAGE = /^\/(?:[a-z0-9-]{1,60}(?:\/[a-z0-9-]{1,80})?)?$/;
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|monitor/i;
const isSite = (p: string) => SITE.has(p) || /^\/(wonder|experiment|all-of-it)\//.test(p);
const dayOf = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
const reply = (status: number, body: unknown, cache = "no-store") => Response.json(body, { status, headers: { "Cache-Control": cache } });

export async function POST(request: Request) {
  const h = request.headers, origin = h.get("origin");
  try { if (!origin || new URL(origin).host !== h.get("host")) return reply(403, { ok: false }); } catch { return reply(403, { ok: false }); }
  if (BOT.test(h.get("user-agent") || "bot")) return reply(200, { ok: true });
  const text = await request.text();
  if (text.length > 1000) return reply(413, { ok: false });
  let b: Record<string, unknown>;
  try { b = JSON.parse(text); } catch { return reply(400, { ok: false }); }
  const p = b?.p;
  if (typeof p !== "string" || !PAGE.test(p) || PRIVATE.test(p)) return reply(200, { ok: true });
  if (!hasStore()) return reply(503, { ok: false });

  const key = PREFIX + dayOf(Date.now()), add: [string, number][] = [];
  if (b.k === "view") {
    add.push(["v:" + p, 1]);
    if (b.f === 1) add.push(["f:" + p, 1]);
    if (b.n === 1) {
      add.push(["visits", 1]);
      const r = typeof b.r === "string" ? b.r.toLowerCase().replace(/^www\./, "") : "";
      if (r !== "jasonflick.me") add.push(["r:" + (/^[a-z0-9.-]{3,80}$/.test(r) ? r : "direct"), 1]);
      const c = h.get("x-vercel-ip-country") || "";
      if (/^[A-Z]{2}$/.test(c)) add.push(["c:" + c, 1]);
      if (b.d === "phone" || b.d === "tablet" || b.d === "computer") add.push(["d:" + b.d, 1]);
    }
  } else if (b.k === "time" && typeof b.s === "number" && b.s >= 1 && b.s <= 3600) add.push(["t:" + p, Math.round(b.s)]);
  else if (b.k === "play") {
    add.push(["g:" + p, 1]);
    if (!isSite(p)) for (const [who, name] of [[b.w, p], [b.a, "all"]] as const) if (who === 1 || who === 2) add.push([(who === 1 ? "n:" : "b:") + name, 1]);
  }
  else if (b.k === "more" && b.g === undefined) add.push(["s:" + p, 1]);
  else if (b.k === "more" && typeof b.g === "string" && PAGE.test(b.g) && !PRIVATE.test(b.g)) add.push(["m:" + p + ">" + b.g, 1]);
  else if (b.k === "out" && typeof b.h === "string" && /^[a-z0-9.-]{3,80}$/.test(b.h)) add.push(["o:" + b.h, 1]);
  else if (b.k === "err" && typeof b.m === "string") add.push(["e:" + p + "|" + b.m.replace(/[^\w .:,()'\/-]/g, "").slice(0, 120), 1]);
  if (!add.length) return reply(400, { ok: false });
  try {
    const [size] = await pipe([["HLEN", key]]);                          // a flood of made-up pages can't fill the store
    if (Number(size) >= MAX_FIELDS) return reply(200, { ok: true });
    await pipe([...add.map(([f, n]): Cmd => ["HINCRBY", key, f, n]), ["EXPIRE", key, TTL]]);
    return reply(200, { ok: true });
  } catch { return reply(502, { ok: false }); }
}

export async function GET(request: Request) {
  if (!hasStore()) return reply(503, { ok: false, error: "no store" });
  if (new URL(request.url).searchParams.get("top")) {
    const now = Date.now(), week = Array.from({ length: 7 }, (_, i) => dayOf(now - i * 86400_000)), plays = new Map<string, number>();
    try {
      for (const row of (await pipe(week.map((d) => ["HGETALL", "pulse:" + d]))).map(hash))
        for (const [f, n] of Object.entries(row)) if (f.startsWith("g:") && !isSite(f.slice(2))) plays.set(f.slice(2), (plays.get(f.slice(2)) || 0) + (Number(n) || 0));
    } catch { return reply(502, { ok: false, error: "store unavailable" }); }
    return reply(200, { ok: true, top: [...plays].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([g]) => g) }, "public, s-maxage=1800, stale-while-revalidate=86400");
  }
  const days = Math.min(90, Math.max(1, Math.floor(Number(new URL(request.url).searchParams.get("days"))) || 7));
  const noon = Date.parse(dayOf(Date.now()) + "T17:00:00Z"), dates = Array.from({ length: days }, (_, i) => dayOf(noon - i * 86400_000));
  let rows: Record<string, string>[];
  try { rows = (await pipe(dates.map((d) => ["HGETALL", PREFIX + d]))).map(hash); } catch { return reply(502, { ok: false, error: "store unavailable" }); }

  type Page = { views: number; visits: number; plays: number; minutes: number; firstTime: number; returning: number };
  const pages = new Map<string, Page>(), refs = new Map<string, number>(), countries = new Map<string, number>(), devices = new Map<string, number>(), out = new Map<string, number>(), errors = new Map<string, number>(), moreShown = new Map<string, number>(), moreTaps = new Map<string, number>();
  const bump = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) || 0) + n);
  const daily = rows.map((row, i) => {
    let views = 0, plays = 0, errs = 0, firstTime = 0, returning = 0;
    for (const [f, raw] of Object.entries(row)) {
      const n = Number(raw) || 0, kind = f[0], name = f.slice(2);
      if (f === "visits") continue;
      if (name === "all" && kind === "n") firstTime += n;
      else if (name === "all" && kind === "b") returning += n;
      else if ("vftgnb".includes(kind)) {
        const o = pages.get(name) || { views: 0, visits: 0, plays: 0, minutes: 0, firstTime: 0, returning: 0 };
        if (kind === "v") { o.views += n; views += n; } else if (kind === "f") o.visits += n; else if (kind === "t") o.minutes += n / 60; else if (kind === "n") o.firstTime += n; else if (kind === "b") o.returning += n; else { o.plays += n; if (!isSite(name)) plays += n; }
        pages.set(name, o);
      } else if (kind === "r") bump(refs, name, n);
      else if (kind === "c") bump(countries, name, n);
      else if (kind === "d") bump(devices, name, n);
      else if (kind === "s") bump(moreShown, name, n);
      else if (kind === "m") bump(moreTaps, name, n);
      else if (kind === "o") bump(out, name, n);
      else if (kind === "e") { bump(errors, name, n); errs += n; }
    }
    return { date: dates[i], visits: Number(row.visits) || 0, views, plays, players: firstTime + returning, firstTime, returning, errors: errs };
  });
  const top = (m: Map<string, number>, n: number) => Object.fromEntries([...m].sort((a, b) => b[1] - a[1]).slice(0, n));
  const list = [...pages].map(([page, o]) => ({ page, ...o, minutes: Math.round(o.minutes) }));
  return reply(200, {
    ok: true, days, timezone: "America/Toronto", note: "The newest day is still running. Players are browsers that really played, counted once a day; counting them began 2026-12-29.", daily,
    games: list.filter((o) => !isSite(o.page)).sort((a, b) => b.plays - a.plays || b.minutes - a.minutes).slice(0, 40),
    pages: list.filter((o) => isSite(o.page)).map(({ page, views, visits, minutes }) => ({ page, views, visits, minutes })).sort((a, b) => b.views - a.views).slice(0, 40),
    referrers: top(refs, 20), countries: top(countries, 20), devices: top(devices, 5), linksOut: top(out, 20), moreGames: { shown: top(moreShown, 20), taps: top(moreTaps, 40) },
    errors: [...errors].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, count]) => { const i = k.indexOf("|"); return { page: k.slice(0, i), message: k.slice(i + 1), count }; }),
  }, "public, s-maxage=60");
}

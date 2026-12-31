// Ranks Jason's other most-active games on jasonflick.me using the site's existing /api/pulse Redis counters.
// Read-only: never writes anything and never includes or tracks /cloisterbrook.
import { hasStore, hash, pipe } from "./store";

export interface PromoGame {
  page: string;
  title: string;
  tagline: string;
  plays: number;
  minutes: number;
  views: number;
}

const CATALOG: Omit<PromoGame, "plays" | "minutes" | "views">[] = [
  {
    page: "/hostile-takeover",
    title: "Hostile Takeover",
    tagline: "Wobbly office battle simulator — hire a team and watch the meeting go off the rails.",
  },
  {
    page: "/parking-lot-fc",
    title: "Parking Lot FC",
    tagline: "Street soccer after dark with cars on a parking-lot pitch, live with friends.",
  },
  {
    page: "/upwords",
    title: "Upwords",
    tagline: "3D word stacking plus Word Clash, where both players move at once.",
  },
  {
    page: "/pixel-cloud",
    title: "Pixel Cloud Golf",
    tagline: "A golf hole that turns from a painting into a cloud of dots when you move.",
  },
  {
    page: "/window-watch",
    title: "Window Watch (Beta)",
    tagline: "Spot twelve red jackets inside a 360° dusk photo before time runs out.",
  },
  {
    page: "/midnight-lot",
    title: "Midnight Lot",
    tagline: "Build a 3D night market from a single noodle cart.",
  },
];

const CATALOG_MAP = new Map(CATALOG.map((g) => [g.page, g]));
const PREFIX = process.env.VERCEL_ENV === "production" ? "pulse:" : "pulse:preview:";
const dayOf = (ms: number) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ms);

let cache: { at: number; source: "pulse" | "fallback"; games: PromoGame[] } | null = null;

export async function getTopOtherGames(limit = 3): Promise<{ source: "pulse" | "fallback"; games: PromoGame[] }> {
  const now = Date.now();
  if (cache && now - cache.at < 60_000) {
    return { source: cache.source, games: cache.games.slice(0, limit) };
  }

  const fallback = CATALOG.map((g) => ({ ...g, plays: 0, minutes: 0, views: 0 }));
  if (!hasStore()) {
    return { source: "fallback", games: fallback.slice(0, limit) };
  }

  try {
    const days = 30;
    const noon = Date.parse(dayOf(now) + "T17:00:00Z");
    const dates = Array.from({ length: days }, (_, i) => dayOf(noon - i * 86400_000));
    const rows = (await pipe(dates.map((d) => ["HGETALL", PREFIX + d]))).map(hash);

    const stats = new Map<string, { plays: number; minutes: number; views: number }>();
    let totalSignal = 0;

    for (const row of rows) {
      for (const [f, raw] of Object.entries(row)) {
        const n = Number(raw) || 0;
        if (n <= 0 || f.length < 3 || f[1] !== ":") continue;
        const kind = f[0];
        const page = f.slice(2);
        if (!CATALOG_MAP.has(page)) continue;
        const cur = stats.get(page) || { plays: 0, minutes: 0, views: 0 };
        if (kind === "g") { cur.plays += n; totalSignal += n; }
        else if (kind === "t") { cur.minutes += n / 60; totalSignal += n; }
        else if (kind === "v") { cur.views += n; totalSignal += n; }
        stats.set(page, cur);
      }
    }

    if (totalSignal === 0) {
      cache = { at: now, source: "fallback", games: fallback };
      return { source: "fallback", games: fallback.slice(0, limit) };
    }

    const ranked = CATALOG.map((g) => {
      const s = stats.get(g.page) || { plays: 0, minutes: 0, views: 0 };
      return { ...g, plays: s.plays, minutes: Math.round(s.minutes), views: s.views };
    }).sort((a, b) => b.plays - a.plays || b.minutes - a.minutes || b.views - a.views);

    cache = { at: now, source: "pulse", games: ranked };
    return { source: "pulse", games: ranked.slice(0, limit) };
  } catch {
    return { source: "fallback", games: fallback.slice(0, limit) };
  }
}

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      // The physics and math work moved from Experiment to Wonder.
      ...["indra", "ai-mathematics", "sat-lab", "simulation-clock"].map((slug) => ({
        source: `/experiment/${slug}`,
        destination: `/wonder/${slug}`,
        permanent: true,
      })),
      { source: "/experiment/large-world-model", destination: "/experiment/robot-arm", permanent: true },
      { source: "/experiment/dobot-magician-python", destination: "/experiment/robot-arm", permanent: true },
    ];
  },
  // Parking Lot FC and the Simulation Clock are single static pages in public/; serve them at clean URLs.
  async rewrites() {
    return [
      { source: "/parking-lot-fc", destination: "/parking-lot-fc/index.html" },
      // Upwords: the offline build of github.com/jflick4/upwords (pnpm build:site); online play links to the Replit app.
      { source: "/upwords", destination: "/upwords/index.html" },
      { source: "/simulation-clock", destination: "/simulation-clock/index.html" },
      { source: "/midnight-lot", destination: "/midnight-lot/index.html" },
      { source: "/hostile-takeover", destination: "/hostile-takeover/index.html" },
      // Pixel Cloud Golf: a static WebGL page; its picture and dot files are in public/pixel-cloud/data.
      { source: "/pixel-cloud", destination: "/pixel-cloud/index.html" },
      { source: "/window-watch", destination: "/window-watch/index.html" },
      { source: "/cloisterbrook", destination: "/cloisterbrook/index.html" },
      { source: "/window-watch/glasses", destination: "/window-watch/glasses.html" },
    ];
  },
  images: { remotePatterns: [{ protocol: "https", hostname: "i.ytimg.com" }] },
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

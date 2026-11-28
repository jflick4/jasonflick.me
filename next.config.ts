import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      { source: "/experiment/large-world-model", destination: "/experiment/robot-arm", permanent: true },
      { source: "/experiment/dobot-magician-python", destination: "/experiment/robot-arm", permanent: true },
    ];
  },
  // Parking Lot FC is a single static page in public/parking-lot-fc/; serve it at the clean URL.
  async rewrites() {
    return [{ source: "/parking-lot-fc", destination: "/parking-lot-fc/index.html" }];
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

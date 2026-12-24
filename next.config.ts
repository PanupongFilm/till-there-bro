import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The badge covers the game's own bottom bar. Errors still show.
  devIndicators: false,
  // Lets phones on the same Wi-Fi open the dev server.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"],
  experimental: {
    agentFeedback: true,
  },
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

import type { NextConfig } from "next";

// Cache Components stays off: nearly every app route is per-user and
// session-bound (Supabase cookie auth + realtime), so a static shell buys
// little. See PLAN.md ADR-004.
const nextConfig: NextConfig = {
  devIndicators: false,
  // The invite OG image embeds this file as a data URI at request time.
  outputFileTracingIncludes: {
    "/invite/[code]/opengraph-image": ["./public/brand/logo-mark.png"],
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

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components is off on purpose: this learning app fetches Jikan data
  // in client components and uses dynamic [id] routes with use(params).
  // With cacheComponents on, Next 16 blocks prerendering of those routes
  // (see `instant` / blocking-prerender-dynamic). The classic dynamic
  // rendering model is the right fit here.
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

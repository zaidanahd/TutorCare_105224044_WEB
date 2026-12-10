import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Opsi modul sebelumnya
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Modul 9: Cache Components
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;

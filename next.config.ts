import type { NextConfig } from "next";

// The whole site is plain files. There is no server, so papers have nowhere to go.
const nextConfig: NextConfig = {
  output: "export",
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  // Loaded from node_modules: officeparser's ESM entry breaks when bundled, pdfjs looks for its
  // worker next to itself, and the canvas and image libraries are native
  serverExternalPackages: [
    "officeparser",
    "pdfjs-dist",
    "@napi-rs/canvas",
    "sharp",
  ],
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

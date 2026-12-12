import type { NextConfig } from "next";

// Sub-path hosting (GitHub Pages serves the app at /tcg-goldfish/).
// Set NEXT_PUBLIC_BASE_PATH=/tcg-goldfish (see `npm run build:pages`); empty = served at /.
const rawBasePath = (process.env.NEXT_PUBLIC_BASE_PATH || "").trim().replace(/\/+$/, "");
const basePath = rawBasePath && !rawBasePath.startsWith("/") ? `/${rawBasePath}` : rawBasePath;

const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  trailingSlash: true,
  reactStrictMode: true,
  ...(basePath ? { basePath } : {}),
};

export default nextConfig;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // keep the dev badge away from the sidebar's live-refresh button
  devIndicators: { position: "bottom-right" },
};

export default nextConfig;

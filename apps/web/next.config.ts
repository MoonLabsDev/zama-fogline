import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@fogline/engine", "@fogline/contracts"],
};

export default nextConfig;

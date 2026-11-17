import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@fogline/engine", "@fogline/contracts"],
  // Local mock mode (yarn dev:local): loaded by the dev encrypt route at runtime, not bundled.
  serverExternalPackages: ["@fhevm/mock-utils", "@zama-fhe/relayer-sdk", "ethers"],
};

export default nextConfig;

import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@fogline/engine", "@fogline/contracts"],
  // Local mock mode (yarn dev:local): loaded by the dev encrypt route at runtime, not bundled.
  serverExternalPackages: ["@fhevm/mock-utils", "@zama-fhe/relayer-sdk", "ethers"],
  // Docker image (apps/web/Dockerfile): a standalone server traced from the monorepo root.
  ...(process.env.NEXT_OUTPUT === "standalone"
    ? { output: "standalone" as const, outputFileTracingRoot: path.join(process.cwd(), "../..") }
    : {}),
};

export default nextConfig;

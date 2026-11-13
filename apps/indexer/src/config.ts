import { config as loadEnv } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

export interface Config {
  rpcUrl: string;
  mongoUrl: string;
  contract: `0x${string}`;
  resolverKey: `0x${string}`;
  startBlock: bigint;
  pollMs: number;
  confirmations: bigint;
  logChunk: bigint;
}

const REQUIRED = [
  "SEPOLIA_RPC_URL",
  "MONGO_URL",
  "FOGLINE_ADDRESS",
  "RESOLVER_PRIVATE_KEY",
  "START_BLOCK",
] as const;

/** Reads a local .env and the root .env (two levels up), then the process env. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  if (env === process.env) {
    for (const p of [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../../.env")]) {
      if (existsSync(p)) loadEnv({ path: p });
    }
  }
  const missing = REQUIRED.filter((k) => !env[k]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }
  return {
    rpcUrl: env.SEPOLIA_RPC_URL!,
    mongoUrl: env.MONGO_URL!,
    contract: env.FOGLINE_ADDRESS as `0x${string}`,
    resolverKey: env.RESOLVER_PRIVATE_KEY as `0x${string}`,
    startBlock: BigInt(env.START_BLOCK!),
    pollMs: Number(env.POLL_MS || 4000),
    confirmations: BigInt(env.CONFIRMATIONS || 2),
    logChunk: BigInt(env.LOG_CHUNK || 2000),
  };
}

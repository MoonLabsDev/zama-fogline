import { config as loadEnv } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { rpcList } from "../chainOptions";

export const LOCAL_CHAIN_ID = 31337;
export const SEPOLIA_CHAIN_ID = 11155111;

/** Resolver worker settings. The indexer and processor are configured by chains.ts / addresses.ts. */
export interface Config {
  chainId: number;
  /** RPC failover list, in order of preference. */
  rpcUrls: string[];
  mongoUri: string;
  mongoDb: string;
  contract: `0x${string}`;
  resolverKey: `0x${string}`;
  pollMs: number;
  port: number;
}

const REQUIRED = ["MONGO_URI", "MONGO_DB", "FOGLINE_ADDRESS", "RESOLVER_PRIVATE_KEY"] as const;

/** Reads a local .env and the root .env (two levels up), then the process env. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  if (env === process.env) {
    for (const p of [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../../.env")]) {
      if (existsSync(p)) loadEnv({ path: p });
    }
  }
  const chainId = Number(env.CHAIN_ID || SEPOLIA_CHAIN_ID);
  const fallbacks =
    chainId === LOCAL_CHAIN_ID ? ["http://127.0.0.1:8546"] : ["https://ethereum-sepolia-rpc.publicnode.com"];
  const missing: string[] = REQUIRED.filter((k) => !env[k]);
  if (missing.length > 0) throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  return {
    chainId,
    rpcUrls: rpcList(chainId, fallbacks, env),
    mongoUri: env.MONGO_URI!,
    mongoDb: env.MONGO_DB!,
    contract: env.FOGLINE_ADDRESS as `0x${string}`,
    resolverKey: env.RESOLVER_PRIVATE_KEY as `0x${string}`,
    pollMs: Number(env.RESOLVER_POLL_MS || (chainId === LOCAL_CHAIN_ID ? 1000 : 6000)),
    port: Number(env.PORT || 3103),
  };
}

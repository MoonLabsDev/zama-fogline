// Env handling of chains.ts, apart so it can be tested without loading the evm-indexer config.

/** About one Sepolia block: how long the indexer and the processor wait once they have caught up. */
export const SEPOLIA_POLL_MS = 12_000;

/**
 * The RPC list of a chain: RPC_URL (comma-separated, a failover list in that order) in front of the chain's own
 * fallbacks when CHAIN_ID names that chain, the fallbacks alone otherwise. Duplicates are dropped.
 */
export const rpcList = (chainId: number, fallbacks: string[], env: NodeJS.ProcessEnv = process.env): string[] => {
  const own =
    env.RPC_URL && Number(env.CHAIN_ID) === chainId
      ? env.RPC_URL.split(",")
          .map((url) => url.trim())
          .filter(Boolean)
      : [];
  return [...new Set([...own, ...fallbacks])];
};

/** INDEXER_POLL_MS when it is a positive whole number, the fallback otherwise. */
export const pollInterval = (fallback: number, env: NodeJS.ProcessEnv = process.env): number => {
  const value = Number(env.INDEXER_POLL_MS?.trim());
  return Number.isInteger(value) && value > 0 ? value : fallback;
};

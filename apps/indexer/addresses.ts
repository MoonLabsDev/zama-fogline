import { defineAddresses } from "evm-indexer";
import config from "./indexer.config";

// The deployment comes from the environment, so one checkout serves the local mock and Sepolia:
// CHAIN_ID picks the chain, FOGLINE_ADDRESS and START_BLOCK the contract and its deploy block.
const chainId = Number(process.env.CHAIN_ID || 11155111);
const address = process.env.FOGLINE_ADDRESS || "0x0000000000000000000000000000000000000000";
const block = Number(process.env.START_BLOCK || 0);

export default defineAddresses(config, {
  [chainId]: { FoglineDuels: { address, block } },
} as Record<number, { FoglineDuels: { address: string; block: number } }>);

import { defineChain, type Chain } from "viem";
import { sepolia } from "wagmi/chains";

/**
 * "local" runs against the Hardhat node with the FHEVM mock that `yarn dev:local` starts:
 * no Zama relayer, test accounts instead of a wallet, nothing confidential.
 */
export const IS_LOCAL = process.env.NEXT_PUBLIC_CHAIN === "local";

export const LOCAL_RPC_URL = process.env.NEXT_PUBLIC_LOCAL_RPC_URL || "http://127.0.0.1:8546";

export const localChain = defineChain({
  id: 31337,
  name: "Fogline local",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [LOCAL_RPC_URL] } },
  testnet: true,
});

/** The one chain the app talks to. */
export const appChain: Chain = IS_LOCAL ? localChain : sepolia;

/** Block explorer link for a transaction, or null when there is none (local chain). */
export function txUrl(hash: string): string | null {
  return IS_LOCAL ? null : `https://sepolia.etherscan.io/tx/${hash}`;
}

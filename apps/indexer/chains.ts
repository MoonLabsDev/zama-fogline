import { defineChains } from "evm-indexer";
import { pollInterval, rpcList, SEPOLIA_POLL_MS } from "./chainOptions";

// RPC_URL puts endpoints in front of the chain CHAIN_ID names: one URL or a comma-separated failover list.
// evm-indexer retries each RPC (retryDelays), backs off on 429 with a learned request gap, shrinks the
// eth_getLogs range on "too large" or slow answers, and fails over to the next RPC.
export default defineChains({
  // Local Hardhat node with the FHEVM mock (`yarn dev:local`, port 8546).
  31337: { name: "localhost", rpc: rpcList(31337, ["http://127.0.0.1:8546"]), confirmations: 0, pollInterval: 500 },
  // logRange max 10: Alchemy's free tier rejects eth_getLogs over more than 10 blocks.
  // pollInterval: wait one block once caught up instead of asking every second, spares the RPC quota.
  11155111: {
    name: "sepolia",
    rpc: rpcList(11155111, ["https://ethereum-sepolia-rpc.publicnode.com"]),
    confirmations: 2,
    logRange: { start: 10, min: 1, max: 10 },
    pollInterval: pollInterval(SEPOLIA_POLL_MS),
  },
});

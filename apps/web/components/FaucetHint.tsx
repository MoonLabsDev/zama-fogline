"use client";

import { parseEther } from "viem";
import { useAccount, useBalance } from "wagmi";
import { appChain, IS_LOCAL } from "@/lib/chain";
import { SEPOLIA_FAUCET_URL } from "@/lib/links";

const LOW = parseEther("0.01");

/** Shown when the connected wallet has (almost) no Sepolia ETH, or before connecting. */
export function FaucetHint() {
  const { address, isConnected, chainId } = useAccount();
  const balance = useBalance({ address, chainId: appChain.id, query: { enabled: isConnected && !IS_LOCAL } });
  if (IS_LOCAL) return null;
  const low = isConnected && chainId === appChain.id && balance.data !== undefined && balance.data.value < LOW;
  if (isConnected && !low) return null;
  return (
    <p className={`mt-3 text-sm ${low ? "text-amber-200" : "text-slate-400"}`}>
      {low ? "You need a little Sepolia ETH for gas. " : "Playing costs a little Sepolia test ETH for gas. "}
      <a href={SEPOLIA_FAUCET_URL} target="_blank" rel="noopener" className="font-semibold text-amber-200 underline underline-offset-2">
        Get free Sepolia ETH from the Google faucet
      </a>
      .
    </p>
  );
}

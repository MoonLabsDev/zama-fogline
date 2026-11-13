"use client";

import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { sepolia } from "wagmi/chains";
import { shortAddress } from "@/lib/format";
import { readableError } from "@/lib/errors";

const btn =
  "rounded-md px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50";

export function ConnectButton() {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending, error } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: switching, error: switchError } = useSwitchChain();

  if (!isConnected) {
    const connector = connectors[0];
    return (
      <div className="flex flex-col items-end gap-1">
        <button
          className={`${btn} bg-sky-600 text-white hover:bg-sky-500`}
          disabled={!connector || isPending}
          onClick={() => connector && connect({ connector, chainId: sepolia.id })}
        >
          {isPending ? "Connecting…" : "Connect wallet"}
        </button>
        {error && <span className="text-xs text-rose-300">{readableError(error)}</span>}
      </div>
    );
  }

  const wrongChain = chainId !== sepolia.id;
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        {wrongChain && (
          <button
            className={`${btn} bg-amber-500 text-slate-950 hover:bg-amber-400`}
            disabled={switching}
            onClick={() => switchChain({ chainId: sepolia.id })}
          >
            {switching ? "Switching…" : "Switch to Sepolia"}
          </button>
        )}
        <span className="rounded-md bg-slate-800 px-3 py-1.5 font-mono text-sm" title={address}>
          {shortAddress(address)}
        </span>
        <button className={`${btn} bg-slate-800 hover:bg-slate-700`} onClick={() => disconnect()}>
          Disconnect
        </button>
      </div>
      {switchError && <span className="text-xs text-rose-300">{readableError(switchError)}</span>}
    </div>
  );
}

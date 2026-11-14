"use client";

import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { sepolia } from "wagmi/chains";
import { shortAddress } from "@/lib/format";
import { readableError } from "@/lib/errors";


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
          className="btn btn-primary py-1.5"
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
            className="btn btn-primary py-1.5"
            disabled={switching}
            onClick={() => switchChain({ chainId: sepolia.id })}
          >
            {switching ? "Switching…" : "Switch to Sepolia"}
          </button>
        )}
        <span className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono text-sm text-sky-200" title={address}>
          {shortAddress(address)}
        </span>
        <button className="btn btn-secondary px-3 py-1.5" onClick={() => disconnect()} title="Disconnect wallet">
          Disconnect
        </button>
      </div>
      {switchError && <span className="text-xs text-rose-300">{readableError(switchError)}</span>}
    </div>
  );
}

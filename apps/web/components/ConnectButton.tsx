"use client";

import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { appChain, IS_LOCAL } from "@/lib/chain";
import { shortAddress } from "@/lib/format";
import { readableError } from "@/lib/errors";


export function ConnectButton() {
  const { address, isConnected, chainId, connector } = useAccount();
  const { connect, connectors, isPending, error } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: switching, error: switchError } = useSwitchChain();

  if (!isConnected && IS_LOCAL) {
    // Local mock: one button per Hardhat test account, no wallet extension involved.
    return (
      <div className="flex flex-col items-end gap-1">
        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-slate-400 md:inline">Play as</span>
          {connectors.map((c) => (
            <button
              key={c.uid}
              className={`btn py-1.5 ${c.id === "dev-a" ? "btn-primary" : "btn-secondary"}`}
              disabled={isPending}
              onClick={() => connect({ connector: c, chainId: appChain.id })}
            >
              {c.name}
            </button>
          ))}
        </div>
        {error && <span className="text-xs text-rose-300">{readableError(error)}</span>}
      </div>
    );
  }

  if (!isConnected) {
    const connector = connectors[0];
    return (
      <div className="flex flex-col items-end gap-1">
        <button
          className="btn btn-primary py-1.5"
          disabled={!connector || isPending}
          onClick={() => connector && connect({ connector, chainId: appChain.id })}
        >
          {isPending ? "Connecting…" : "Connect wallet"}
        </button>
        {error && <span className="text-xs text-rose-300">{readableError(error)}</span>}
      </div>
    );
  }

  const wrongChain = chainId !== appChain.id;
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        {wrongChain && (
          <button
            className="btn btn-primary py-1.5"
            disabled={switching}
            onClick={() => switchChain({ chainId: appChain.id })}
          >
            {switching ? "Switching…" : `Switch to ${appChain.name}`}
          </button>
        )}
        <span className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono text-sm text-sky-200" title={address}>
          {IS_LOCAL && connector ? `${connector.name} · ` : ""}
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

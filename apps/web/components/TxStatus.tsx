"use client";

import type { TxState } from "@/lib/useContractTx";

const EXPLORER = "https://sepolia.etherscan.io/tx/";

export function TxStatus({ state, preparingText }: { state: TxState; preparingText?: string }) {
  if (state.phase === "idle") return null;
  const link =
    "hash" in state && state.hash ? (
      <a className="underline hover:text-white" href={EXPLORER + state.hash} target="_blank" rel="noreferrer">
        view tx
      </a>
    ) : null;
  const tone =
    state.phase === "error"
      ? "border-rose-800 bg-rose-950/60 text-rose-200"
      : state.phase === "confirmed"
        ? "border-emerald-800 bg-emerald-950/60 text-emerald-200"
        : "border-slate-700 bg-slate-900 text-slate-300";
  const text =
    state.phase === "preparing"
      ? (preparingText ?? `${state.label}: preparing…`)
      : state.phase === "wallet"
        ? `${state.label}: confirm in your wallet…`
        : state.phase === "confirming"
          ? `${state.label}: waiting for confirmation…`
          : state.phase === "confirmed"
            ? `${state.label}: confirmed.`
            : `${state.label} failed: ${state.message}`;
  return (
    <p role="status" className={`mt-2 rounded border px-3 py-2 text-sm ${tone}`}>
      {text} {link}
    </p>
  );
}

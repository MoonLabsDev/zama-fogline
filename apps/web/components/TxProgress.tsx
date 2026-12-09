"use client";

import type { TxState } from "@/lib/useContractTx";

const STAGE: Partial<Record<TxState["phase"], number>> = { preparing: 0.2, checking: 0.4, wallet: 0.6, confirming: 0.85, confirmed: 1 };

/** Busy label of an action button for the current transaction phase. */
export function txBusyLabel(state: TxState, idle: string, preparing = "Preparing…"): string {
  switch (state.phase) {
    case "preparing":
      return preparing;
    case "checking":
      return "Checking…";
    case "wallet":
      return "Confirm in wallet";
    case "confirming":
      return "Waiting for block…";
    default:
      return idle;
  }
}

/** Small progress ring for action buttons; renders nothing while idle or after an error. */
export function TxProgress({ state, size = 18 }: { state: TxState; size?: number }) {
  const p = STAGE[state.phase];
  if (p === undefined || state.phase === "confirmed") return null;
  const r = 9;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className="-rotate-90" aria-hidden>
      <circle cx="12" cy="12" r={r} stroke="currentColor" strokeOpacity=".25" strokeWidth="3" fill="none" />
      <circle cx="12" cy="12" r={r} stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - p)} style={{ transition: "stroke-dashoffset .4s" }} />
    </svg>
  );
}

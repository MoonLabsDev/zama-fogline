"use client";

import { useSyncExternalStore } from "react";
import type { Hex } from "viem";

/*
 * App-wide state for the transaction dialog and the toasts. useContractTx publishes here, the
 * single <TxOverlay /> in the layout renders it, so pages only call run().
 */

export type TxStep = { title: string; detail: string };

export const STEP_ENCRYPT: TxStep = { title: "Encrypt your army", detail: "FHE encryption runs in this browser" };
export const STEP_CHECK: TxStep = { title: "Check the transaction", detail: "Simulated against the contract first" };
export const STEP_WALLET: TxStep = { title: "Confirm in your wallet", detail: "Approve the request in your wallet" };
export const STEP_BLOCK: TxStep = { title: "Waiting for Sepolia", detail: "Usually 12–30 seconds per block" };

export type ActiveTx = {
  id: number;
  title: string;
  steps: TxStep[];
  /** index into steps; steps.length means done */
  step: number;
  hash?: Hex;
  error?: string;
  doneTitle: string;
  doneDetail: string;
};

export type Toast = { id: number; kind: "ok" | "info" | "error"; title: string; text?: string; hash?: Hex; href?: string };

type State = { active: ActiveTx | null; toasts: Toast[] };

let state: State = { active: null, toasts: [] };
let nextId = 1;
const listeners = new Set<() => void>();
const emit = (next: State) => {
  state = next;
  listeners.forEach((l) => l());
};

export const txCenter = {
  start(tx: Omit<ActiveTx, "id" | "step">): number {
    const id = nextId++;
    emit({ ...state, active: { ...tx, id, step: 0 } });
    return id;
  },
  update(id: number, patch: Partial<ActiveTx>) {
    if (state.active?.id !== id) return;
    emit({ ...state, active: { ...state.active, ...patch } });
  },
  close(id?: number) {
    if (id !== undefined && state.active?.id !== id) return;
    emit({ ...state, active: null });
  },
  toast(t: Omit<Toast, "id">, ms = 6000) {
    const id = nextId++;
    emit({ ...state, toasts: [...state.toasts, { ...t, id }].slice(-4) });
    if (ms > 0) setTimeout(() => txCenter.dismiss(id), ms);
    return id;
  },
  dismiss(id: number) {
    emit({ ...state, toasts: state.toasts.filter((t) => t.id !== id) });
  },
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const SERVER: State = { active: null, toasts: [] };

export function useTxCenter(): State {
  return useSyncExternalStore(subscribe, () => state, () => SERVER);
}

"use client";

import { useCallback, useState } from "react";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import type { Abi, ContractFunctionArgs, ContractFunctionName, Hex, TransactionReceipt } from "viem";
import { appChain } from "./chain";
import { FOGLINE_ADDRESS, foglineDuelsAbi } from "./contract";
import { readableError } from "./errors";
import { STEP_BLOCK, STEP_CHECK, STEP_ENCRYPT, STEP_WALLET, txCenter } from "./txCenter";

type FoglineAbi = typeof foglineDuelsAbi;
type WriteName = ContractFunctionName<FoglineAbi, "nonpayable">;

export type TxState =
  | { phase: "idle" }
  | { phase: "preparing"; label: string }
  | { phase: "checking"; label: string }
  | { phase: "wallet"; label: string }
  | { phase: "confirming"; label: string; hash: Hex }
  | { phase: "confirmed"; label: string; hash: Hex }
  | { phase: "error"; label: string; message: string; hash?: Hex };

export type TxOptions = {
  /** dialog heading, e.g. "Sealing your army" (default: the label) */
  title?: string;
  /** the lazy args encrypt in the browser: adds the "Encrypt" step */
  encrypt?: boolean;
  /** toast after confirmation */
  doneTitle?: string;
  doneDetail?: string;
};

/** How long the finished dialog stays up before it turns into a toast. */
const DONE_MS = 1400;

/**
 * Simulates, sends and awaits one FoglineDuels write, tracking a readable state for the button and
 * driving the app-wide step dialog and toasts (lib/txCenter). Simulation first, so custom revert
 * errors surface by name before the wallet opens.
 */
export function useContractTx() {
  const { address } = useAccount();
  const client = usePublicClient({ chainId: appChain.id });
  const { writeContractAsync } = useWriteContract();
  const [state, setState] = useState<TxState>({ phase: "idle" });

  const run = useCallback(
    async <N extends WriteName>(
      label: string,
      functionName: N,
      args:
        | ContractFunctionArgs<FoglineAbi, "nonpayable", N>
        | (() => Promise<ContractFunctionArgs<FoglineAbi, "nonpayable", N>>),
      opts: TxOptions = {},
    ): Promise<TransactionReceipt | null> => {
      const steps = [...(opts.encrypt ? [STEP_ENCRYPT] : []), STEP_CHECK, STEP_WALLET, STEP_BLOCK];
      const at = (s: typeof STEP_CHECK) => steps.indexOf(s);
      const doneTitle = opts.doneTitle ?? `${label}: confirmed`;
      const tx = txCenter.start({ title: opts.title ?? label, steps, doneTitle, doneDetail: opts.doneDetail ?? "" });
      let hash: Hex | undefined;
      try {
        if (!address || !client) throw new Error(`Connect a wallet on ${appChain.name} first.`);
        if (!FOGLINE_ADDRESS) throw new Error("NEXT_PUBLIC_FOGLINE_ADDRESS is not configured.");
        setState({ phase: "preparing", label });
        // Lazy args let slow preparation (e.g. FHE encryption) show as its own step.
        const resolved = typeof args === "function" ? await (args as () => Promise<unknown>)() : args;
        setState({ phase: "checking", label });
        txCenter.update(tx, { step: at(STEP_CHECK) });
        const params = {
          address: FOGLINE_ADDRESS,
          abi: foglineDuelsAbi as Abi,
          functionName,
          args: resolved as readonly unknown[],
          account: address,
          chainId: appChain.id,
        };
        await client.simulateContract(params);
        setState({ phase: "wallet", label });
        txCenter.update(tx, { step: at(STEP_WALLET) });
        hash = await writeContractAsync(params);
        setState({ phase: "confirming", label, hash });
        txCenter.update(tx, { step: at(STEP_BLOCK), hash });
        const receipt = await client.waitForTransactionReceipt({ hash });
        if (receipt.status !== "success") throw new Error("Transaction reverted onchain.");
        setState({ phase: "confirmed", label, hash });
        txCenter.update(tx, { step: steps.length });
        setTimeout(() => {
          txCenter.close(tx);
          txCenter.toast({ kind: "ok", title: doneTitle, text: opts.doneDetail, hash });
        }, DONE_MS);
        return receipt;
      } catch (e) {
        const message = readableError(e);
        setState({ phase: "error", label, message, hash });
        txCenter.update(tx, { error: message, hash });
        return null;
      }
    },
    [address, client, writeContractAsync],
  );

  const reset = useCallback(() => setState({ phase: "idle" }), []);
  const busy =
    state.phase === "preparing" || state.phase === "checking" || state.phase === "wallet" || state.phase === "confirming";
  return { state, run, reset, busy };
}

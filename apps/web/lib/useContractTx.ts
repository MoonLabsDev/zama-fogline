"use client";

import { useCallback, useState } from "react";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import type { Abi, ContractFunctionArgs, ContractFunctionName, Hex, TransactionReceipt } from "viem";
import { appChain } from "./chain";
import { FOGLINE_ADDRESS, foglineDuelsAbi } from "./contract";
import { readableError } from "./errors";

type FoglineAbi = typeof foglineDuelsAbi;
type WriteName = ContractFunctionName<FoglineAbi, "nonpayable">;

export type TxState =
  | { phase: "idle" }
  | { phase: "preparing"; label: string }
  | { phase: "wallet"; label: string }
  | { phase: "confirming"; label: string; hash: Hex }
  | { phase: "confirmed"; label: string; hash: Hex }
  | { phase: "error"; label: string; message: string; hash?: Hex };

/**
 * Simulates, sends and awaits one FoglineDuels write, tracking a readable state.
 * Simulation first, so custom revert errors surface by name before the wallet opens.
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
    ): Promise<TransactionReceipt | null> => {
      let hash: Hex | undefined;
      try {
        if (!address || !client) throw new Error(`Connect a wallet on ${appChain.name} first.`);
        if (!FOGLINE_ADDRESS) throw new Error("NEXT_PUBLIC_FOGLINE_ADDRESS is not configured.");
        setState({ phase: "preparing", label });
        // Lazy args let slow preparation (e.g. FHE encryption) show as "preparing".
        const resolved = typeof args === "function" ? await (args as () => Promise<unknown>)() : args;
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
        hash = await writeContractAsync(params);
        setState({ phase: "confirming", label, hash });
        const receipt = await client.waitForTransactionReceipt({ hash });
        if (receipt.status !== "success") throw new Error("Transaction reverted onchain.");
        setState({ phase: "confirmed", label, hash });
        return receipt;
      } catch (e) {
        setState({ phase: "error", label, message: readableError(e), hash });
        return null;
      }
    },
    [address, client, writeContractAsync],
  );

  const reset = useCallback(() => setState({ phase: "idle" }), []);
  const busy = state.phase === "preparing" || state.phase === "wallet" || state.phase === "confirming";
  return { state, run, reset, busy };
}

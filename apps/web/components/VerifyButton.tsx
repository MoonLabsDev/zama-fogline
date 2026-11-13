"use client";

import { useState } from "react";
import type { BattleLog } from "@fogline/engine";
import { verifyDuel, type OnchainDuelResult } from "@/lib/verify";

function short(h: string) {
  return `${h.slice(0, 10)}…${h.slice(-8)}`;
}

export function VerifyButton({ onchain, apiLog }: { onchain: OnchainDuelResult; apiLog?: BattleLog | null }) {
  const [result, setResult] = useState<ReturnType<typeof verifyDuel> | null>(null);
  const [error, setError] = useState<string | null>(null);

  function run() {
    try {
      setError(null);
      setResult(verifyDuel(onchain));
    } catch (e) {
      setResult(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const apiMatches = apiLog ? apiLog.replayHash.toLowerCase() === onchain.replayHash.toLowerCase() : null;

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900 p-4">
      <button
        type="button"
        onClick={run}
        className="rounded-md bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500"
      >
        Verify this battle
      </button>
      <span className="ml-3 text-xs text-slate-500">Re-runs the engine in your browser from the onchain cleartexts.</span>
      {error && <p className="mt-3 text-sm text-rose-300">Verification failed to run: {error}</p>}
      {result?.ok && (
        <p className="mt-3 font-medium text-emerald-300">
          ✓ Verified — your browser re-simulated the battle and the hash matches the chain
        </p>
      )}
      {result && !result.ok && (
        <p className="mt-3 font-medium text-rose-300">✗ Mismatch — the local simulation does not match the chain.</p>
      )}
      {result && (
        <dl className="mt-2 space-y-1 font-mono text-xs text-slate-400">
          <div>
            <dt className="inline">Local hash: </dt>
            <dd className="inline" title={result.log.replayHash}>
              {short(result.log.replayHash)}
            </dd>
          </div>
          <div>
            <dt className="inline">Onchain hash: </dt>
            <dd className="inline" title={onchain.replayHash}>
              {short(onchain.replayHash)}
            </dd>
          </div>
          {!result.ok && (
            <div className="break-all text-slate-500">
              {result.log.replayHash} vs {onchain.replayHash}
            </div>
          )}
        </dl>
      )}
      {apiMatches !== null && (
        <p className={`mt-2 text-xs ${apiMatches ? "text-emerald-400" : "text-rose-300"}`}>
          Indexer log hash {apiMatches ? "matches" : "does NOT match"} the onchain hash.
        </p>
      )}
    </div>
  );
}

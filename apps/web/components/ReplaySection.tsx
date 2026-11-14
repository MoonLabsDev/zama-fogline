"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { BattleLog } from "@fogline/engine";
import { BattleSummary, Replay } from "@/components/Replay";
import { VerifyButton } from "@/components/VerifyButton";
import { chooseReplayLog } from "@/lib/replaySource";
import { verifyDuel, type OnchainDuelResult } from "@/lib/verify";

async function fetchApiLog(id: string): Promise<BattleLog | null> {
  try {
    const res = await fetch(`/api/duels/${id}/log`);
    if (!res.ok) return null;
    const body = await res.json();
    return (body.log ?? body) as BattleLog;
  } catch {
    return null;
  }
}

export function ReplaySection({ id, onchain, forfeit }: { id: string; onchain: OnchainDuelResult; forfeit: boolean }) {
  const apiQuery = useQuery({ queryKey: ["duel-log", id], queryFn: () => fetchApiLog(id), enabled: !forfeit });
  const { mapSeed, clearA, clearB, clearSeed, outcome, replayHash } = onchain;
  const local = useMemo(() => {
    if (forfeit) return null;
    try {
      return verifyDuel({ mapSeed, clearA, clearB, clearSeed, outcome, replayHash }).log;
    } catch {
      return null;
    }
  }, [forfeit, mapSeed, clearA, clearB, clearSeed, outcome, replayHash]);

  if (forfeit) {
    return (
      <section className="mt-8">
        <p className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-slate-200">
          Won by forfeit — the opponent did not place in time.
        </p>
      </section>
    );
  }

  if (apiQuery.isPending) return <p className="mt-8 text-slate-400">Loading replay…</p>;

  const apiLog = apiQuery.data ?? null;
  const { log, source, apiMismatch } = chooseReplayLog(apiLog, local, replayHash);
  const mismatchWarning = apiMismatch && (
    <p role="alert" className="rounded-lg border border-amber-600 bg-amber-950/40 px-4 py-3 text-sm text-amber-200">
      The indexer&apos;s log does not match the chain — showing the battle recomputed in your browser.
    </p>
  );
  if (!log) {
    return (
      <section className="mt-10 space-y-4">
        {mismatchWarning}
        <p className="text-rose-300">Could not build the replay for this duel.</p>
      </section>
    );
  }

  return (
    <section className="mt-10 space-y-4">
      <h2 className="panel-title text-xl">Battle replay</h2>
      {mismatchWarning}
      <BattleSummary log={log} />
      <Replay log={log} />
      <p className="text-xs text-slate-500">{source === "indexer" ? "Log from indexer" : "Log recomputed in your browser"}</p>
      <VerifyButton onchain={onchain} apiLog={apiLog} />
    </section>
  );
}

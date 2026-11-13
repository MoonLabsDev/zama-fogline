import type { BattleLog } from "@fogline/engine";

export type ReplaySource = "indexer" | "local" | "none";

export interface ReplayChoice {
  log: BattleLog | null;
  source: ReplaySource;
  /** True when the indexer returned a log whose hash differs from the chain's replayHash. */
  apiMismatch: boolean;
}

/**
 * Picks the log to replay. The indexer's log is used only when its replayHash equals the
 * onchain replayHash (case-insensitive); otherwise the log recomputed in the browser wins.
 */
export function chooseReplayLog(
  apiLog: BattleLog | null | undefined,
  local: BattleLog | null | undefined,
  onchainReplayHash: string,
): ReplayChoice {
  const apiMatches =
    !!apiLog && typeof apiLog.replayHash === "string" && apiLog.replayHash.toLowerCase() === onchainReplayHash.toLowerCase();
  if (apiMatches) return { log: apiLog, source: "indexer", apiMismatch: false };
  const apiMismatch = !!apiLog;
  if (local) return { log: local, source: "local", apiMismatch };
  return { log: null, source: "none", apiMismatch };
}

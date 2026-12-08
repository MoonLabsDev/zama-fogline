import type { BattleLog } from "@fogline/engine";

/** Collection the evm-indexer processor writes the Duel entity to. */
export const duelCollection = (chainId: number) => `ent_${chainId}_Duel`;
/** Leaderboard rows (Player entity). */
export const playerCollection = (chainId: number) => `ent_${chainId}_Player`;

/** A Duel entity document as the processor stores it (read-only for the resolver). */
export interface DuelRow {
  _id: string;
  status: string;
  handleA?: string;
  handleB?: string;
  handleSeed?: string;
}

/**
 * Resolver state per duel, kept apart from the entities: a processor replay drops and rebuilds
 * entity collections, and must not lose the retry state or the resolve tx.
 */
export interface ResolveJob {
  _id: string;
  /** Consecutive failed resolve attempts (cleared on success). */
  resolveAttempts?: number;
  /** Earliest time of the next resolve attempt (backoff). */
  nextAttemptAt?: Date;
  /** Message of the last failed resolve attempt. */
  lastError?: string;
  resolveTx?: string;
  updatedAt: Date;
}

export const JOBS = "resolve_jobs";
export const BATTLES = "battles";

export interface BattleDoc {
  _id: string;
  log: BattleLog;
  replayHash: string;
}

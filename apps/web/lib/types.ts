import type { BattleLog } from "@fogline/engine";

export type { BattleLog };

export type DuelStatus = "open" | "placing" | "sealed" | "resolved" | "cancelled";

/** A Duel entity document, written by the evm-indexer processor (`ent_<chainId>_Duel`). */
export interface DuelDoc {
  _id: string;
  playerA: string;
  playerB?: string | null;
  opponent: string;
  status: DuelStatus;
  mapSeed: string;
  deadline?: number | null;
  placedA: boolean;
  placedB: boolean;
  handleA?: string | null;
  handleB?: string | null;
  handleSeed?: string | null;
  outcome?: number | null;
  replayHash?: string | null;
  forfeit?: boolean | null;
  applied?: boolean | null;
  createdAt?: Date;
  updatedAt: Date;
}

/** Resolver worker state per duel (`resolve_jobs`). */
export interface ResolveJobDoc {
  _id: string;
  resolveTx?: string;
}

export interface BattleDoc {
  _id: string;
  log: BattleLog;
  replayHash: string;
}

export interface PlayerDoc {
  _id: string;
  points: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface DuelDto {
  id: string;
  playerA: string;
  playerB?: string;
  opponent: string;
  status: DuelStatus;
  mapSeed: string;
  deadline?: number;
  placedA: boolean;
  placedB: boolean;
  handles?: { a: string; b: string; seed: string };
  outcome?: number;
  replayHash?: string;
  forfeit?: boolean;
  resolveTx?: string;
  updatedAt: string;
}

export interface PlayerDto {
  address: string;
  points: number;
  wins: number;
  losses: number;
  draws: number;
}

import type { BattleLog } from "@fogline/engine";

export type { BattleLog };

export type DuelStatus = "open" | "placing" | "sealed" | "resolved" | "cancelled";

/** Shape of a document in the indexer duels collection. */
export interface DuelDoc {
  _id: string;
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
  applied?: boolean;
  resolveTx?: string;
  updatedAt: Date;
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

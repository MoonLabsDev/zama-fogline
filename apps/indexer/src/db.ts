import { MongoClient, type Db } from "mongodb";
import type { BattleLog } from "@fogline/engine";

export type DuelStatus = "open" | "placing" | "sealed" | "resolved" | "cancelled";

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
  /** Consecutive failed resolve attempts (cleared on success). */
  resolveAttempts?: number;
  /** Earliest time of the next resolve attempt (backoff). */
  nextAttemptAt?: Date;
  /** Message of the last failed resolve attempt. */
  lastError?: string;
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

export interface MetaDoc {
  _id: string;
  block: string;
}

export async function connectDb(url: string): Promise<Db> {
  const client = new MongoClient(url);
  await client.connect();
  const db = client.db(); // database name comes from the URL path
  await db.collection<DuelDoc>("duels").createIndex({ status: 1 });
  await db.collection<DuelDoc>("duels").createIndex({ playerA: 1 });
  await db.collection<DuelDoc>("duels").createIndex({ playerB: 1 });
  await db.collection<PlayerDoc>("players").createIndex({ points: -1 });
  return db;
}

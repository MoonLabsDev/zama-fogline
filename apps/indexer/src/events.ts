import type { Log } from "viem";
import type { Outcome } from "@fogline/engine";
import type { DuelDoc, DuelStatus } from "./db";

export type DecodedFoglineLog = Log & {
  eventName: string;
  args: Record<string, any>;
};

/** Pure mapping from a decoded event to a duel update; null means the event is ignored. */
export function eventToUpdate(
  log: DecodedFoglineLog,
  current?: DuelDoc,
): { duelId: string; set: Partial<DuelDoc> } | null {
  const a = log.args;
  const duelId = String(a.id);
  switch (log.eventName) {
    case "DuelCreated":
      return {
        duelId,
        set: {
          status: "open",
          playerA: String(a.playerA).toLowerCase(),
          opponent: String(a.opponent).toLowerCase(),
          mapSeed: String(a.mapSeed),
          placedA: false,
          placedB: false,
        },
      };
    case "DuelJoined":
      return {
        duelId,
        set: { status: "placing", playerB: String(a.playerB).toLowerCase(), deadline: Number(a.deadline) },
      };
    case "PlacementSubmitted": {
      if (!current?.playerA) return null; // never guess the side
      const isA = String(a.player).toLowerCase() === current.playerA.toLowerCase();
      return { duelId, set: isA ? { placedA: true } : { placedB: true } };
    }
    case "DuelSealed":
      return {
        duelId,
        set: { status: "sealed", handles: { a: a.placementA, b: a.placementB, seed: a.battleSeed } },
      };
    case "DuelResolved":
      return {
        duelId,
        set: { status: "resolved", outcome: Number(a.outcome), replayHash: a.replayHash, forfeit: Boolean(a.forfeit) },
      };
    case "DuelCancelled":
      return { duelId, set: { status: "cancelled" } };
    default:
      return null; // ResolverChanged and unknown events
  }
}

export function playerDeltas(
  duel: Pick<DuelDoc, "playerA" | "playerB">,
  outcome: Outcome,
): { address: string; points: number; win: 0 | 1; loss: 0 | 1; draw: 0 | 1 }[] {
  if (!duel.playerA || !duel.playerB) throw new Error("playerDeltas: duel is missing playerA or playerB");
  if (outcome !== 1 && outcome !== 2 && outcome !== 3) throw new Error(`playerDeltas: invalid outcome ${String(outcome)}`);
  const pa = duel.playerA.toLowerCase();
  const pb = duel.playerB.toLowerCase();
  if (outcome === 3) {
    return [
      { address: pa, points: 1, win: 0, loss: 0, draw: 1 },
      { address: pb, points: 1, win: 0, loss: 0, draw: 1 },
    ];
  }
  const aWon = outcome === 1;
  return [
    { address: pa, points: aWon ? 3 : 0, win: aWon ? 1 : 0, loss: aWon ? 0 : 1, draw: 0 },
    { address: pb, points: aWon ? 0 : 3, win: aWon ? 0 : 1, loss: aWon ? 1 : 0, draw: 0 },
  ];
}

const STATUSES: (DuelStatus | undefined)[] = [undefined, "open", "placing", "sealed", "resolved", "cancelled"];
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

/** Onchain Duel struct as returned by getDuel (only the fields the indexer mirrors). */
export interface ChainDuel {
  playerA: string;
  playerB: string;
  status: number;
  mapSeed: bigint;
  deadline: bigint;
  placedA: boolean;
  placedB: boolean;
  placementA: string;
  placementB: string;
  battleSeed: string;
  outcome: number;
  replayHash: string;
  forfeit: boolean;
}

/** Pure mapping from onchain state (Status 0..5) to a duel doc, used to backfill unknown duels. */
export function chainDuelToDoc(id: string, d: ChainDuel, opponent: string): DuelDoc {
  const status = STATUSES[Number(d.status)];
  if (!status) throw new Error(`chainDuelToDoc: duel ${id} does not exist onchain`);
  const doc: DuelDoc = {
    _id: id,
    playerA: d.playerA.toLowerCase(),
    opponent: opponent.toLowerCase(),
    status,
    mapSeed: d.mapSeed.toString(),
    placedA: d.placedA,
    placedB: d.placedB,
    updatedAt: new Date(),
  };
  if (d.playerB.toLowerCase() !== ZERO_ADDRESS) doc.playerB = d.playerB.toLowerCase();
  if (d.deadline > 0n) doc.deadline = Number(d.deadline);
  if (status === "sealed" || status === "resolved") {
    doc.handles = { a: d.placementA, b: d.placementB, seed: d.battleSeed };
  }
  if (status === "resolved") {
    doc.outcome = Number(d.outcome);
    doc.replayHash = d.replayHash;
    doc.forfeit = d.forfeit;
  }
  return doc;
}

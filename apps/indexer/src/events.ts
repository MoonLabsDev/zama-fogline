import type { Log } from "viem";
import type { Outcome } from "@fogline/engine";
import type { DuelDoc } from "./db";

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
      const isA = String(a.player).toLowerCase() === current?.playerA?.toLowerCase();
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
  const pa = duel.playerA.toLowerCase();
  const pb = (duel.playerB ?? "").toLowerCase();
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

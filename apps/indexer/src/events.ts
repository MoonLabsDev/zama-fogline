import type { Outcome } from "@fogline/engine";

export type DuelStatus = "open" | "placing" | "sealed" | "resolved" | "cancelled";

/** The fields of a Duel entity that events change (plain values, no entity class). */
export interface DuelFields {
  playerA: string;
  playerB?: string;
  opponent: string;
  status: DuelStatus;
  mapSeed: string;
  deadline?: number;
  placedA: boolean;
  placedB: boolean;
  handleA?: string;
  handleB?: string;
  handleSeed?: string;
  outcome?: number;
  replayHash?: string;
  forfeit?: boolean;
}

export type DuelEventName =
  | "DuelCreated"
  | "DuelJoined"
  | "PlacementSubmitted"
  | "DuelSealed"
  | "DuelResolved"
  | "DuelCancelled";

/**
 * Pure mapping from one contract event to the duel fields it sets. Null means nothing changes
 * (a placement of a duel that is not known yet: the side can't be told, so it is never guessed).
 */
export function eventToUpdate(
  eventName: DuelEventName,
  a: Record<string, any>,
  current?: Pick<DuelFields, "playerA">,
): Partial<DuelFields> | null {
  switch (eventName) {
    case "DuelCreated":
      return {
        status: "open",
        playerA: String(a.playerA).toLowerCase(),
        opponent: String(a.opponent).toLowerCase(),
        mapSeed: String(a.mapSeed),
        placedA: false,
        placedB: false,
      };
    case "DuelJoined":
      return { status: "placing", playerB: String(a.playerB).toLowerCase(), deadline: Number(a.deadline) };
    case "PlacementSubmitted": {
      if (!current?.playerA) return null;
      const isA = String(a.player).toLowerCase() === current.playerA.toLowerCase();
      return isA ? { placedA: true } : { placedB: true };
    }
    case "DuelSealed":
      return { status: "sealed", handleA: a.placementA, handleB: a.placementB, handleSeed: a.battleSeed };
    case "DuelResolved":
      return { status: "resolved", outcome: Number(a.outcome), replayHash: a.replayHash, forfeit: Boolean(a.forfeit) };
    case "DuelCancelled":
      return { status: "cancelled" };
  }
}

export function playerDeltas(
  duel: Pick<DuelFields, "playerA" | "playerB">,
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

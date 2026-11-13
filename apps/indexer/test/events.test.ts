import { describe, expect, it } from "vitest";
import { eventToUpdate, playerDeltas, type DecodedFoglineLog } from "../src/events";
import type { DuelDoc } from "../src/db";

const A = "0xAAaaAAaaAAaaAAaaAAaaAAaaAAaaAAaaAAaaAAaa" as const;
const B = "0xBBbbBBbbBBbbBBbbBBbbBBbbBBbbBBbbBBbbBBbb" as const;
const H1 = `0x${"11".repeat(32)}` as const;
const H2 = `0x${"22".repeat(32)}` as const;
const H3 = `0x${"33".repeat(32)}` as const;

const log = (eventName: string, args: Record<string, unknown>) =>
  ({ eventName, args, blockNumber: 1n, logIndex: 0 }) as unknown as DecodedFoglineLog;

const duel: DuelDoc = {
  _id: "7",
  playerA: A.toLowerCase(),
  playerB: B.toLowerCase(),
  opponent: B.toLowerCase(),
  status: "placing",
  mapSeed: "5",
  placedA: false,
  placedB: false,
  updatedAt: new Date(0),
};

describe("eventToUpdate", () => {
  it("DuelCreated", () => {
    expect(
      eventToUpdate(log("DuelCreated", { id: 7n, playerA: A, opponent: B, mapSeed: 18446744073709551615n })),
    ).toEqual({
      duelId: "7",
      set: {
        status: "open",
        playerA: A.toLowerCase(),
        opponent: B.toLowerCase(),
        mapSeed: "18446744073709551615",
        placedA: false,
        placedB: false,
      },
    });
  });
  it("DuelJoined", () => {
    expect(eventToUpdate(log("DuelJoined", { id: 7n, playerB: B, deadline: 1700000000n }))).toEqual({
      duelId: "7",
      set: { status: "placing", playerB: B.toLowerCase(), deadline: 1700000000 },
    });
  });
  it("PlacementSubmitted sets placedA or placedB", () => {
    expect(eventToUpdate(log("PlacementSubmitted", { id: 7n, player: A }), duel)?.set).toEqual({ placedA: true });
    expect(eventToUpdate(log("PlacementSubmitted", { id: 7n, player: B }), duel)?.set).toEqual({ placedB: true });
  });
  it("DuelSealed", () => {
    expect(
      eventToUpdate(log("DuelSealed", { id: 7n, placementA: H1, placementB: H2, battleSeed: H3 })),
    ).toEqual({ duelId: "7", set: { status: "sealed", handles: { a: H1, b: H2, seed: H3 } } });
  });
  it("DuelResolved", () => {
    expect(eventToUpdate(log("DuelResolved", { id: 7n, outcome: 2, replayHash: H1, forfeit: true }))).toEqual({
      duelId: "7",
      set: { status: "resolved", outcome: 2, replayHash: H1, forfeit: true },
    });
  });
  it("DuelCancelled", () => {
    expect(eventToUpdate(log("DuelCancelled", { id: 7n }))).toEqual({ duelId: "7", set: { status: "cancelled" } });
  });
  it("ResolverChanged is ignored", () => {
    expect(eventToUpdate(log("ResolverChanged", { resolver: A }))).toBeNull();
  });
});

describe("playerDeltas", () => {
  it("A wins", () => {
    expect(playerDeltas(duel, 1)).toEqual([
      { address: A.toLowerCase(), points: 3, win: 1, loss: 0, draw: 0 },
      { address: B.toLowerCase(), points: 0, win: 0, loss: 1, draw: 0 },
    ]);
  });
  it("B wins", () => {
    expect(playerDeltas(duel, 2)).toEqual([
      { address: A.toLowerCase(), points: 0, win: 0, loss: 1, draw: 0 },
      { address: B.toLowerCase(), points: 3, win: 1, loss: 0, draw: 0 },
    ]);
  });
  it("draw", () => {
    expect(playerDeltas(duel, 3)).toEqual([
      { address: A.toLowerCase(), points: 1, win: 0, loss: 0, draw: 1 },
      { address: B.toLowerCase(), points: 1, win: 0, loss: 0, draw: 1 },
    ]);
  });
});

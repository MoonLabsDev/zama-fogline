import { describe, expect, it } from "vitest";
import { eventToUpdate, playerDeltas } from "../src/events";

const A = "0xAAaaAAaaAAaaAAaaAAaaAAaaAAaaAAaaAAaaAAaa" as const;
const B = "0xBBbbBBbbBBbbBBbbBBbbBBbbBBbbBBbbBBbbBBbb" as const;
const H1 = `0x${"11".repeat(32)}` as const;
const H2 = `0x${"22".repeat(32)}` as const;
const H3 = `0x${"33".repeat(32)}` as const;
const duel = { playerA: A.toLowerCase(), playerB: B.toLowerCase() };

describe("eventToUpdate", () => {
  it("DuelCreated", () => {
    expect(eventToUpdate("DuelCreated", { id: 7n, playerA: A, opponent: B, mapSeed: 18446744073709551615n })).toEqual({
      status: "open",
      playerA: A.toLowerCase(),
      opponent: B.toLowerCase(),
      mapSeed: "18446744073709551615",
      placedA: false,
      placedB: false,
    });
  });
  it("DuelJoined", () => {
    expect(eventToUpdate("DuelJoined", { id: 7n, playerB: B, deadline: 1234n })).toEqual({
      status: "placing",
      playerB: B.toLowerCase(),
      deadline: 1234,
    });
  });
  it("PlacementSubmitted sets placedA or placedB", () => {
    expect(eventToUpdate("PlacementSubmitted", { id: 7n, player: A }, duel)).toEqual({ placedA: true });
    expect(eventToUpdate("PlacementSubmitted", { id: 7n, player: B }, duel)).toEqual({ placedB: true });
  });
  it("PlacementSubmitted without a known duel is ignored", () => {
    expect(eventToUpdate("PlacementSubmitted", { id: 7n, player: A })).toBeNull();
  });
  it("DuelSealed", () => {
    expect(eventToUpdate("DuelSealed", { id: 7n, placementA: H1, placementB: H2, battleSeed: H3 })).toEqual({
      status: "sealed",
      handleA: H1,
      handleB: H2,
      handleSeed: H3,
    });
  });
  it("DuelResolved", () => {
    expect(eventToUpdate("DuelResolved", { id: 7n, outcome: 2n, replayHash: H1, forfeit: true })).toEqual({
      status: "resolved",
      outcome: 2,
      replayHash: H1,
      forfeit: true,
    });
  });
  it("DuelCancelled", () => {
    expect(eventToUpdate("DuelCancelled", { id: 7n })).toEqual({ status: "cancelled" });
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
  it("rejects outcome 0 and incomplete duels", () => {
    expect(() => playerDeltas(duel, 0 as never)).toThrow();
    expect(() => playerDeltas({ playerA: "", playerB: B }, 1)).toThrow();
    expect(() => playerDeltas({ playerA: A }, 1)).toThrow();
  });
});

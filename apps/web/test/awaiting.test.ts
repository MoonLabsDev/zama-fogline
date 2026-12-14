import { describe, expect, it } from "vitest";
import { needsMyPlacement } from "../lib/awaiting";
import type { DuelDto } from "../lib/types";

const A = "0x1111111111111111111111111111111111111111";
const B = "0x2222222222222222222222222222222222222222";
const ZERO = "0x0000000000000000000000000000000000000000";
const NOW = 1_000_000;

function duel(over: Partial<DuelDto>): DuelDto {
  return {
    id: "1",
    playerA: A,
    opponent: ZERO,
    status: "open",
    mapSeed: "1",
    placedA: false,
    placedB: false,
    updatedAt: "",
    ...over,
  };
}

describe("needsMyPlacement", () => {
  it("player A can place while the duel is still open", () => {
    expect(needsMyPlacement(duel({}), A, NOW)).toBe(true);
  });

  it("player A is done once placed", () => {
    expect(needsMyPlacement(duel({ placedA: true }), A, NOW)).toBe(false);
  });

  it("player B must place after joining", () => {
    const d = duel({ status: "placing", playerB: B, deadline: NOW + 60 });
    expect(needsMyPlacement(d, B, NOW)).toBe(true);
    expect(needsMyPlacement({ ...d, placedB: true }, B, NOW)).toBe(false);
  });

  it("matches addresses case-insensitively", () => {
    expect(needsMyPlacement(duel({}), A.toUpperCase().replace("0X", "0x"), NOW)).toBe(true);
  });

  it("is false after the deadline, once sealed, without wallet, or for strangers", () => {
    expect(needsMyPlacement(duel({ status: "placing", playerB: B, deadline: NOW - 1 }), B, NOW)).toBe(false);
    expect(needsMyPlacement(duel({ status: "sealed", playerB: B }), A, NOW)).toBe(false);
    expect(needsMyPlacement(duel({}), undefined, NOW)).toBe(false);
    expect(needsMyPlacement(duel({}), B, NOW)).toBe(false);
  });
});

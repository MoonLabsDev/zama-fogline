import { describe, expect, it } from "vitest";
import { simulateBattle } from "@fogline/engine";
import { verifyDuel } from "../lib/verify";

const mapSeed = 12345n;
const battleSeed = 987654321n;
const placementA = 0x1234567;
const placementB = 0x7654321;

function onchain() {
  const log = simulateBattle({ mapSeed, battleSeed, placementA, placementB });
  return {
    log,
    args: {
      mapSeed,
      clearA: placementA,
      clearB: placementB,
      clearSeed: battleSeed,
      outcome: log.result.outcome as number,
      replayHash: log.replayHash,
    },
  };
}

describe("verifyDuel", () => {
  it("accepts matching onchain values", () => {
    const { args } = onchain();
    const r = verifyDuel(args);
    expect(r.ok).toBe(true);
    expect(r.log.replayHash).toBe(args.replayHash);
  });

  it("is case-insensitive on the hash", () => {
    const { args } = onchain();
    expect(verifyDuel({ ...args, replayHash: args.replayHash.toUpperCase().replace("0X", "0x") as `0x${string}` }).ok).toBe(true);
  });

  it("rejects a flipped replay hash", () => {
    const { args } = onchain();
    const flipped = (args.replayHash.slice(0, -1) + (args.replayHash.endsWith("0") ? "1" : "0")) as `0x${string}`;
    expect(verifyDuel({ ...args, replayHash: flipped }).ok).toBe(false);
  });

  it("rejects a wrong outcome", () => {
    const { args } = onchain();
    expect(verifyDuel({ ...args, outcome: args.outcome === 1 ? 2 : 1 }).ok).toBe(false);
  });
});

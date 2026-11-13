import { describe, expect, it } from "vitest";
import type { BattleLog } from "@fogline/engine";
import { chooseReplayLog } from "../lib/replaySource";

const HASH = `0x${"ab".repeat(32)}`;
const OTHER = `0x${"cd".repeat(32)}`;
const fakeLog = (replayHash: string, tag: string) => ({ replayHash, tag }) as unknown as BattleLog;

describe("chooseReplayLog", () => {
  it("uses the indexer log when its hash matches the chain (case-insensitive)", () => {
    const api = fakeLog(HASH.toUpperCase().replace("0X", "0x"), "api");
    const local = fakeLog(HASH, "local");
    expect(chooseReplayLog(api, local, HASH)).toEqual({ log: api, source: "indexer", apiMismatch: false });
  });

  it("falls back to the local log and flags a mismatch when the indexer hash differs", () => {
    const api = fakeLog(OTHER, "api");
    const local = fakeLog(HASH, "local");
    expect(chooseReplayLog(api, local, HASH)).toEqual({ log: local, source: "local", apiMismatch: true });
  });

  it("uses the local log without a warning when the indexer has no log", () => {
    const local = fakeLog(HASH, "local");
    expect(chooseReplayLog(null, local, HASH)).toEqual({ log: local, source: "local", apiMismatch: false });
  });

  it("never shows a mismatching indexer log, even without a local log", () => {
    expect(chooseReplayLog(fakeLog(OTHER, "api"), null, HASH)).toEqual({ log: null, source: "none", apiMismatch: true });
    expect(chooseReplayLog(undefined, undefined, HASH)).toEqual({ log: null, source: "none", apiMismatch: false });
  });
});

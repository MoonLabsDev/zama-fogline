import { describe, expect, it } from "vitest";
import { buildDuelFilter } from "../lib/filter";

const ZERO = "0x0000000000000000000000000000000000000000";
const ADDR = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";

describe("buildDuelFilter", () => {
  it("returns an empty filter without params", () => {
    expect(buildDuelFilter({ status: null, address: null })).toEqual({ ok: true, filter: {} });
  });

  it("open lobby excludes direct challenges", () => {
    expect(buildDuelFilter({ status: "open", address: null })).toEqual({
      ok: true,
      filter: { status: "open", opponent: ZERO },
    });
  });

  it("resolved lists every finished duel", () => {
    expect(buildDuelFilter({ status: "resolved", address: null })).toEqual({ ok: true, filter: { status: "resolved" } });
  });

  it("mine matches playerA, playerB and opponent with a lowercased address", () => {
    const a = ADDR.toLowerCase();
    expect(buildDuelFilter({ status: "mine", address: ADDR })).toEqual({
      ok: true,
      filter: { $or: [{ playerA: a }, { playerB: a }, { opponent: a }] },
    });
  });

  it("rejects a bad or missing address", () => {
    expect(buildDuelFilter({ status: "mine", address: "0x123" }).ok).toBe(false);
    expect(buildDuelFilter({ status: "mine", address: null }).ok).toBe(false);
  });

  it("rejects an unknown status", () => {
    expect(buildDuelFilter({ status: "bogus", address: null }).ok).toBe(false);
  });
});

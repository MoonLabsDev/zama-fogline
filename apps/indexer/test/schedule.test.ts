import { describe, expect, it } from "vitest";
import { BACKOFF_BASE_MS, BACKOFF_CAP_MS, backoffMs, dueDuels, failureFields, type ResolveCandidate } from "../src/schedule";

const H = { a: "0xa", b: "0xb", seed: "0xc" };
const now = new Date("2026-11-13T12:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms);

describe("backoffMs", () => {
  it("doubles from the base and stops at the cap", () => {
    expect(backoffMs(0)).toBe(0);
    expect(backoffMs(1)).toBe(BACKOFF_BASE_MS);
    expect(backoffMs(2)).toBe(2 * BACKOFF_BASE_MS);
    expect(backoffMs(3)).toBe(4 * BACKOFF_BASE_MS);
    expect(backoffMs(10)).toBe(BACKOFF_CAP_MS);
    expect(backoffMs(1000)).toBe(BACKOFF_CAP_MS);
  });
});

describe("dueDuels", () => {
  it("selects sealed duels with handles that were never tried or whose backoff elapsed", () => {
    const docs: ResolveCandidate[] = [
      { _id: "1", status: "sealed", handles: H },
      { _id: "2", status: "sealed", handles: H, nextAttemptAt: ago(1) },
      { _id: "3", status: "sealed", handles: H, nextAttemptAt: new Date(now.getTime() + 1000) },
      { _id: "4", status: "sealed" },
      { _id: "5", status: "resolved", handles: H },
      { _id: "6", status: "sealed", handles: H, nextAttemptAt: now },
    ];
    expect(dueDuels(docs, now).map((d) => d._id)).toEqual(["1", "2", "6"]);
  });

  it("orders never-tried first, then the longest overdue, then by numeric id", () => {
    const docs: ResolveCandidate[] = [
      { _id: "10", status: "sealed", handles: H, nextAttemptAt: ago(5_000) },
      { _id: "9", status: "sealed", handles: H },
      { _id: "11", status: "sealed", handles: H, nextAttemptAt: ago(60_000) },
      { _id: "2", status: "sealed", handles: H },
    ];
    expect(dueDuels(docs, now).map((d) => d._id)).toEqual(["2", "9", "11", "10"]);
  });

  it("accepts nextAttemptAt as a serialized date", () => {
    const docs = [{ _id: "1", status: "sealed", handles: H, nextAttemptAt: ago(1).toISOString() as unknown as Date }] as ResolveCandidate[];
    expect(dueDuels(docs, now)).toHaveLength(1);
  });
});

describe("failureFields", () => {
  it("counts attempts, schedules the next one and keeps the error message", () => {
    const first = failureFields(undefined, new Error("relayer timeout"), now);
    expect(first).toEqual({
      resolveAttempts: 1,
      nextAttemptAt: new Date(now.getTime() + BACKOFF_BASE_MS),
      lastError: "relayer timeout",
    });
    const later = failureFields(20, "insufficient funds", now);
    expect(later.resolveAttempts).toBe(21);
    expect(later.nextAttemptAt.getTime() - now.getTime()).toBe(BACKOFF_CAP_MS);
    expect(later.lastError).toBe("insufficient funds");
  });

  it("truncates very long errors", () => {
    expect(failureFields(0, new Error("x".repeat(2000)), now).lastError).toHaveLength(500);
  });
});

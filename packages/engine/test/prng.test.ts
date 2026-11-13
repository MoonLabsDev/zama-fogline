import { describe, it, expect } from "vitest";
import { Prng } from "../src/prng";

describe("Prng", () => {
  it("matches splitmix64 reference for seed 0", () => {
    expect(new Prng(0n).nextU64()).toBe(0xe220a8397b1dcdafn);
  });
  it("is deterministic", () => {
    const a = new Prng(42n), b = new Prng(42n);
    for (let i = 0; i < 100; i++) expect(a.nextU64()).toBe(b.nextU64());
  });
  it("nextInt stays in range", () => {
    const p = new Prng(7n);
    for (let i = 0; i < 500; i++) {
      const v = p.nextInt(3);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(3);
    }
  });
  it("nextBit returns 0 or 1", () => {
    const p = new Prng(9n);
    for (let i = 0; i < 50; i++) expect([0, 1]).toContain(p.nextBit());
  });
});

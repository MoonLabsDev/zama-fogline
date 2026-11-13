import { describe, it, expect } from "vitest";
import { encodePlacement, decodePlacement, toAbsolute } from "../src/encoding";
import type { Placement } from "../src/types";

const sample: Placement = {
  slots: [{ x: 0, row: 0 }, { x: 3, row: 1 }, { x: 7, row: 2 }, { x: 5, row: 3 }],
  troops: [2, 1, 0],
  hero: 4,
};

describe("placement encoding", () => {
  it("round-trips", () => {
    expect(decodePlacement(encodePlacement(sample))).toEqual(sample);
    expect(decodePlacement(BigInt(encodePlacement(sample)))).toEqual(sample);
  });
  it("is below 2^29", () => {
    expect(encodePlacement(sample)).toBeLessThan(2 ** 29);
  });
  it("uses the documented bit layout", () => {
    const v = encodePlacement(sample);
    expect(v & 0x1f).toBe(0);
    expect((v >> 5) & 0x1f).toBe(3 | (1 << 3));
    expect((v >> 20) & 0b11).toBe(2);
    expect((v >> 26) & 0b111).toBe(4);
  });
  it("normalises troop 3 to 0", () => {
    expect(decodePlacement(0b11 << 20).troops[0]).toBe(0);
  });
  it("normalises hero 5-7 to 0", () => {
    expect(decodePlacement(7 << 26).hero).toBe(0);
    expect(decodePlacement(5 << 26).hero).toBe(0);
  });
});

describe("toAbsolute", () => {
  it("maps both sides", () => {
    expect(toAbsolute("A", { x: 2, row: 0 })).toEqual({ x: 2, y: 0 });
    expect(toAbsolute("B", { x: 2, row: 0 })).toEqual({ x: 5, y: 7 });
    expect(toAbsolute("B", { x: 0, row: 3 })).toEqual({ x: 7, y: 4 });
  });
});

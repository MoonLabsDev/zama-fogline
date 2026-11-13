import { describe, expect, it } from "vitest";
import { decodePlacement, encodePlacement, generateMap, tileAt, toAbsolute, type Side } from "@fogline/engine";
import { absoluteToSlot, buildPlacement, isOwnHalf, placementBlocker } from "@/lib/placement";

describe("placement helpers", () => {
  for (const side of ["A", "B"] as Side[]) {
    it(`round-trips every own-half tile with toAbsolute for side ${side}`, () => {
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          if (!isOwnHalf(side, y)) continue;
          const slot = absoluteToSlot(side, x, y);
          expect(slot.x).toBeGreaterThanOrEqual(0);
          expect(slot.x).toBeLessThanOrEqual(7);
          expect(slot.row).toBeGreaterThanOrEqual(0);
          expect(slot.row).toBeLessThanOrEqual(3);
          expect(toAbsolute(side, slot)).toEqual({ x, y });
        }
      }
    });

    it(`round-trips every relative slot for side ${side}`, () => {
      for (let row = 0; row < 4; row++) {
        for (let x = 0; x < 8; x++) {
          const abs = toAbsolute(side, { x, row });
          expect(isOwnHalf(side, abs.y)).toBe(true);
          expect(absoluteToSlot(side, abs.x, abs.y)).toEqual({ x, row });
        }
      }
    });
  }

  it("A owns rows 0-3, B owns rows 4-7", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((y) => isOwnHalf("A", y))).toEqual([
      true, true, true, true, false, false, false, false,
    ]);
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((y) => isOwnHalf("B", y))).toEqual([
      false, false, false, false, true, true, true, true,
    ]);
  });

  it("mirrors B's x and row", () => {
    expect(absoluteToSlot("B", 0, 7)).toEqual({ x: 7, row: 0 });
    expect(absoluteToSlot("B", 6, 4)).toEqual({ x: 1, row: 3 });
    expect(absoluteToSlot("A", 6, 3)).toEqual({ x: 6, row: 3 });
  });

  it("rejects tiles outside the own half", () => {
    expect(() => absoluteToSlot("A", 0, 4)).toThrow();
    expect(() => absoluteToSlot("B", 0, 3)).toThrow();
  });
});

describe("placementBlocker", () => {
  const map = generateMap(123456789n);
  const land = (side: Side) => {
    const out: { x: number; y: number }[] = [];
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++)
        if (isOwnHalf(side, y) && tileAt(map, x, y) !== "water") out.push({ x, y });
    return out;
  };

  it("allows a free land tile in the own half", () => {
    const t = land("B")[0];
    expect(placementBlocker(map, "B", t, [null, null, null, null], 0)).toBeNull();
  });

  it("blocks the other half", () => {
    expect(placementBlocker(map, "A", { x: 0, y: 5 }, [null, null, null, null], 0)).toMatch(/own half/);
  });

  it("blocks duplicates but lets a slot stay on its own tile", () => {
    const t = land("A")[0];
    expect(placementBlocker(map, "A", t, [t, null, null, null], 1)).toMatch(/taken/);
    expect(placementBlocker(map, "A", t, [t, null, null, null], 0)).toBeNull();
  });

  it("blocks water", () => {
    let water: { x: number; y: number } | undefined;
    for (let seed = 1n; !water && seed < 500n; seed++) {
      const m = generateMap(seed);
      for (let i = 0; i < 32 && !water; i++) {
        if (m.tiles[i] === "water") water = { x: i % 8, y: Math.floor(i / 8) };
      }
      if (water) expect(placementBlocker(m, "A", water, [null, null, null, null], 0)).toMatch(/water/);
    }
    expect(water).toBeDefined();
  });
});

describe("buildPlacement", () => {
  it("returns null until all four slots are placed", () => {
    expect(buildPlacement("A", [{ x: 0, y: 0 }, null, null, null], [0, 1, 2], 0)).toBeNull();
  });

  it("encodes B's mirrored tiles so the engine decodes them back to the same absolute tiles", () => {
    const tiles = [
      { x: 0, y: 7 },
      { x: 3, y: 4 },
      { x: 7, y: 5 },
      { x: 5, y: 6 },
    ];
    const p = buildPlacement("B", tiles, [2, 1, 0], 4)!;
    const decoded = decodePlacement(encodePlacement(p));
    expect(decoded.troops).toEqual([2, 1, 0]);
    expect(decoded.hero).toBe(4);
    expect(decoded.slots.map((s) => toAbsolute("B", s))).toEqual(tiles);
  });

  it("keeps A's tiles as-is", () => {
    const tiles = [
      { x: 1, y: 0 },
      { x: 2, y: 3 },
      { x: 6, y: 1 },
      { x: 4, y: 2 },
    ];
    const p = buildPlacement("A", tiles, [0, 0, 1], 2)!;
    expect(p.slots).toEqual([
      { x: 1, row: 0 },
      { x: 2, row: 3 },
      { x: 6, row: 1 },
      { x: 4, row: 2 },
    ]);
  });
});

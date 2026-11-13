import { describe, it, expect } from "vitest";
import { generateMap, tileAt, moveCost } from "../src/map";
import { typeMultiplierQuarters, UNIT_STATS, HERO_NAMES } from "../src/rules";

describe("generateMap", () => {
  it("is deterministic", () => {
    expect(generateMap(42n)).toEqual(generateMap(42n));
  });
  it("is point-symmetric with limited water for seeds 1..50", () => {
    for (let s = 1n; s <= 50n; s++) {
      const m = generateMap(s);
      expect(m.tiles).toHaveLength(64);
      let water = 0;
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          expect(tileAt(m, x, y)).toBe(tileAt(m, 7 - x, 7 - y));
          if (tileAt(m, x, y) === "water") {
            expect(y === 3 || y === 4).toBe(false);
            if (y < 4) water++;
          }
        }
      expect(water).toBeLessThanOrEqual(3);
    }
  });
  it("move costs", () => {
    expect(moveCost("plains")).toBe(1);
    expect(moveCost("forest")).toBe(2);
    expect(moveCost("hill")).toBe(2);
    expect(moveCost("water")).toBe(Infinity);
  });
});

describe("rules", () => {
  it("type multipliers", () => {
    expect(typeMultiplierQuarters("spearman", "rider")).toBe(6);
    expect(typeMultiplierQuarters("spearman", "archer")).toBe(3);
    expect(typeMultiplierQuarters("hero", "rider")).toBe(4);
    expect(typeMultiplierQuarters("rider", "hero")).toBe(4);
    expect(typeMultiplierQuarters("archer", "archer")).toBe(4);
  });
  it("stats", () => {
    expect(UNIT_STATS.hero).toEqual({ hp: 14, atk: 4, def: 1, move: 3, range: 1 });
    expect(HERO_NAMES).toHaveLength(5);
  });
});

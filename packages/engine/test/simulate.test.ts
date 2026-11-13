import { describe, it, expect } from "vitest";
import { simulateBattle, computeReplayHash, type BattleLog } from "../src/simulate";
import { shortestStep } from "../src/pathfinding";
import type { Unit } from "../src/units";
import { encodePlacement } from "../src/encoding";
import { generateMap, tileAt, type GameMap, type Terrain } from "../src/map";
import { Prng } from "../src/prng";
import type { Placement } from "../src/types";

const P1 = encodePlacement({
  slots: [{ x: 1, row: 2 }, { x: 3, row: 2 }, { x: 5, row: 2 }, { x: 4, row: 1 }],
  troops: [0, 1, 2],
  hero: 1,
});

// Pinned on the first green run; guard cross-environment determinism.
// Brief vector: on map 42 both heroes stand on water (4,1), so it is a setup-only draw.
const GOLDEN_HASH = "0xc50493fe085668b5ce5e903e4f920295da339718092dcff1cd978106a9b74c4f";
const GOLDEN_RESULT = { outcome: 3, reason: "draw", hpA: 26, hpB: 26 };
// Extra vector on map 3 (no removals) that runs a full battle and exercises the PRNG.
const GOLDEN2_HASH = "0x9253cab58e68131c079d78801d432e9a71886692657a77a249bacb37e4ed5837";
const GOLDEN2_RESULT = { outcome: 2, reason: "hero", hpA: 0, hpB: 3 };
const GOLDEN2_ROUNDS = 13;

function withoutHash(log: BattleLog): Omit<BattleLog, "replayHash"> {
  const { replayHash: _ignored, ...rest } = log;
  return rest;
}

describe("simulateBattle", () => {
  it("is deterministic", () => {
    const input = { mapSeed: 42n, battleSeed: 7n, placementA: P1, placementB: P1 };
    const a = simulateBattle(input);
    const b = simulateBattle(input);
    expect(a).toEqual(b);
    expect(a.replayHash).toBe(b.replayHash);
    expect(a.replayHash).toBe(computeReplayHash(withoutHash(a)));
  });

  it("matches the golden vector", () => {
    const log = simulateBattle({ mapSeed: 42n, battleSeed: 7n, placementA: P1, placementB: P1 });
    expect(log.result).toEqual(GOLDEN_RESULT);
    expect(log.replayHash).toBe(GOLDEN_HASH);
  });

  it("matches the full-battle golden vector", () => {
    const log = simulateBattle({ mapSeed: 3n, battleSeed: 7n, placementA: P1, placementB: P1 });
    expect(log.setup).toEqual([]);
    expect(log.rounds.length).toBe(GOLDEN2_ROUNDS);
    expect(log.result).toEqual(GOLDEN2_RESULT);
    expect(log.replayHash).toBe(GOLDEN2_HASH);
  });

  it("terminates with a valid outcome for 200 random combos", () => {
    const rng = new Prng(12345n);
    for (let i = 0; i < 200; i++) {
      const input = {
        mapSeed: rng.nextU64(),
        battleSeed: rng.nextU64(),
        placementA: Number(rng.nextU64() & 0x1fffffffn),
        placementB: Number(rng.nextU64() & 0x1fffffffn),
      };
      const log = simulateBattle(input);
      expect(log.rounds.length).toBeLessThanOrEqual(20);
      expect([1, 2, 3]).toContain(log.result.outcome);
      const lastRound = log.rounds[log.rounds.length - 1];
      if (log.result.reason === "hero" && lastRound) {
        const last = lastRound.events[lastRound.events.length - 1];
        expect(last.type).toBe("death");
        const dead = log.units.find((u) => last.type === "death" && u.id === last.unit);
        expect(dead?.kind).toBe("hero");
      }
      if (log.result.reason === "hp" || (log.result.reason === "draw" && log.rounds.length > 0)) {
        expect(log.rounds.length).toBe(20);
      }
      expect(log.mapSeed).toBe(input.mapSeed.toString(10));
      expect(log.battleSeed).toBe(input.battleSeed.toString(10));
    }
  });
});

describe("setup removals", () => {
  // Find a map with water in A's half (rows 0..2); B's mirrored slot hits water too.
  function findWater(): { mapSeed: bigint; x: number; row: number; map: GameMap } {
    for (let s = 1n; s < 1000n; s++) {
      const map = generateMap(s);
      for (let y = 0; y < 3; y++)
        for (let x = 0; x < 8; x++) if (tileAt(map, x, y) === "water") return { mapSeed: s, x, row: y, map };
    }
    throw new Error("no water map found");
  }
  const w = findWater();
  const dry: { x: number; row: number }[] = [];
  for (let row = 0; row < 4; row++)
    for (let x = 0; x < 8; x++) if (tileAt(w.map, x, row) !== "water") dry.push({ x, row });

  const place = (slots: Placement["slots"], hero: Placement["hero"] = 0) =>
    encodePlacement({ slots, troops: [0, 1, 2], hero });
  const normal = place([dry[0], dry[1], dry[2], dry[3]]);

  it("removes a unit placed on water", () => {
    const pa = place([{ x: w.x, row: w.row }, dry[1], dry[2], dry[3]]);
    const log = simulateBattle({ mapSeed: w.mapSeed, battleSeed: 1n, placementA: pa, placementB: normal });
    expect(log.setup).toContainEqual({ type: "removed", unit: 0, reason: "water" });
    expect(log.units.find((u) => u.id === 0)).toBeUndefined();
  });

  it("removes the second of two slots on the same tile", () => {
    const pa = place([dry[0], dry[0], dry[2], dry[3]]);
    const log = simulateBattle({ mapSeed: w.mapSeed, battleSeed: 1n, placementA: pa, placementB: normal });
    expect(log.setup).toEqual([{ type: "removed", unit: 1, reason: "occupied" }]);
    expect(log.units.map((u) => u.id)).toEqual([0, 2, 3, 4, 5, 6, 7]);
  });

  it("A's hero removed → B wins", () => {
    const pa = place([dry[0], dry[1], dry[2], { x: w.x, row: w.row }]);
    const log = simulateBattle({ mapSeed: w.mapSeed, battleSeed: 1n, placementA: pa, placementB: normal });
    expect(log.result.outcome).toBe(2);
    expect(log.result.reason).toBe("hero");
    expect(log.rounds).toEqual([]);
  });

  it("both heroes removed → draw", () => {
    const p = place([dry[0], dry[1], dry[2], { x: w.x, row: w.row }]);
    const log = simulateBattle({ mapSeed: w.mapSeed, battleSeed: 1n, placementA: p, placementB: p });
    expect(log.setup).toContainEqual({ type: "removed", unit: 3, reason: "water" });
    expect(log.setup).toContainEqual({ type: "removed", unit: 7, reason: "water" });
    expect(log.result.outcome).toBe(3);
    expect(log.result.reason).toBe("draw");
    expect(log.rounds).toEqual([]);
  });

  it("applies hero overrides to initial units", () => {
    const log = simulateBattle({ mapSeed: 3n, battleSeed: 7n, placementA: P1, placementB: P1 });
    const bulwark = log.units.find((u) => u.id === 3)!;
    expect(bulwark).toMatchObject({ kind: "hero", hero: 1, hp: 20, maxHp: 20 });
  });
});

describe("unreachable enemies", () => {
  it("a hero sealed in by water never moves and the battle runs to round 20", () => {
    // Map 173: water at (1,0) and (0,1), so (0,0) (and mirrored (7,7)) has no open neighbour.
    const map = generateMap(173n);
    expect([tileAt(map, 1, 0), tileAt(map, 0, 1), tileAt(map, 0, 0)]).toEqual(["water", "water", "plains"]);
    // Melee-only troops; the Bulwark (range 1) sits in the sealed corner on both sides.
    const p = encodePlacement({
      slots: [{ x: 2, row: 2 }, { x: 4, row: 2 }, { x: 6, row: 2 }, { x: 0, row: 0 }],
      troops: [0, 1, 0],
      hero: 1,
    });
    const log = simulateBattle({ mapSeed: 173n, battleSeed: 1n, placementA: p, placementB: p });
    expect(log.setup).toEqual([]);
    const heroMoves = log.rounds.flatMap((r) => r.events).filter((e) => e.type === "move" && (e.unit === 3 || e.unit === 7));
    expect(heroMoves).toEqual([]);
    expect(log.rounds.length).toBe(20);
    expect(["hp", "draw"]).toContain(log.result.reason);
  });
});

describe("shortestStep", () => {
  const unit = (id: number, side: "A" | "B", x: number, y: number): Unit => ({
    id, side, kind: "spearman", x, y, hp: 10, maxHp: 10,
  });

  it("stays put when enclosed by water", () => {
    const tiles: Terrain[] = new Array<Terrain>(64).fill("plains");
    for (const [x, y] of [[2, 1], [1, 2], [3, 2], [2, 3]]) tiles[y * 8 + x] = "water";
    const map: GameMap = { width: 8, height: 8, tiles };
    const me = unit(0, "A", 2, 2);
    const enemy = unit(4, "B", 6, 6);
    expect(shortestStep(map, [me, enemy], me, 4)).toEqual({ x: 2, y: 2 });
  });

  it("moves toward the enemy up to its MOVE", () => {
    const map: GameMap = { width: 8, height: 8, tiles: new Array<Terrain>(64).fill("plains") };
    const me = unit(0, "A", 0, 0);
    const enemy = unit(4, "B", 0, 7);
    expect(shortestStep(map, [me, enemy], me, 2)).toEqual({ x: 0, y: 2 });
    expect(shortestStep(map, [me, enemy], me, 10)).toEqual({ x: 0, y: 6 });
  });
});

describe("computeReplayHash", () => {
  it("changes when any result field changes", () => {
    const log = withoutHash(simulateBattle({ mapSeed: 42n, battleSeed: 7n, placementA: P1, placementB: P1 }));
    const base = computeReplayHash(log);
    const variants = [
      { ...log.result, outcome: (log.result.outcome === 1 ? 2 : 1) as 1 | 2 },
      { ...log.result, reason: log.result.reason === "hp" ? ("hero" as const) : ("hp" as const) },
      { ...log.result, hpA: log.result.hpA + 1 },
      { ...log.result, hpB: log.result.hpB + 1 },
    ];
    for (const result of variants) expect(computeReplayHash({ ...log, result })).not.toBe(base);
  });
});

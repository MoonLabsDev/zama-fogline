import type { Terrain } from "./map";

export type UnitKind = "spearman" | "rider" | "archer" | "hero";

export interface UnitStats {
  hp: number;
  atk: number;
  def: number;
  move: number;
  range: number;
}

/** Base stats. Hero-specific overrides are applied by the simulation. */
export const UNIT_STATS: Record<UnitKind, UnitStats> = {
  spearman: { hp: 10, atk: 4, def: 1, move: 2, range: 1 },
  rider: { hp: 9, atk: 4, def: 0, move: 4, range: 1 },
  archer: { hp: 7, atk: 3, def: 0, move: 2, range: 2 },
  hero: { hp: 14, atk: 4, def: 1, move: 3, range: 1 },
};

export const HERO_NAMES = [
  "Standard-Bearer",
  "Bulwark",
  "Field Medic",
  "Storm Rider",
  "Falcon Eye",
] as const;

/** Defence bonus by terrain the defender stands on. */
export const TERRAIN_DEF_BONUS: Record<Terrain, number> = {
  plains: 0,
  forest: 1,
  hill: 0,
  water: 0,
};

/** Extra range for ranged units standing on a hill. */
export const HILL_RANGE_BONUS = 1;

const STRONG_VS: Partial<Record<UnitKind, UnitKind>> = {
  spearman: "rider",
  rider: "archer",
  archer: "spearman",
};

/** Damage multiplier in quarters: strong 6, weak 3, otherwise 4 (heroes neutral). */
export function typeMultiplierQuarters(attacker: UnitKind, defender: UnitKind): 3 | 4 | 6 {
  if (attacker === "hero" || defender === "hero") return 4;
  if (STRONG_VS[attacker] === defender) return 6;
  if (STRONG_VS[defender] === attacker) return 3;
  return 4;
}

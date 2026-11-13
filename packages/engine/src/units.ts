import { tileAt, type GameMap } from "./map";
import { HILL_RANGE_BONUS, TERRAIN_DEF_BONUS, UNIT_STATS, type UnitKind } from "./rules";
import type { HeroId, Side } from "./types";

/** Unit ids: A slots 0-3 -> 0-3, B slots 0-3 -> 4-7. Slot 3 is the hero. */
export interface Unit {
  id: number;
  side: Side;
  kind: UnitKind;
  hero?: HeroId;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
}

export const STANDARD_BEARER: HeroId = 0;
export const BULWARK: HeroId = 1;
export const FIELD_MEDIC: HeroId = 2;
export const STORM_RIDER: HeroId = 3;
export const FALCON_EYE: HeroId = 4;

export function isHero(u: Unit, hero: HeroId): boolean {
  return u.kind === "hero" && u.hero === hero;
}

export function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function maxHpOf(kind: UnitKind, hero?: HeroId): number {
  return kind === "hero" && hero === BULWARK ? 20 : UNIT_STATS[kind].hp;
}

/** MOVE for the given round (Storm Rider gets 6 in round 1). */
export function moveOf(u: Unit, round: number): number {
  if (isHero(u, STORM_RIDER) && round === 1) return 6;
  return UNIT_STATS[u.kind].move;
}

/** RANGE if the unit stood on (x, y): Falcon Eye 2; archers and Falcon Eye +1 on a hill. */
export function rangeAt(map: GameMap, u: Unit, x: number, y: number): number {
  const falcon = isHero(u, FALCON_EYE);
  let range = falcon ? 2 : UNIT_STATS[u.kind].range;
  if ((falcon || u.kind === "archer") && tileAt(map, x, y) === "hill") range += HILL_RANGE_BONUS;
  return range;
}

/** Full defence of a unit: base (Bulwark 2) + terrain + Standard-Bearer banner. */
export function defenceOf(map: GameMap, units: readonly Unit[], u: Unit): number {
  const base = isHero(u, BULWARK) ? 2 : UNIT_STATS[u.kind].def;
  const terrain = TERRAIN_DEF_BONUS[tileAt(map, u.x, u.y)];
  const banner = units.some(
    (o) => o !== u && o.hp > 0 && o.side === u.side && isHero(o, STANDARD_BEARER) && distance(o, u) === 1,
  )
    ? 1
    : 0;
  return base + terrain + banner;
}

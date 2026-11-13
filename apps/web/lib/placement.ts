import {
  tileAt,
  type GameMap,
  type HeroId,
  type Placement,
  type Side,
  type Slot,
  type TroopType,
} from "@fogline/engine";

/** True when absolute row `y` lies in `side`'s half (A: rows 0-3, B: rows 4-7). */
export function isOwnHalf(side: Side, y: number): boolean {
  return side === "A" ? y >= 0 && y <= 3 : y >= 4 && y <= 7;
}

/**
 * Converts an absolute tile in `side`'s own half to the relative slot the engine expects.
 * Inverse of the engine's `toAbsolute`: A uses (x, row = y); B is mirrored (7 - x, 7 - y).
 */
export function absoluteToSlot(side: Side, x: number, y: number): Slot {
  if (!Number.isInteger(x) || x < 0 || x > 7 || !isOwnHalf(side, y)) {
    throw new Error(`tile (${x}, ${y}) is not in side ${side}'s half`);
  }
  return side === "A" ? { x, row: y } : { x: 7 - x, row: 7 - y };
}

export type TilePos = { x: number; y: number };

/** Why a tile cannot take the selected slot, or null when it can. */
export function placementBlocker(
  map: GameMap,
  side: Side,
  tile: TilePos,
  occupied: readonly (TilePos | null)[],
  slotIndex: number,
): string | null {
  if (!isOwnHalf(side, tile.y)) return "Place units in your own half.";
  if (tileAt(map, tile.x, tile.y) === "water") return "Units cannot stand on water.";
  const taken = occupied.some(
    (p, i) => i !== slotIndex && p !== null && p.x === tile.x && p.y === tile.y,
  );
  return taken ? "That tile is already taken." : null;
}

/** Builds the engine placement from absolute tiles (slot 3 = hero), or null if incomplete. */
export function buildPlacement(
  side: Side,
  tiles: readonly (TilePos | null)[],
  troops: readonly [TroopType, TroopType, TroopType],
  hero: HeroId,
): Placement | null {
  if (tiles.length !== 4 || tiles.some((t) => t === null)) return null;
  const slots = tiles.map((t) => absoluteToSlot(side, t!.x, t!.y)) as Placement["slots"];
  return { slots, troops: [troops[0], troops[1], troops[2]], hero };
}

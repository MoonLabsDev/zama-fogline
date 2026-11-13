import { Prng } from "./prng";

export type Terrain = "plains" | "forest" | "hill" | "water";

export interface GameMap {
  width: 8;
  height: 8;
  /** Row-major, index = y * 8 + x. */
  tiles: Terrain[];
}

const SIZE = 8;
const MAX_WATER_PER_HALF = 3;

export function tileAt(map: GameMap, x: number, y: number): Terrain {
  return map.tiles[y * SIZE + x];
}

export function moveCost(t: Terrain): number {
  switch (t) {
    case "plains":
      return 1;
    case "forest":
    case "hill":
      return 2;
    case "water":
      return Infinity;
  }
}

export function generateMap(mapSeed: bigint): GameMap {
  const prng = new Prng(mapSeed);
  const tiles: Terrain[] = new Array<Terrain>(SIZE * SIZE).fill("plains");
  let water = 0;
  for (let y = 0; y < SIZE / 2; y++) {
    for (let x = 0; x < SIZE; x++) {
      const roll = prng.nextInt(100);
      let t: Terrain;
      if (roll < 60) t = "plains";
      else if (roll < 80) t = "forest";
      else if (roll < 92) t = "hill";
      else if (y < 3 && water < MAX_WATER_PER_HALF) {
        t = "water";
        water++;
      } else t = "plains";
      tiles[y * SIZE + x] = t;
    }
  }
  for (let y = SIZE / 2; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      tiles[y * SIZE + x] = tiles[(SIZE - 1 - y) * SIZE + (SIZE - 1 - x)];
    }
  }
  return { width: 8, height: 8, tiles };
}

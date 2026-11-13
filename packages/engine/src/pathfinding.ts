import { moveCost, tileAt, type GameMap } from "./map";
import { distance, rangeAt, type Unit } from "./units";

const SIZE = 8;
/** Neighbour order is fixed for determinism: up, left, right, down. */
const DIRS: readonly [number, number][] = [
  [0, -1],
  [-1, 0],
  [1, 0],
  [0, 1],
];

/**
 * Where `unit` moves this turn. Dijkstra from the unit over terrain `moveCost` (entering a tile
 * costs that tile's cost); tiles holding any other living unit are blocked. The goal is the
 * cheapest reachable tile from which an enemy is within range (ties: lowest index y*8+x). The
 * unit walks that path and stops at the furthest tile whose cumulative cost <= maxMove.
 * Returns its own tile when no goal is reachable or it cannot advance.
 */
export function shortestStep(
  map: GameMap,
  units: readonly Unit[],
  unit: Unit,
  maxMove: number,
): { x: number; y: number } {
  const stay = { x: unit.x, y: unit.y };
  const enemies = units.filter((u) => u.hp > 0 && u.side !== unit.side);
  if (enemies.length === 0) return stay;

  const blocked = new Array<boolean>(SIZE * SIZE).fill(false);
  for (const u of units) if (u !== unit && u.hp > 0) blocked[u.y * SIZE + u.x] = true;

  const dist = new Array<number>(SIZE * SIZE).fill(Infinity);
  const prev = new Array<number>(SIZE * SIZE).fill(-1);
  const done = new Array<boolean>(SIZE * SIZE).fill(false);
  const start = unit.y * SIZE + unit.x;
  dist[start] = 0;

  let goal = -1;
  for (;;) {
    // Pick the unvisited tile with the lowest cost; ties → lowest index.
    let cur = -1;
    for (let i = 0; i < SIZE * SIZE; i++) {
      if (!done[i] && dist[i] !== Infinity && (cur === -1 || dist[i] < dist[cur])) cur = i;
    }
    if (cur === -1) break;
    done[cur] = true;
    const cx = cur % SIZE;
    const cy = (cur - cx) / SIZE;
    // Tiles settle in (cost, index) order, so the first goal found is the tie-broken best.
    if (cur !== start) {
      const range = rangeAt(map, unit, cx, cy);
      if (enemies.some((e) => distance(e, { x: cx, y: cy }) <= range)) {
        goal = cur;
        break;
      }
    }
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) continue;
      const n = ny * SIZE + nx;
      if (blocked[n] || done[n]) continue;
      const nd = dist[cur] + moveCost(tileAt(map, nx, ny));
      if (nd < dist[n]) {
        dist[n] = nd;
        prev[n] = cur;
      }
    }
  }
  if (goal === -1) return stay;

  // Walk back from the goal to the furthest tile within maxMove.
  let t = goal;
  while (t !== start && dist[t] > maxMove) t = prev[t];
  return { x: t % SIZE, y: Math.floor(t / SIZE) };
}

import { canonicalJson, keccakHex } from "./canonical";
import { decodePlacement, toAbsolute } from "./encoding";
import { generateMap, tileAt, type GameMap } from "./map";
import { shortestStep } from "./pathfinding";
import { Prng } from "./prng";
import { UNIT_STATS, typeMultiplierQuarters, type UnitKind } from "./rules";
import type { Outcome, Side } from "./types";
import {
  BULWARK,
  FALCON_EYE,
  FIELD_MEDIC,
  defenceOf,
  distance,
  isHero,
  maxHpOf,
  moveOf,
  rangeAt,
  type Unit,
} from "./units";

export type { Unit } from "./units";

export type BattleEvent =
  | { type: "move"; unit: number; from: [number, number]; to: [number, number] }
  | { type: "attack"; unit: number; target: number; damage: number; targetHp: number }
  | { type: "heal"; unit: number; target: number; amount: number }
  | { type: "death"; unit: number }
  | { type: "removed"; unit: number; reason: "water" | "occupied" };

export type BattleReason = "hero" | "wipe" | "hp" | "draw";

export interface BattleResult {
  outcome: Outcome;
  reason: BattleReason;
  hpA: number;
  hpB: number;
}

export interface BattleRound {
  round: number;
  initiative: Side;
  events: BattleEvent[];
}

export interface BattleLog {
  version: 1;
  mapSeed: string;
  battleSeed: string;
  placementA: number;
  placementB: number;
  map: GameMap;
  units: Unit[];
  setup: BattleEvent[];
  rounds: BattleRound[];
  result: BattleResult;
  replayHash: `0x${string}`;
}

export interface BattleInput {
  mapSeed: bigint;
  battleSeed: bigint;
  placementA: number;
  placementB: number;
}

export const MAX_ROUNDS = 20;
const TROOP_KINDS: readonly UnitKind[] = ["spearman", "rider", "archer"];

export function computeReplayHash(log: Omit<BattleLog, "replayHash">): `0x${string}` {
  const { version, mapSeed, battleSeed, placementA, placementB, rounds, result } = log;
  return keccakHex(canonicalJson({ version, mapSeed, battleSeed, placementA, placementB, rounds, result }));
}

/** Places both sides (A slots 0..3, then B slots 0..3), removing units on water or taken tiles. */
function setupUnits(map: GameMap, placementA: number, placementB: number) {
  const units: Unit[] = [];
  const setup: BattleEvent[] = [];
  const sides: [Side, number][] = [
    ["A", placementA],
    ["B", placementB],
  ];
  for (const [side, value] of sides) {
    const p = decodePlacement(value);
    const taken = new Set<number>();
    for (let slot = 0; slot < 4; slot++) {
      const id = (side === "A" ? 0 : 4) + slot;
      const { x, y } = toAbsolute(side, p.slots[slot]);
      if (tileAt(map, x, y) === "water") {
        setup.push({ type: "removed", unit: id, reason: "water" });
        continue;
      }
      if (taken.has(y * 8 + x)) {
        setup.push({ type: "removed", unit: id, reason: "occupied" });
        continue;
      }
      taken.add(y * 8 + x);
      const kind = slot === 3 ? "hero" : TROOP_KINDS[p.troops[slot]];
      const unit: Unit = { id, side, kind, x, y, hp: 0, maxHp: 0 };
      if (kind === "hero") unit.hero = p.hero;
      unit.maxHp = unit.hp = maxHpOf(kind, unit.hero);
      units.push(unit);
    }
  }
  return { units, setup };
}

function totalHp(units: readonly Unit[], side: Side): number {
  return units.reduce((s, u) => (u.side === side && u.hp > 0 ? s + u.hp : s), 0);
}

function other(side: Side): Side {
  return side === "A" ? "B" : "A";
}

/** Winner by remaining HP (used after round 20). */
function byHp(units: readonly Unit[]): BattleResult {
  const hpA = totalHp(units, "A");
  const hpB = totalHp(units, "B");
  if (hpA === hpB) return { outcome: 3, reason: "draw", hpA, hpB };
  return { outcome: hpA > hpB ? 1 : 2, reason: "hp", hpA, hpB };
}

function loss(units: readonly Unit[], loser: Side, reason: BattleReason): BattleResult {
  return { outcome: loser === "A" ? 2 : 1, reason, hpA: totalHp(units, "A"), hpB: totalHp(units, "B") };
}

/** Win check run after every action: a dead hero, then an empty side. */
function checkEnd(units: readonly Unit[]): BattleResult | null {
  for (const side of ["A", "B"] as const) {
    if (!units.some((u) => u.side === side && u.kind === "hero" && u.hp > 0)) return loss(units, side, "hero");
  }
  for (const side of ["A", "B"] as const) {
    if (!units.some((u) => u.side === side && u.hp > 0)) return loss(units, side, "wipe");
  }
  return null;
}

/** Taunting Bulwark in range first, else lowest HP, ties → lowest id. */
function pickTarget(map: GameMap, units: readonly Unit[], unit: Unit): Unit | null {
  const range = rangeAt(map, unit, unit.x, unit.y);
  const inRange = units.filter((e) => e.hp > 0 && e.side !== unit.side && distance(e, unit) <= range);
  if (inRange.length === 0) return null;
  const bulwark = inRange.find((e) => isHero(e, BULWARK));
  if (bulwark) return bulwark;
  return inRange.reduce((best, e) => (e.hp < best.hp || (e.hp === best.hp && e.id < best.id) ? e : best));
}

function attack(map: GameMap, units: readonly Unit[], unit: Unit, target: Unit, prng: Prng, events: BattleEvent[]) {
  const mult = typeMultiplierQuarters(unit.kind, target.kind);
  const variance = prng.nextInt(3) - 1;
  const raw = Math.floor((UNIT_STATS[unit.kind].atk * mult) / 4) + variance - defenceOf(map, units, target);
  const damage = Math.max(1, raw);
  target.hp = Math.max(0, target.hp - damage);
  events.push({ type: "attack", unit: unit.id, target: target.id, damage, targetHp: target.hp });
  if (target.hp === 0) events.push({ type: "death", unit: target.id });
}

function act(map: GameMap, units: Unit[], unit: Unit, round: number, prng: Prng, events: BattleEvent[]) {
  let target = pickTarget(map, units, unit);
  if (!target) {
    const to = shortestStep(map, units, unit, moveOf(unit, round));
    if (to.x !== unit.x || to.y !== unit.y) {
      events.push({ type: "move", unit: unit.id, from: [unit.x, unit.y], to: [to.x, to.y] });
      unit.x = to.x;
      unit.y = to.y;
    }
    target = pickTarget(map, units, unit);
  }
  if (target) attack(map, units, unit, target, prng, events);
}

/** End of round: each living Field Medic heals herself and adjacent allies +1 (capped). */
function heal(units: readonly Unit[], events: BattleEvent[]) {
  for (const medic of units) {
    if (medic.hp <= 0 || !isHero(medic, FIELD_MEDIC)) continue;
    for (const ally of units) {
      if (ally.hp <= 0 || ally.side !== medic.side || distance(ally, medic) > 1) continue;
      const amount = Math.min(1, ally.maxHp - ally.hp);
      if (amount <= 0) continue;
      ally.hp += amount;
      events.push({ type: "heal", unit: medic.id, target: ally.id, amount });
    }
  }
}

/** Action order: Falcon Eyes (initiative side first), then initiative side by id, then the other. */
function actionOrder(units: readonly Unit[], initiative: Side): Unit[] {
  const sides = [initiative, other(initiative)];
  const alive = units.filter((u) => u.hp > 0);
  const falcons = sides.flatMap((s) => alive.filter((u) => u.side === s && isHero(u, FALCON_EYE)));
  const rest = sides.flatMap((s) => alive.filter((u) => u.side === s && !isHero(u, FALCON_EYE)));
  return [...falcons, ...rest];
}

function runBattle(map: GameMap, units: Unit[], prng: Prng): { rounds: BattleRound[]; result: BattleResult } {
  const rounds: BattleRound[] = [];
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    const initiative: Side = prng.nextBit() === 0 ? "A" : "B";
    const events: BattleEvent[] = [];
    rounds.push({ round, initiative, events });
    for (const unit of actionOrder(units, initiative)) {
      if (unit.hp <= 0) continue;
      act(map, units, unit, round, prng, events);
      const end = checkEnd(units);
      if (end) return { rounds, result: end };
    }
    heal(units, events);
  }
  return { rounds, result: byHp(units) };
}

export function simulateBattle(input: BattleInput): BattleLog {
  const map = generateMap(input.mapSeed);
  const { units, setup } = setupUnits(map, input.placementA, input.placementB);
  const initialUnits = units.map((u) => ({ ...u }));

  let rounds: BattleRound[] = [];
  let result: BattleResult;
  const heroA = units.some((u) => u.side === "A" && u.kind === "hero");
  const heroB = units.some((u) => u.side === "B" && u.kind === "hero");
  if (!heroA && !heroB) {
    result = { outcome: 3, reason: "draw", hpA: totalHp(units, "A"), hpB: totalHp(units, "B") };
  } else if (!heroA || !heroB) {
    result = loss(units, heroA ? "B" : "A", "hero");
  } else {
    ({ rounds, result } = runBattle(map, units, new Prng(input.battleSeed)));
  }

  const log: Omit<BattleLog, "replayHash"> = {
    version: 1,
    mapSeed: input.mapSeed.toString(10),
    battleSeed: input.battleSeed.toString(10),
    placementA: input.placementA,
    placementB: input.placementB,
    map,
    units: initialUnits,
    setup,
    rounds,
    result,
  };
  return { ...log, replayHash: computeReplayHash(log) };
}

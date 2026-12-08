import { HERO_NAMES, type BattleEvent, type BattleLog, type Unit } from "@fogline/engine";

export interface Frame {
  round: number;
  units: Unit[];
  event?: BattleEvent;
  highlight?: { from?: [number, number]; to?: [number, number]; target?: number };
  /** What to animate on the board for this step. */
  fx?: FrameFx;
}

type Tile = [number, number];

/**
 * Board animation for one replay step. A move slides the unit from its old tile. An attack over more than one tile (archers, Falcon Eye)
 * is ranged and fires a projectile; an adjacent one is a melee lunge. A death keeps a snapshot
 * of the unit, since it is already gone from the frame's units.
 */
export type FrameFx =
  | { type: "move"; unit: number; from: Tile; to: Tile }
  | { type: "melee" | "ranged"; attacker: number; target: number; from: Tile; to: Tile; damage: number; lethal: boolean }
  | { type: "heal"; target: number; at: Tile; amount: number }
  | { type: "death"; unit: Unit; at: Tile };

const KIND_NAMES = { spearman: "Spearman", rider: "Rider", archer: "Archer", hero: "Hero" } as const;

type NamedUnit = Pick<Unit, "id" | "side" | "kind"> & { hero?: number };

/** "Spearman A1" for troops (slot 0-2), "Field Medic A" for heroes (slot 3). */
export function unitName(u: NamedUnit): string {
  if (u.kind === "hero") {
    const name = u.hero !== undefined ? HERO_NAMES[u.hero] : undefined;
    return `${name ?? "Hero"} ${u.side}`;
  }
  return `${KIND_NAMES[u.kind]} ${u.side}${(u.id % 4) + 1}`;
}

/** Applies one event to a copy of the units. */
function applyEvent(units: Unit[], e: BattleEvent): Unit[] {
  switch (e.type) {
    case "move":
      return units.map((u) => (u.id === e.unit ? { ...u, x: e.to[0], y: e.to[1] } : u));
    case "attack":
      return units.map((u) => (u.id === e.target ? { ...u, hp: e.targetHp } : u));
    case "heal":
      return units.map((u) => (u.id === e.target ? { ...u, hp: Math.min(u.maxHp, u.hp + e.amount) } : u));
    case "death":
    case "removed":
      return units.filter((u) => u.id !== e.unit);
  }
}

export function replayFrames(log: BattleLog): Frame[] {
  let units = log.units.map((u) => ({ ...u }));
  const frames: Frame[] = [{ round: 0, units }];
  for (const r of log.rounds) {
    for (const e of r.events) {
      const before = units;
      units = applyEvent(units, e);
      let highlight: Frame["highlight"];
      if (e.type === "move") highlight = { from: e.from, to: e.to };
      else if (e.type === "attack" || e.type === "heal") {
        const a = before.find((u) => u.id === e.unit);
        const t = before.find((u) => u.id === e.target);
        highlight = {
          from: a ? [a.x, a.y] : undefined,
          to: t ? [t.x, t.y] : undefined,
          target: e.target,
        };
      } else if (e.type === "death") {
        const d = before.find((u) => u.id === e.unit);
        highlight = d ? { to: [d.x, d.y] } : undefined;
      }
      frames.push({ round: r.round, units, event: e, highlight, fx: fxFor(e, before) });
    }
  }
  return frames;
}

function fxFor(e: BattleEvent, before: readonly Unit[]): FrameFx | undefined {
  const at = (id: number): Tile | undefined => {
    const u = before.find((x) => x.id === id);
    return u ? [u.x, u.y] : undefined;
  };
  if (e.type === "move") return { type: "move", unit: e.unit, from: e.from, to: e.to };
  if (e.type === "attack") {
    const from = at(e.unit);
    const to = at(e.target);
    if (!from || !to) return undefined;
    const dist = Math.abs(from[0] - to[0]) + Math.abs(from[1] - to[1]);
    return {
      type: dist > 1 ? "ranged" : "melee",
      attacker: e.unit,
      target: e.target,
      from,
      to,
      damage: e.damage,
      lethal: e.targetHp === 0,
    };
  }
  if (e.type === "heal") {
    const to = at(e.target);
    return to ? { type: "heal", target: e.target, at: to, amount: e.amount } : undefined;
  }
  if (e.type === "death") {
    const u = before.find((x) => x.id === e.unit);
    return u ? { type: "death", unit: { ...u, hp: 0 }, at: [u.x, u.y] } : undefined;
  }
  return undefined;
}

/** Readable one-line caption; `roster` supplies kinds/heroes (log.units plus anything removed is irrelevant here). */
export function describeEvent(e: BattleEvent, roster: readonly Unit[]): string {
  const name = (id: number) => {
    const u = roster.find((x) => x.id === id);
    return u ? unitName(u) : `Unit ${id}`;
  };
  switch (e.type) {
    case "move":
      return `${name(e.unit)} moves to (${e.to[0]},${e.to[1]})`;
    case "attack":
      return `${name(e.unit)} hits ${name(e.target)} for ${e.damage} (HP ${e.targetHp})`;
    case "heal":
      return `${name(e.unit)} heals ${name(e.target)} +${e.amount}`;
    case "death":
      return `${name(e.unit)} falls`;
    case "removed":
      return `${name(e.unit)} was removed at setup (${e.reason === "water" ? "placed on water" : "tile already taken"})`;
  }
}

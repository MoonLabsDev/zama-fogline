import type { HeroId, Placement, Side, Slot, TroopType } from "./types";

/**
 * Layout: bits 0-19 = 4 slots x 5 bits (x: 3 low bits, row: 2 bits),
 * bits 20-25 = 3 x 2-bit troop types, bits 26-28 = hero id.
 */
export function encodePlacement(p: Placement): number {
  let v = 0;
  for (let i = 0; i < 4; i++) {
    const s = p.slots[i];
    v |= ((s.x & 0b111) | ((s.row & 0b11) << 3)) << (5 * i);
  }
  for (let i = 0; i < 3; i++) v |= (p.troops[i] & 0b11) << (20 + 2 * i);
  v |= (p.hero & 0b111) << 26;
  return v >>> 0;
}

export function decodePlacement(value: number | bigint): Placement {
  const v = Number(BigInt.asUintN(29, BigInt(value)));
  const slot = (i: number): Slot => {
    const bits = (v >> (5 * i)) & 0x1f;
    return { x: bits & 0b111, row: bits >> 3 };
  };
  const troop = (i: number): TroopType => {
    const t = (v >> (20 + 2 * i)) & 0b11;
    return (t === 3 ? 0 : t) as TroopType;
  };
  const h = (v >> 26) & 0b111;
  return {
    slots: [slot(0), slot(1), slot(2), slot(3)],
    troops: [troop(0), troop(1), troop(2)],
    hero: (h > 4 ? 0 : h) as HeroId,
  };
}

/** Side A uses coordinates as-is; side B is mirrored. */
export function toAbsolute(side: Side, slot: Slot): { x: number; y: number } {
  return side === "A"
    ? { x: slot.x, y: slot.row }
    : { x: 7 - slot.x, y: 7 - slot.row };
}

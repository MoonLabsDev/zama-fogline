import type { Side, UnitKind } from "@fogline/engine";

/** Art keys, matching the files in public/art. Hero ids follow HERO_NAMES order. */
const HERO_KEYS = [
  "hero-standard-bearer",
  "hero-bulwark",
  "hero-field-medic",
  "hero-storm-rider",
  "hero-falcon-eye",
] as const;

export function artKey(kind: UnitKind, hero?: number): string {
  if (kind !== "hero") return kind;
  return HERO_KEYS[hero ?? 0] ?? HERO_KEYS[0];
}

const suffix = (side: Side) => (side === "A" ? "a" : "b");

/** Round bust portrait in the side's colours, for map tiles and small slots. */
export function medalSrc(kind: UnitKind, side: Side, hero?: number): string {
  return `/art/medal/${artKey(kind, hero)}-${suffix(side)}.webp`;
}

/** 2:3 card portrait in the side's colours. */
export function cardSrc(kind: UnitKind, side: Side, hero?: number): string {
  return `/art/card/${artKey(kind, hero)}-${suffix(side)}.webp`;
}

/** Board miniature in the side's colours. */
export function tokenSrc(kind: UnitKind, side: Side, hero?: number): string {
  return `/art/token/${artKey(kind, hero)}-${suffix(side)}.webp`;
}

export const SIDE_HEX: Record<Side, string> = { A: "#38bdf8", B: "#fb7185" };

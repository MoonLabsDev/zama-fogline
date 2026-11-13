export type Side = "A" | "B";
export type TroopType = 0 | 1 | 2;
export type HeroId = 0 | 1 | 2 | 3 | 4;
export type Outcome = 1 | 2 | 3;

export interface Slot {
  x: number;
  row: number;
}

/** Slot 3 is the hero. */
export interface Placement {
  slots: [Slot, Slot, Slot, Slot];
  troops: [TroopType, TroopType, TroopType];
  hero: HeroId;
}

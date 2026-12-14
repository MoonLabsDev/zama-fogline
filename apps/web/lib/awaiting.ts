import { sameAddress } from "@/lib/format";
import type { DuelDto } from "@/lib/types";

/**
 * True when `me` can still place an army in this duel, mirroring the contract's
 * `_checkCanPlace`: player A from `open` or `placing`, player B only in `placing`,
 * never twice and never after the placement deadline.
 */
export function needsMyPlacement(d: DuelDto, me: string | undefined, nowSec: number): boolean {
  if (!me) return false;
  if (d.deadline !== undefined && d.deadline !== 0 && nowSec > d.deadline) return false;
  if (sameAddress(d.playerA, me)) return (d.status === "open" || d.status === "placing") && !d.placedA;
  if (d.playerB && sameAddress(d.playerB, me)) return d.status === "placing" && !d.placedB;
  return false;
}

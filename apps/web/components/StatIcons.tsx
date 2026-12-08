import type { ReactNode } from "react";
import { UNIT_STATS, type UnitKind } from "@fogline/engine";

export const STAT_KEYS = ["hp", "atk", "def", "move", "range"] as const;
export type StatKey = (typeof STAT_KEYS)[number];

const STAT_NAME: Record<StatKey, string> = { hp: "HP", atk: "Attack", def: "Defence", move: "Movement", range: "Range" };
const STAT_COLOR: Record<StatKey, string> = {
  hp: "#fda4af",
  atk: "#fcd34d",
  def: "#93c5fd",
  move: "#86efac",
  range: "#c4b5fd",
};
const STAT_PATH: Record<StatKey, ReactNode> = {
  hp: <path d="M8 14s-5.5-3.3-5.5-7.2A3 3 0 0 1 8 4.6a3 3 0 0 1 5.5 2.2C13.5 10.7 8 14 8 14Z" fill="currentColor" />,
  atk: (
    <path
      d="M12.5 2 14 3.5 6.5 11l-1-1Zm-8 9 1.5 1.5-2 2-1.5-1.5Z M4 9.5l2.5 2.5"
      stroke="currentColor"
      strokeWidth="1.3"
      fill="currentColor"
    />
  ),
  def: <path d="M8 1.5 3 3.5v4c0 3 2.2 5.4 5 6.5 2.8-1.1 5-3.5 5-6.5v-4Z" fill="currentColor" />,
  move: <path d="M4.5 1.5h4.5v6l4 1.8c.9.4 1.5 1.3 1.5 2.3V14H2.5V8.5l2-1.5Z" fill="currentColor" />,
  range: (
    <>
      <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.5" fill="none" />
      <circle cx="8" cy="8" r="2" fill="currentColor" />
    </>
  ),
};

/** The icon of one stat, in its own colour. */
export function StatIcon({ stat, className = "h-3 w-3" }: { stat: StatKey; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} style={{ color: STAT_COLOR[stat] }} aria-hidden>
      {STAT_PATH[stat]}
    </svg>
  );
}

/** A unit's base stats as icon + number pairs on one line. */
export function IconStats({ kind, className = "" }: { kind: UnitKind; className?: string }) {
  const s = UNIT_STATS[kind];
  return (
    <span className={`flex items-center gap-2 text-[11px] font-semibold text-slate-200 ${className}`}>
      {STAT_KEYS.map((k) => (
        <span key={k} className="flex items-center gap-0.5" title={`${STAT_NAME[k]} ${s[k]}`}>
          <StatIcon stat={k} />
          <span className="sr-only">{STAT_NAME[k]}</span>
          {s[k]}
        </span>
      ))}
    </span>
  );
}

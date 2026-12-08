import type { ReactNode } from "react";
import type { UnitKind } from "@fogline/engine";

/** Type colour of each unit kind, apart from the side colour. */
export const UNIT_TYPE_HEX: Record<UnitKind, string> = {
  spearman: "#cbd5e1",
  rider: "#f59e0b",
  archer: "#4ade80",
  hero: "#facc15",
};

const PATHS: Record<UnitKind, ReactNode> = {
  spearman: (
    <>
      <path d="M3 13.5 11.2 5.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M9.6 3.2 13.6 2.4 12.8 6.4 11.2 6.9 9.1 4.8Z" fill="currentColor" />
      <path d="M4.2 10.4 5.6 11.8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </>
  ),
  rider: (
    <path
      d="M4.5 14.5V10C4.5 6.6 6.4 3.6 9.6 2.2l.6 1.4 1.4.6 2 2.6c.4.5.2 1.2-.4 1.4l-1.2.4-1.3-.9-1.2.7.9 6.1Z"
      fill="currentColor"
    />
  ),
  archer: (
    <>
      <path d="M5.2 1.8C11.8 4.6 11.8 11.4 5.2 14.2" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round" />
      <path d="M5.2 1.8V14.2" stroke="currentColor" strokeWidth=".8" />
      <path d="M2 8h10.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M14.2 8 11.6 6.4v3.2Z" fill="currentColor" />
    </>
  ),
  hero: <path d="m8 1.6 1.9 4 4.4.5-3.3 3 .9 4.4L8 11.3l-3.9 2.2.9-4.4-3.3-3 4.4-.5Z" fill="currentColor" />,
};

/** The weapon of a unit kind (spear, horse, bow; a star for the hero) as a 16×16 glyph in currentColor. */
export function UnitGlyph({ kind, className = "h-full w-full" }: { kind: UnitKind; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden>
      {PATHS[kind]}
    </svg>
  );
}

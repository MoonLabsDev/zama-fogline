"use client";

import { useMemo } from "react";
import { generateMap } from "@fogline/engine";
import { TERRAIN_STYLE } from "./MapGrid";

/** Small, non-interactive preview of the map a duel will be fought on. */
export function MiniMap({ mapSeed, className = "" }: { mapSeed: string; className?: string }) {
  const map = useMemo(() => {
    try {
      return BigInt(mapSeed) === 0n ? null : generateMap(BigInt(mapSeed));
    } catch {
      return null;
    }
  }, [mapSeed]);
  if (!map) return <div className={`rounded-md bg-slate-800 ${className}`} aria-hidden />;
  return (
    <div className={`grid grid-cols-8 gap-px overflow-hidden rounded-md border border-slate-700 bg-slate-950 ${className}`} aria-hidden>
      {map.tiles.map((t, i) => (
        <span key={i} className="aspect-square" style={{ background: TERRAIN_STYLE[t].swatch }} />
      ))}
    </div>
  );
}

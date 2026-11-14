"use client";

import type { GameMap, Side, Terrain, UnitKind } from "@fogline/engine";
import type { ReactNode } from "react";
import { medalSrc, SIDE_HEX } from "@/lib/art";

export interface MapUnit {
  id?: number | string;
  side: Side;
  kind: UnitKind;
  /** Hero id (HERO_NAMES order), only for kind "hero". */
  hero?: number;
  /** Absolute coordinates, row 0 at the top. */
  x: number;
  y: number;
  hp?: number;
  maxHp?: number;
}

export const TERRAIN_STYLE: Record<Terrain, { bg: string; label: string }> = {
  plains: {
    bg: "radial-gradient(circle at 30% 25%, #8fb265 0%, #6f9a4c 60%, #5d8640 100%)",
    label: "Plains",
  },
  forest: {
    bg: "radial-gradient(circle at 40% 30%, #3f7445 0%, #2c5a33 65%, #234a2a 100%)",
    label: "Forest: +1 defence, costs 2 movement",
  },
  hill: {
    bg: "radial-gradient(circle at 50% 30%, #b8925a 0%, #997440 65%, #7d5e33 100%)",
    label: "Hill: +1 range for ranged units, costs 2 movement",
  },
  water: {
    bg: "linear-gradient(160deg, #3b74b3 0%, #2a5a92 55%, #1f4777 100%)",
    label: "Water: impassable",
  },
};

const TERRAIN_ICON: Record<Terrain, ReactNode> = {
  plains: null,
  forest: (
    <svg viewBox="0 0 24 24" className="h-full w-full" aria-hidden>
      <path d="M7 3 2 13h3l-3 5h10l-3-5h3z" fill="#1c3d22" opacity=".8" />
      <path d="M17 6l-4 7h2.5L13 17h8l-2.5-4H21z" fill="#173419" opacity=".85" />
    </svg>
  ),
  hill: (
    <svg viewBox="0 0 24 24" className="h-full w-full" aria-hidden>
      <path d="M1 20 9 8l4 5 3-3 7 10z" fill="#5f4524" opacity=".55" />
      <path d="M9 8l2 3-2 1" fill="#e9d2a2" opacity=".5" />
    </svg>
  ),
  water: (
    <svg viewBox="0 0 24 24" className="h-full w-full" aria-hidden>
      <path d="M3 9c3-2 4 2 7 0s4-2 7 0 3 1 4 0M3 15c3-2 4 2 7 0s4-2 7 0 3 1 4 0" fill="none" stroke="#a5d0f5" strokeWidth="1.3" strokeLinecap="round" opacity=".5" />
    </svg>
  ),
};

export function MapGrid({
  map,
  units = [],
  highlightHalf,
  onTileClick,
  marks,
  className = "",
}: {
  map: GameMap;
  units?: readonly MapUnit[];
  /** Covers the half that does not belong to this side in fog. */
  highlightHalf?: Side;
  onTileClick?: (x: number, y: number) => void;
  /** Outlined tiles, e.g. the actor and target of the current replay event. */
  marks?: { from?: [number, number]; to?: [number, number] };
  className?: string;
}) {
  const byTile = new Map<number, MapUnit>();
  for (const u of units) byTile.set(u.y * 8 + u.x, u);

  return (
    <div
      className={`relative w-full max-w-[560px] rounded-xl border border-slate-700 bg-slate-950 p-1.5 shadow-xl shadow-black/40 ${className}`}
    >
      <div className="grid aspect-square grid-cols-8 grid-rows-8 gap-[2px] overflow-hidden rounded-lg" role="grid" aria-label="Battle map, row 0 at the top">
        {map.tiles.map((terrain, i) => {
          const x = i % 8;
          const y = Math.floor(i / 8);
          const style = TERRAIN_STYLE[terrain];
          const fogged = highlightHalf !== undefined && (highlightHalf === "A" ? y > 3 : y < 4);
          const own = highlightHalf !== undefined && !fogged;
          const unit = byTile.get(i);
          const title = `(${x}, ${y}) ${style.label}${unit ? ` — ${unit.side} ${unit.kind}` : ""}`;
          const isFrom = !!marks?.from && marks.from[0] === x && marks.from[1] === y;
          const isTo = !!marks?.to && marks.to[0] === x && marks.to[1] === y;
          const content = (
            <>
              {TERRAIN_ICON[terrain] && (
                <span className="pointer-events-none absolute inset-[12%]">{TERRAIN_ICON[terrain]}</span>
              )}
              {own && onTileClick && !unit && terrain !== "water" && (
                <span className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-sky-200/25" />
              )}
              {(isFrom || isTo) && (
                <span
                  className={`pointer-events-none absolute inset-0 z-10 ring-2 ring-inset ${isTo ? "ring-amber-300 shadow-[inset_0_0_12px_rgba(252,211,77,.6)]" : "ring-white/70"}`}
                />
              )}
              {unit && <UnitToken unit={unit} />}
              {fogged && <span className="fog pointer-events-none absolute inset-0" />}
              {y === 3 && <span className="pointer-events-none absolute inset-x-0 -bottom-px z-10 h-px bg-amber-200/50" />}
            </>
          );
          const base = "relative flex min-h-0 min-w-0 items-center justify-center";
          return onTileClick ? (
            <button
              key={i}
              type="button"
              title={title}
              aria-label={title}
              onClick={() => onTileClick(x, y)}
              className={`${base} cursor-pointer outline-none hover:brightness-125 focus-visible:z-20 focus-visible:ring-2 focus-visible:ring-amber-300`}
              style={{ background: style.bg }}
            >
              {content}
            </button>
          ) : (
            <div key={i} title={title} className={base} style={{ background: style.bg }}>
              {content}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function UnitMedal({
  kind,
  hero,
  side,
  className = "",
}: {
  kind: UnitKind;
  hero?: number;
  side?: Side;
  className?: string;
}) {
  const ring = side ? SIDE_HEX[side] : "#64748b";
  return (
    <span
      className={`relative block overflow-hidden rounded-full border-2 bg-slate-900 shadow-md shadow-black/50 ${className}`}
      style={{ borderColor: kind === "hero" ? "#f5b544" : ring, boxShadow: `0 0 0 2px ${ring}55` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- small static art, no optimisation needed */}
      <img src={medalSrc(kind, side ?? "A", hero)} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
    </span>
  );
}

function UnitToken({ unit }: { unit: MapUnit }) {
  const pct =
    unit.hp !== undefined && unit.maxHp ? Math.max(0, Math.min(1, unit.hp / unit.maxHp)) : undefined;
  const hpColor = pct === undefined ? "" : pct > 0.5 ? "#34d399" : pct > 0.25 ? "#fbbf24" : "#f87171";
  return (
    <span className="relative z-[5] flex aspect-square h-[82%] flex-col items-center justify-center">
      <UnitMedal kind={unit.kind} hero={unit.hero} side={unit.side} className="h-full w-full" />
      {unit.kind === "hero" && (
        <span className="absolute -top-1 left-1/2 -translate-x-1/2 text-[clamp(8px,1.6vw,12px)] leading-none text-amber-300 drop-shadow">
          ★
        </span>
      )}
      <span
        className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border border-slate-950"
        style={{ background: SIDE_HEX[unit.side] }}
        aria-hidden
      />
      {pct !== undefined && (
        <span className="absolute -bottom-1 h-1.5 w-[90%] overflow-hidden rounded-full border border-slate-950 bg-slate-900">
          <span className="block h-full" style={{ width: `${pct * 100}%`, background: hpColor }} />
        </span>
      )}
    </span>
  );
}

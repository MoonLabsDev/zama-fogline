"use client";

import type { GameMap, Side, Terrain, UnitKind } from "@fogline/engine";

export interface MapUnit {
  id?: number | string;
  side: Side;
  kind: UnitKind;
  /** Absolute coordinates, row 0 at the top. */
  x: number;
  y: number;
  hp?: number;
  maxHp?: number;
}

export const TERRAIN_STYLE: Record<Terrain, { bg: string; glyph: string; label: string }> = {
  plains: { bg: "#7fa65a", glyph: "", label: "Plains" },
  forest: { bg: "#2f5f36", glyph: "♣", label: "Forest: +1 defence, costs 2 movement" },
  hill: { bg: "#a07a45", glyph: "▲", label: "Hill: +1 range for ranged units, costs 2 movement" },
  water: { bg: "#2c5f9e", glyph: "≈", label: "Water: impassable" },
};

const UNIT_LETTER: Record<UnitKind, string> = { spearman: "S", rider: "R", archer: "A", hero: "H" };
const SIDE_COLOR: Record<Side, string> = { A: "#38bdf8", B: "#fb7185" };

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
  /** Dims the half that does not belong to this side. */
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
      className={`grid aspect-square w-full max-w-[520px] grid-cols-8 gap-px overflow-hidden rounded-lg border border-slate-700 bg-slate-950 ${className}`}
      role="grid"
      aria-label="Battle map, row 0 at the top"
    >
      {map.tiles.map((terrain, i) => {
        const x = i % 8;
        const y = Math.floor(i / 8);
        const style = TERRAIN_STYLE[terrain];
        const dimmed = highlightHalf !== undefined && (highlightHalf === "A" ? y > 3 : y < 4);
        const unit = byTile.get(i);
        const title = `(${x}, ${y}) ${style.label}${unit ? ` — ${unit.side} ${unit.kind}` : ""}`;
        const isFrom = !!marks?.from && marks.from[0] === x && marks.from[1] === y;
        const isTo = !!marks?.to && marks.to[0] === x && marks.to[1] === y;
        const content = (
          <>
            {(isFrom || isTo) && (
              <span
                className={`pointer-events-none absolute inset-0 ring-2 ring-inset ${isTo ? "ring-amber-300" : "ring-white/70"}`}
              />
            )}
            {style.glyph && (
              <span className="pointer-events-none absolute left-1 top-0.5 text-[10px] text-white/45">
                {style.glyph}
              </span>
            )}
            {unit && <UnitToken unit={unit} />}
            {dimmed && <span className="pointer-events-none absolute inset-0 bg-slate-950/55" />}
            {y === 3 && <span className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-white/40" />}
          </>
        );
        const base = "relative flex items-center justify-center";
        return onTileClick ? (
          <button
            key={i}
            type="button"
            title={title}
            aria-label={title}
            onClick={() => onTileClick(x, y)}
            className={`${base} cursor-pointer outline-none hover:brightness-125 focus-visible:ring-2 focus-visible:ring-white`}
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
  );
}

function UnitToken({ unit }: { unit: MapUnit }) {
  const color = SIDE_COLOR[unit.side];
  const hero = unit.kind === "hero";
  const pct =
    unit.hp !== undefined && unit.maxHp ? Math.max(0, Math.min(1, unit.hp / unit.maxHp)) : undefined;
  return (
    <span className="relative flex h-[70%] w-[70%] flex-col items-center justify-center">
      <span
        className={`flex h-full w-full items-center justify-center border-2 font-bold text-slate-950 shadow-md ${hero ? "rounded-md" : "rounded-full"}`}
        style={{ background: color, borderColor: hero ? "#fde68a" : "rgba(15,23,42,0.6)" }}
      >
        <span className="text-[clamp(10px,2.6vw,18px)] leading-none">{UNIT_LETTER[unit.kind]}</span>
      </span>
      {pct !== undefined && (
        <span className="absolute -bottom-1.5 h-1 w-full overflow-hidden rounded bg-slate-900/80">
          <span className="block h-full bg-emerald-400" style={{ width: `${pct * 100}%` }} />
        </span>
      )}
    </span>
  );
}

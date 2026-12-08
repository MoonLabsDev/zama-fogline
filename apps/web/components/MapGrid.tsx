"use client";

import type { GameMap, Side, Terrain, UnitKind } from "@fogline/engine";
import type { CSSProperties, ReactNode } from "react";
import { medalSrc, SIDE_HEX } from "@/lib/art";
import type { FrameFx } from "@/lib/replay";

/** A replay step's board animation; `key` changes every step so the CSS animations restart. */
export interface BoardFx {
  key: number;
  value: FrameFx;
  /** Length of one step's animation. */
  ms: number;
}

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

export const TERRAIN_STYLE: Record<Terrain, { bg: string; swatch: string; label: string }> = {
  plains: {
    bg: "radial-gradient(circle at 30% 30%, #9cc06d 0%, #6f9a4c 65%, #5b8440 100%)",
    swatch: "#6f9a4c",
    label: "Plains",
  },
  forest: {
    bg: "radial-gradient(circle at 40% 30%, #4f8450 0%, #2f5d35 70%, #24492a 100%)",
    swatch: "#2f5d35",
    label: "Forest: +1 defence, costs 2 movement",
  },
  hill: {
    bg: "radial-gradient(circle at 50% 35%, #a8c070 0%, #7f9a4f 70%, #6a8443 100%)",
    swatch: "#a17a45",
    label: "Hill: +1 range for ranged units, costs 2 movement",
  },
  water: {
    bg: "linear-gradient(160deg, #4a8ccc 0%, #2a5f9a 60%, #1f4a7d 100%)",
    swatch: "#2a5f9a",
    label: "Water: impassable",
  },
};

/** Deterministic 0..999 per tile, so plains tufts don't jump between renders. */
const tileHash = (i: number, salt = 0) => (((i + 1) * 2654435761 + salt * 40503) >>> 0) % 1000;

function PaintedTree({ cx, cy, r, fill, shade }: { cx: number; cy: number; r: number; fill: string; shade: string }) {
  return (
    <g>
      <ellipse cx={cx + r * 0.3} cy={cy + r * 1.25} rx={r * 0.9} ry={r * 0.3} fill="#000" opacity=".25" />
      <rect x={cx - r * 0.12} y={cy + r * 0.4} width={r * 0.24} height={r * 0.8} fill="#4a3320" />
      <circle cx={cx} cy={cy} r={r} fill={shade} />
      <circle cx={cx - r * 0.2} cy={cy - r * 0.2} r={r * 0.72} fill={fill} />
    </g>
  );
}

/** Painted terrain art for one tile. */
function TerrainArt({ terrain, index }: { terrain: Terrain; index: number }) {
  let art: ReactNode;
  if (terrain === "plains") {
    art = [0, 1, 2].map((k) => {
      const x = 6 + (tileHash(index, k) % 28);
      const y = 8 + (tileHash(index, k + 7) % 26);
      return (
        <path
          key={k}
          d={`M${x} ${y}l1.5-4M${x + 2} ${y}l0-5M${x + 4} ${y}l-1.5-4`}
          stroke="#4f7a35"
          strokeWidth="1"
          strokeLinecap="round"
        />
      );
    });
  } else if (terrain === "forest") {
    art = (
      <>
        <PaintedTree cx={12} cy={13} r={7} fill="#4c9152" shade="#255c2c" />
        <PaintedTree cx={28} cy={15} r={6.5} fill="#438a4a" shade="#1f5226" />
        <PaintedTree cx={19} cy={26} r={7.5} fill="#56a05b" shade="#2a6430" />
      </>
    );
  } else if (terrain === "hill") {
    art = (
      <>
        <ellipse cx="21" cy="33" rx="17" ry="3.5" fill="#000" opacity=".2" />
        <path d="M3 32C8 14 15 8 21 8s14 8 17 24Z" fill="#a17a45" />
        <path d="M21 8c6 0 14 8 17 24H24C24 20 23 12 21 8Z" fill="#7a5a30" />
        <path d="M14 15c3-4 5-6 7-7-1 4-3 6-7 7Z" fill="#e9d6a6" opacity=".6" />
      </>
    );
  } else {
    art = (
      <path
        d="M5 14q4-3 8 0t8 0M18 26q4-3 8 0t8 0"
        fill="none"
        stroke="#cfe9ff"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity=".6"
      />
    );
  }
  return (
    <svg viewBox="0 0 40 40" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
      {art}
    </svg>
  );
}

/** Small rule tag in the tile's corner: what the terrain does. */
function TerrainTag({ terrain }: { terrain: Terrain }) {
  if (terrain === "plains") return null;
  const icon =
    terrain === "forest" ? (
      <path d="M8 1.5 3 3.5v4c0 3 2.2 5.4 5 6.5 2.8-1.1 5-3.5 5-6.5v-4Z" fill="currentColor" />
    ) : terrain === "hill" ? (
      <path d="M3 13 13 3M9 3h4v4M3 13l2-5M3 13l5-2" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    ) : (
      <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    );
  const color = terrain === "forest" ? "#bbf7d0" : terrain === "hill" ? "#fde68a" : "#fecaca";
  return (
    <span
      className="pointer-events-none absolute bottom-[4%] left-[4%] flex items-center gap-[2px] rounded px-[3px] text-[8px] font-semibold leading-[11px] sm:text-[9px]"
      style={{ background: "rgba(2,6,23,.7)", color }}
      aria-hidden
    >
      <svg viewBox="0 0 16 16" className="h-[9px] w-[9px]">
        {icon}
      </svg>
      {terrain !== "water" && <span>+1 · 2</span>}
    </span>
  );
}

export function MapGrid({
  map,
  units = [],
  highlightHalf,
  onTileClick,
  marks,
  fx,
  className = "",
}: {
  map: GameMap;
  units?: readonly MapUnit[];
  /** Covers the half that does not belong to this side in fog. */
  highlightHalf?: Side;
  onTileClick?: (x: number, y: number) => void;
  /** Outlined tiles, e.g. the actor and target of the current replay event. */
  marks?: { from?: [number, number]; to?: [number, number] };
  fx?: BoardFx;
  className?: string;
}) {
  const byTile = new Map<number, MapUnit>();
  for (const u of units) byTile.set(u.y * 8 + u.x, u);
  const f = fx?.value;
  const dir = f && (f.type === "melee" || f.type === "ranged") ? direction(f.from, f.to) : undefined;
  const fxVars = fx
    ? ({ "--fx-ms": `${fx.ms}ms`, "--dx": dir?.[0] ?? 0, "--dy": dir?.[1] ?? 0 } as CSSProperties)
    : undefined;

  return (
    <div
      className={`relative w-full max-w-[560px] rounded-xl border border-slate-700 bg-slate-950 p-1.5 shadow-xl shadow-black/40 ${className}`}
    >
      <div
        className="relative grid aspect-square grid-cols-8 grid-rows-8 gap-[2px] overflow-hidden rounded-lg"
        role="grid"
        aria-label="Battle map, row 0 at the top"
        style={fxVars}
      >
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
          const role = fx && f ? tileRole(f, unit, x, y) : undefined;
          const content = (
            <>
              <TerrainArt terrain={terrain} index={i} />
              <TerrainTag terrain={terrain} />
              {own && onTileClick && !unit && terrain !== "water" && (
                <span className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-sky-200/25" />
              )}
              {(isFrom || isTo) && (
                <span
                  className={`pointer-events-none absolute inset-0 z-10 ring-2 ring-inset ${isTo ? "ring-amber-300 shadow-[inset_0_0_12px_rgba(252,211,77,.6)]" : "ring-white/70"}`}
                />
              )}
              {unit &&
                (role ? (
                  <UnitToken key={`${unit.id ?? i}-${fx!.key}`} unit={unit} className={role.token} style={role.tokenStyle} />
                ) : (
                  <UnitToken unit={unit} />
                ))}
              {fx && role?.overlay}
              {fogged && <span className="fog pointer-events-none absolute inset-0" />}
              {y === 3 && <span className="pointer-events-none absolute inset-x-0 -bottom-px z-10 h-px bg-amber-200/50" />}
            </>
          );
          const base = `relative flex min-h-0 min-w-0 items-center justify-center ${role ? "z-30" : ""}`;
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
        {fx && f?.type === "ranged" && <Arrow key={`arrow-${fx.key}`} from={f.from} to={f.to} />}
      </div>
    </div>
  );
}

function direction(from: [number, number], to: [number, number]): [number, number] {
  return [Math.sign(to[0] - from[0]), Math.sign(to[1] - from[1])];
}

/** What a tile shows for the current effect: a class for its unit and/or an overlay. */
function tileRole(
  f: FrameFx,
  unit: MapUnit | undefined,
  x: number,
  y: number,
): { token?: string; tokenStyle?: CSSProperties; overlay?: ReactNode } | undefined {
  if (f.type === "move") {
    if (unit?.id !== f.unit) return undefined;
    // Start on the old tile (offset in tiles) and slide in.
    return {
      token: "fx-move",
      tokenStyle: { "--mx": f.from[0] - f.to[0], "--my": f.from[1] - f.to[1] } as CSSProperties,
    };
  }
  if (f.type === "melee" || f.type === "ranged") {
    if (unit?.id === f.attacker) return { token: f.type === "melee" ? "fx-lunge" : "fx-draw" };
    if (unit?.id === f.target) {
      const late = f.type === "ranged";
      return {
        token: late ? "fx-hit-late" : "fx-hit",
        overlay: (
          <>
            {!late && <Slash />}
            <DamageNumber text={`-${f.damage}`} late={late} lethal={f.lethal} />
          </>
        ),
      };
    }
    return undefined;
  }
  if (f.type === "heal" && unit?.id === f.target) {
    return { overlay: <DamageNumber text={`+${f.amount}`} heal /> };
  }
  if (f.type === "death" && f.at[0] === x && f.at[1] === y && !unit) {
    return { overlay: <DyingUnit unit={f.unit} /> };
  }
  return undefined;
}

/** Painted slash and ink splatter across a melee target. */
function Slash() {
  return (
    <svg viewBox="0 0 100 100" className="pointer-events-none absolute -inset-[15%] z-10 h-[130%] w-[130%]" aria-hidden>
      <path className="fx-slash" d="M10 78 C 30 60, 60 36, 92 14" fill="none" stroke="#f8fafc" strokeWidth="9" strokeLinecap="round" />
      <path className="fx-slash" d="M10 78 C 30 60, 60 36, 92 14" fill="none" stroke="#fb7185" strokeWidth="3" strokeLinecap="round" />
      <g className="fx-ink" fill="#7f1d1d">
        <circle cx="70" cy="30" r="4" />
        <circle cx="82" cy="40" r="2.5" />
        <circle cx="60" cy="22" r="2" />
        <circle cx="88" cy="26" r="1.6" />
      </g>
    </svg>
  );
}

function DamageNumber({ text, late, lethal, heal }: { text: string; late?: boolean; lethal?: boolean; heal?: boolean }) {
  const color = heal ? "text-emerald-300" : lethal ? "text-red-400" : "text-amber-300";
  return (
    <span
      className={`${late ? "fx-num-late" : "fx-num"} pointer-events-none absolute left-1/2 top-[18%] z-20 whitespace-nowrap font-display text-[clamp(14px,3.4vw,26px)] font-bold leading-none ${color} [text-shadow:0_0_8px_#000,0_2px_0_#000]`}
      aria-hidden
    >
      {text}
    </span>
  );
}

/** Arrow flying from the archer's tile to the target's tile. */
function Arrow({ from, to }: { from: [number, number]; to: [number, number] }) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  return (
    <div
      className="pointer-events-none absolute z-40 grid h-[12.5%] w-[12.5%] place-items-center"
      style={{ left: `${from[0] * 12.5}%`, top: `${from[1] * 12.5}%` }}
      aria-hidden
    >
      <div className="fx-arrow grid h-full w-full place-items-center" style={{ "--dx": dx, "--dy": dy } as CSSProperties}>
        <svg viewBox="0 0 60 12" className="h-[22%] w-[90%]" style={{ transform: `rotate(${angle}deg)` }}>
          <path d="M0 6h46" stroke="#e2e8f0" strokeWidth="2.5" />
          <path d="M46 1 60 6 46 11z" fill="#e2e8f0" />
          <path d="M0 6 6 1M0 6l6 5M5 6l6-5M5 6l6 5" stroke="#f5b544" strokeWidth="1.5" />
        </svg>
      </div>
    </div>
  );
}

/** A fallen unit: greys out and fades into smoke under a skull. */
function DyingUnit({ unit }: { unit: MapUnit }) {
  return (
    <span className="pointer-events-none relative z-[5] flex aspect-square h-[82%] items-center justify-center" aria-hidden>
      <span className="fx-smoke absolute -inset-[30%] rounded-full bg-[radial-gradient(circle,#94a3b8cc,transparent_65%)]" />
      <span className="fx-die block h-full w-full">
        <UnitMedal kind={unit.kind} hero={unit.hero} side={unit.side} className="h-full w-full" />
      </span>
      <span className="fx-skull absolute inset-0 grid place-items-center text-[clamp(16px,4vw,30px)] leading-none drop-shadow">☠</span>
    </span>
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

function UnitToken({ unit, className = "", style }: { unit: MapUnit; className?: string; style?: CSSProperties }) {
  const pct =
    unit.hp !== undefined && unit.maxHp ? Math.max(0, Math.min(1, unit.hp / unit.maxHp)) : undefined;
  const hpColor = pct === undefined ? "" : pct > 0.5 ? "#34d399" : pct > 0.25 ? "#fbbf24" : "#f87171";
  return (
    <span className={`relative z-[5] flex aspect-square h-[82%] flex-col items-center justify-center ${className}`} style={style}>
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

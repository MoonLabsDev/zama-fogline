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

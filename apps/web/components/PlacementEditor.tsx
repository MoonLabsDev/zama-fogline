"use client";

import { useMemo, useState } from "react";
import {
  HERO_NAMES,
  UNIT_STATS,
  type GameMap,
  type HeroId,
  type Placement,
  type Side,
  type TroopType,
  type UnitKind,
} from "@fogline/engine";
import { MapGrid, TERRAIN_STYLE, UnitMedal, type MapUnit } from "./MapGrid";
import { cardSrc } from "@/lib/art";
import { buildPlacement, placementBlocker, type TilePos } from "@/lib/placement";

const TROOP_KINDS: readonly UnitKind[] = ["spearman", "rider", "archer"];
const TROOP_LABEL = ["Spearman", "Rider", "Archer"] as const;
const MATCHUP = [
  "Strong vs Rider, weak vs Archer",
  "Strong vs Archer, weak vs Spearman",
  "Strong vs Spearman, weak vs Rider",
] as const;

export const HERO_ABILITIES: readonly string[] = [
  "Allies adjacent to her get +1 DEF.",
  "HP 20, DEF 2. Enemies that have him in range must target him (taunt).",
  "End of each round heals adjacent allies and herself +1 HP.",
  "MOVE 6 in round 1, MOVE 3 afterwards.",
  "RANGE 2, always acts first in a round.",
];

const SLOT_NAMES = ["Troop 1", "Troop 2", "Troop 3", "Hero"] as const;

function statLine(kind: UnitKind) {
  const s = UNIT_STATS[kind];
  return `HP ${s.hp} · ATK ${s.atk} · DEF ${s.def} · MOVE ${s.move} · RANGE ${s.range}`;
}

export function PlacementEditor({
  map,
  side,
  disabled = false,
  busy = false,
  onSeal,
}: {
  map: GameMap;
  side: Side;
  disabled?: boolean;
  busy?: boolean;
  onSeal: (placement: Placement) => void;
}) {
  const [tiles, setTiles] = useState<(TilePos | null)[]>([null, null, null, null]);
  const [troops, setTroops] = useState<[TroopType, TroopType, TroopType]>([0, 1, 2]);
  const [hero, setHero] = useState<HeroId>(0);
  const [selected, setSelected] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const locked = disabled || busy;

  const units: MapUnit[] = useMemo(
    () =>
      tiles.flatMap((t, i) =>
        t ? [{ id: i, side, kind: i === 3 ? "hero" : TROOP_KINDS[troops[i]], hero: i === 3 ? hero : undefined, x: t.x, y: t.y }] : [],
      ),
    [tiles, troops, side, hero],
  );

  const placement = buildPlacement(side, tiles, troops, hero);

  function onTileClick(x: number, y: number) {
    const owner = tiles.findIndex((t) => t !== null && t.x === x && t.y === y);
    if (owner !== -1 && owner !== selected) {
      // Clicking an already placed unit selects it, so it can be moved.
      setSelected(owner);
      setHint(`${SLOT_NAMES[owner]} selected. Click a tile to move it.`);
      return;
    }
    const blocker = placementBlocker(map, side, { x, y }, tiles, selected);
    if (blocker) {
      setHint(blocker);
      return;
    }
    const next = tiles.slice();
    next[selected] = { x, y };
    setTiles(next);
    setHint(null);
    const empty = next.findIndex((t) => t === null);
    if (empty !== -1) setSelected(empty);
  }

  function clearSlot(i: number) {
    const next = tiles.slice();
    next[i] = null;
    setTiles(next);
    setSelected(i);
  }

  const placedCount = tiles.filter(Boolean).length;

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <div className="flex-1">
        <MapGrid map={map} units={units} highlightHalf={side} onTileClick={locked ? undefined : onTileClick} />
        <p className="mt-3 text-sm text-slate-400">
          Your half is rows {side === "A" ? "0–3 (top)" : "4–7 (bottom)"}; the enemy half stays in fog. Pick a
          slot, then click a tile. Water and occupied tiles are blocked.
        </p>
        {hint && <p className="mt-1 text-sm text-amber-300">{hint}</p>}
        <TerrainLegend />
      </div>

      <div className="flex w-full flex-col gap-4 lg:w-[380px]">
        <div className="panel p-4">
          <h3 className="panel-title">Troops</h3>
          <div className="mt-3 flex flex-col gap-2">
            {[0, 1, 2].map((i) => {
              const active = selected === i;
              const t = tiles[i];
              return (
                <div
                  key={i}
                  className={`rounded-lg border p-2 transition ${active ? "border-amber-400/70 bg-slate-800/80" : "border-slate-700 bg-slate-900/60"}`}
                >
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => setSelected(i)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      aria-pressed={active}
                    >
                      <UnitMedal kind={TROOP_KINDS[troops[i]]} side={side} className="h-11 w-11 shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold">
                          {SLOT_NAMES[i]} · {TROOP_LABEL[troops[i]]}
                        </span>
                        <span className={`block text-xs ${t ? "text-emerald-300" : "text-slate-500"}`}>
                          {t ? `placed at (${t.x}, ${t.y})` : active ? "click a tile to place" : "not placed"}
                        </span>
                      </span>
                    </button>
                    {t && !locked && (
                      <button
                        type="button"
                        onClick={() => clearSlot(i)}
                        className="text-xs text-slate-400 hover:text-rose-300"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-1" role="radiogroup" aria-label={`${SLOT_NAMES[i]} type`}>
                    {TROOP_LABEL.map((label, type) => (
                      <button
                        key={label}
                        type="button"
                        role="radio"
                        aria-checked={troops[i] === type}
                        disabled={locked}
                        onClick={() => {
                          const next = [...troops] as [TroopType, TroopType, TroopType];
                          next[i] = type as TroopType;
                          setTroops(next);
                          setSelected(i);
                        }}
                        className={`rounded-md px-2 py-1 text-xs font-medium transition ${troops[i] === type ? "bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/60" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <TroopStats kind={TROOP_KINDS[troops[i]]} matchup={MATCHUP[troops[i]]} />
                </div>
              );
            })}
          </div>
        </div>

        <div className={`panel p-4 ${selected === 3 ? "ring-1 ring-amber-400/60" : ""}`}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="panel-title">Hero</h3>
            <span className={`text-xs ${tiles[3] ? "text-emerald-300" : "text-slate-500"}`}>
              {tiles[3] ? `placed at (${tiles[3].x}, ${tiles[3].y})` : "not placed"}
              {tiles[3] && !locked && (
                <button type="button" onClick={() => clearSlot(3)} className="ml-2 text-slate-400 hover:text-rose-300">
                  Remove
                </button>
              )}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Hero">
            {HERO_NAMES.map((heroName, id) => {
              const on = hero === id;
              return (
                <button
                  key={heroName}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={heroName}
                  title={`${heroName}: ${HERO_ABILITIES[id]}`}
                  disabled={locked}
                  onClick={() => {
                    setHero(id as HeroId);
                    setSelected(3);
                  }}
                  className={`relative aspect-[2/3] overflow-hidden rounded-md border-2 transition ${on ? "border-amber-400 shadow-md shadow-amber-500/30" : "border-slate-700 opacity-70 hover:opacity-100"}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- small static art */}
                  <img src={cardSrc("hero", side, id)} alt="" className="h-full w-full object-cover" draggable={false} />
                  <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-slate-950 to-transparent px-0.5 pb-0.5 pt-3 text-[9px] font-semibold leading-tight">
                    {heroName}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- small static art */}
            <img src={cardSrc("hero", side, hero)} alt="" className="h-24 w-16 shrink-0 rounded-md object-cover" />
            <div className="text-xs text-slate-300">
              <p className="font-display text-sm font-semibold text-amber-200">{HERO_NAMES[hero]}</p>
              <p className="mt-0.5">{HERO_ABILITIES[hero]}</p>
              <p className="mt-1 text-slate-500">{statLine("hero")}</p>
              <p className="mt-1 text-amber-300">If your hero dies, you lose.</p>
            </div>
          </div>
          {selected !== 3 && !locked && (
            <button type="button" onClick={() => setSelected(3)} className="btn btn-secondary mt-3 w-full py-1.5">
              Place hero on the map
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={locked || !placement}
          onClick={() => placement && onSeal(placement)}
          className="btn btn-primary w-full py-3 text-base"
        >
          <LockIcon />
          {busy ? "Sealing…" : placement ? "Seal placement" : `Seal placement (${placedCount}/4 placed)`}
        </button>
        <p className="flex items-start gap-2 text-xs text-slate-400">
          <span className="chip shrink-0 border-emerald-700/60 text-emerald-300">Encrypted with FHE</span>
          Your placement is encrypted in this browser. Nobody, including your opponent, can read it until both
          sides are sealed.
        </p>
      </div>
    </div>
  );
}

const STAT_KEYS = [
  ["hp", "HP"],
  ["atk", "ATK"],
  ["def", "DEF"],
  ["move", "MOVE"],
  ["range", "RNG"],
] as const;

/** The troop type's stats as small chips, with its matchup below. */
function TroopStats({ kind, matchup }: { kind: UnitKind; matchup: string }) {
  const s = UNIT_STATS[kind];
  return (
    <div className="mt-2">
      <dl className="grid grid-cols-5 gap-1 text-center">
        {STAT_KEYS.map(([key, label]) => (
          <div key={key} className="rounded bg-slate-950/50 px-1 py-0.5">
            <dt className="text-[9px] font-semibold tracking-wider text-slate-500">{label}</dt>
            <dd className="text-xs font-semibold text-amber-100">{s[key]}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-1 text-[11px] text-slate-400">{matchup}</p>
    </div>
  );
}

export function LockIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="currentColor" aria-hidden>
      <path d="M10 1.5a4 4 0 0 0-4 4V8H5a1.5 1.5 0 0 0-1.5 1.5v7A1.5 1.5 0 0 0 5 18h10a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 15 8h-1V5.5a4 4 0 0 0-4-4Zm-2.5 4a2.5 2.5 0 0 1 5 0V8h-5V5.5Z" />
    </svg>
  );
}

function TerrainLegend() {
  const items = (["plains", "forest", "hill", "water"] as const).map((t) => ({ t, ...TERRAIN_STYLE[t] }));
  return (
    <ul className="mt-3 grid max-w-[560px] grid-cols-2 gap-2 text-xs text-slate-400 sm:grid-cols-4">
      {items.map(({ t, swatch, label }) => (
        <li key={t} className="flex items-center gap-2">
          <span className="h-4 w-4 shrink-0 rounded" style={{ background: swatch }} aria-hidden />
          <span>{label}</span>
        </li>
      ))}
    </ul>
  );
}

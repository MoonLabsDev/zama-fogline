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
import { MapGrid, type MapUnit } from "./MapGrid";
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
        t ? [{ id: i, side, kind: i === 3 ? "hero" : TROOP_KINDS[troops[i]], x: t.x, y: t.y }] : [],
      ),
    [tiles, troops, side],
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
  const selectedKind: UnitKind = selected === 3 ? "hero" : TROOP_KINDS[troops[selected]];

  return (
    <div className="flex flex-col gap-6 lg:flex-row">
      <div className="flex-1">
        <MapGrid map={map} units={units} highlightHalf={side} onTileClick={locked ? undefined : onTileClick} />
        <p className="mt-2 text-sm text-slate-400">
          Your half is rows {side === "A" ? "0–3 (top)" : "4–7 (bottom)"}. Select a slot, then click a tile.
          Water and occupied tiles are blocked.
        </p>
        {hint && <p className="mt-1 text-sm text-amber-300">{hint}</p>}
      </div>

      <div className="flex w-full flex-col gap-3 lg:w-80">
        {SLOT_NAMES.map((name, i) => {
          const active = selected === i;
          const t = tiles[i];
          return (
            <div
              key={name}
              className={`rounded-lg border p-3 ${active ? "border-sky-500 bg-slate-800" : "border-slate-700 bg-slate-900"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => setSelected(i)}
                  className="text-left font-semibold hover:text-sky-300"
                >
                  {name}
                  <span className="ml-2 text-xs font-normal text-slate-400">
                    {t ? `at (${t.x}, ${t.y})` : "not placed"}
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

              {i < 3 ? (
                <div className="mt-2 flex gap-1" role="radiogroup" aria-label={`${name} type`}>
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
                      className={`flex-1 rounded px-2 py-1 text-xs ${troops[i] === type ? "bg-sky-600 text-white" : "bg-slate-700 text-slate-200 hover:bg-slate-600"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="mt-2 flex flex-col gap-1" role="radiogroup" aria-label="Hero">
                  {HERO_NAMES.map((heroName, id) => (
                    <button
                      key={heroName}
                      type="button"
                      role="radio"
                      aria-checked={hero === id}
                      disabled={locked}
                      onClick={() => {
                        setHero(id as HeroId);
                        setSelected(3);
                      }}
                      className={`rounded px-2 py-1 text-left text-xs ${hero === id ? "bg-amber-500 text-slate-950" : "bg-slate-700 text-slate-200 hover:bg-slate-600"}`}
                    >
                      <span className="font-semibold">{heroName}</span>
                      <span className="block opacity-80">{HERO_ABILITIES[id]}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        <div className="rounded-lg border border-slate-700 bg-slate-900 p-3 text-xs text-slate-300">
          <p className="font-semibold text-slate-100">
            {selected === 3 ? HERO_NAMES[hero] : TROOP_LABEL[troops[selected]]}
          </p>
          <p>{statLine(selectedKind)}</p>
          <p className="text-slate-400">{selected === 3 ? HERO_ABILITIES[hero] : MATCHUP[troops[selected]]}</p>
          {selected === 3 && <p className="mt-1 text-amber-300">If your hero dies, you lose.</p>}
        </div>

        <button
          type="button"
          disabled={locked || !placement}
          onClick={() => placement && onSeal(placement)}
          className="rounded-md bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "Sealing…" : placement ? "Seal placement" : `Seal placement (${placedCount}/4 placed)`}
        </button>
        <p className="text-xs text-slate-400">
          Your placement is encrypted in this browser before it is sent. Nobody, including your opponent, can
          read it until both sides are sealed.
        </p>
      </div>
    </div>
  );
}

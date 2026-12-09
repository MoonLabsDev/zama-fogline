"use client";

import { TxProgress, txBusyLabel } from "@/components/TxProgress";
import type { TxState } from "@/lib/useContractTx";
import { useMemo, useState } from "react";
import {
  HERO_NAMES,
  type GameMap,
  type HeroId,
  type Placement,
  type Side,
  type TroopType,
  type UnitKind,
} from "@fogline/engine";
import { MapGrid, TERRAIN_STYLE, UnitMedal, type MapUnit } from "./MapGrid";
import { IconStats } from "./StatIcons";
import { cardSrc } from "@/lib/art";
import { buildPlacement, placementBlocker, type TilePos } from "@/lib/placement";

const TROOP_KINDS: readonly UnitKind[] = ["spearman", "rider", "archer"];
const TROOP_LABEL = ["Spearman", "Rider", "Archer"] as const;
const MATCHUP = ["▲ Rider · ▼ Archer", "▲ Archer · ▼ Spear", "▲ Spear · ▼ Rider"] as const;

export const HERO_ABILITIES: readonly string[] = [
  "Allies adjacent to her get +1 DEF.",
  "HP 20, DEF 2. Enemies that have him in range must target him (taunt).",
  "End of each round heals adjacent allies and herself +1 HP.",
  "MOVE 6 in round 1, MOVE 3 afterwards.",
  "RANGE 2, always acts first in a round.",
];

const SLOT_NAMES = ["Troop 1", "Troop 2", "Troop 3", "Hero"] as const;

export function PlacementEditor({
  map,
  side,
  disabled = false,
  busy = false,
  txState,
  onSeal,
}: {
  map: GameMap;
  side: Side;
  disabled?: boolean;
  busy?: boolean;
  txState?: TxState;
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

      <div className="flex w-full flex-col gap-2 lg:w-[320px]">
        <div className={`panel p-3 ${selected === 3 ? "ring-1 ring-amber-400/60" : ""}`}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="panel-title text-sm">Hero</h3>
            <SlotStatus pos={tiles[3]} active={selected === 3} onRemove={locked ? undefined : () => clearSlot(3)} />
          </div>
          <div className="mt-2 grid grid-cols-5 gap-1" role="radiogroup" aria-label="Hero">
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
                  className={`h-12 overflow-hidden rounded border-2 transition ${on ? "border-amber-400 shadow-md shadow-amber-500/30" : "border-slate-700 opacity-60 hover:opacity-100"}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- small static art */}
                  <img src={cardSrc("hero", side, id)} alt="" className="h-full w-full object-cover object-top" draggable={false} />
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={locked}
            onClick={() => setSelected(3)}
            className="mt-1.5 block w-full text-left"
            aria-pressed={selected === 3}
          >
            <span className="block text-[11px] leading-snug text-slate-300">
              <span className="font-display font-semibold text-amber-200">{HERO_NAMES[hero]}</span> · {HERO_ABILITIES[hero]}
            </span>
            <span className="mt-1 flex items-center justify-between gap-2">
              <IconStats kind="hero" />
              <span className="text-[10px] text-amber-300">If your hero dies, you lose.</span>
            </span>
          </button>
        </div>

        <div className="panel p-3">
          <h3 className="panel-title text-sm">Troops</h3>
          <div className="mt-2 flex flex-col gap-1.5">
            {[0, 1, 2].map((i) => {
              const active = selected === i;
              return (
                <div
                  key={i}
                  className={`rounded-md border p-1.5 transition ${active ? "border-amber-400/70 bg-slate-800/70" : "border-slate-700/70 bg-slate-900/40"}`}
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => setSelected(i)}
                      aria-pressed={active}
                      aria-label={`Select ${SLOT_NAMES[i]}`}
                      className="shrink-0"
                    >
                      <UnitMedal kind={TROOP_KINDS[troops[i]]} side={side} className="h-9 w-9" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => setSelected(i)}
                          className="text-[11px] font-semibold text-slate-200"
                        >
                          {SLOT_NAMES[i]}
                        </button>
                        <SlotStatus pos={tiles[i]} active={active} onRemove={locked ? undefined : () => clearSlot(i)} />
                      </div>
                      <div className="mt-0.5 grid grid-cols-3 gap-0.5 rounded-md bg-slate-950/50 p-0.5" role="radiogroup" aria-label={`${SLOT_NAMES[i]} type`}>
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
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${troops[i] === type ? "bg-sky-500/25 text-sky-100 ring-1 ring-sky-400/60" : "text-slate-400 hover:text-slate-200"}`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <IconStats kind={TROOP_KINDS[troops[i]]} />
                    <span className="text-[10px] text-slate-500">{MATCHUP[troops[i]]}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          disabled={locked || !placement}
          onClick={() => placement && onSeal(placement)}
          className="btn btn-primary w-full py-2.5"
        >
          {busy && txState ? <TxProgress state={txState} /> : <LockIcon />}
          {busy && txState
            ? txBusyLabel(txState, "Seal placement", "Encrypting…")
            : placement
              ? "Seal placement"
              : `Seal placement (${placedCount}/4 placed)`}
        </button>
        <p className="flex items-start gap-2 text-[11px] text-slate-400">
          <span className="chip shrink-0 border-emerald-700/60 text-emerald-300">Encrypted with FHE</span>
          Your placement is encrypted in this browser. Nobody can read it until both sides are sealed.
        </p>
      </div>
    </div>
  );
}

/** Where a slot stands: placed (with a remove link), waiting for a tile, or not placed. */
function SlotStatus({ pos, active, onRemove }: { pos: TilePos | null; active: boolean; onRemove?: () => void }) {
  if (pos)
    return (
      <span className="text-[10px] text-emerald-300">
        placed ({pos.x}, {pos.y})
        {onRemove && (
          <button type="button" onClick={onRemove} className="ml-1.5 text-slate-400 hover:text-rose-300">
            Remove
          </button>
        )}
      </span>
    );
  return <span className={`text-[10px] ${active ? "text-amber-300" : "text-slate-500"}`}>{active ? "click a tile" : "not placed"}</span>;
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

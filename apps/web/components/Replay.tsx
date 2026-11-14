"use client";

import { useEffect, useMemo, useState } from "react";
import type { BattleLog, Side, Unit } from "@fogline/engine";
import { MapGrid, UnitMedal } from "@/components/MapGrid";
import { describeEvent, replayFrames, unitName } from "@/lib/replay";

const REASON_TEXT: Record<string, string> = {
  hero: "a hero fell",
  wipe: "one army was wiped out",
  hp: "most remaining HP after round 20",
  draw: "equal remaining HP after round 20",
};

export function BattleSummary({ log }: { log: BattleLog }) {
  const { outcome, reason, hpA, hpB } = log.result;
  const headline = outcome === 3 ? "Draw" : outcome === 1 ? "Player A wins" : "Player B wins";
  const tone =
    outcome === 1
      ? "border-sky-600/60 from-sky-950/80 text-sky-200"
      : outcome === 2
        ? "border-rose-600/60 from-rose-950/80 text-rose-200"
        : "border-amber-600/50 from-amber-950/60 text-amber-200";
  const maxA = log.units.filter((u) => u.side === "A").reduce((t, u) => t + u.maxHp, 0) || 1;
  const maxB = log.units.filter((u) => u.side === "B").reduce((t, u) => t + u.maxHp, 0) || 1;
  return (
    <div className={`rounded-xl border bg-linear-to-r to-slate-900/70 p-5 ${tone}`}>
      <p className="font-display text-3xl font-bold tracking-wide">{headline}</p>
      <p className="mt-1 text-sm text-slate-300">Decided by {REASON_TEXT[reason] ?? reason}.</p>
      <div className="mt-4 grid max-w-md gap-2 text-sm">
        <HpBar label="Player A" hp={hpA} max={maxA} color="#38bdf8" />
        <HpBar label="Player B" hp={hpB} max={maxB} color="#fb7185" />
      </div>
      {log.setup.length > 0 && (
        <p className="mt-3 text-xs text-slate-400">
          Setup: {log.setup.length} unit{log.setup.length > 1 ? "s were" : " was"} removed before round 1 (water or
          shared tile).
        </p>
      )}
    </div>
  );
}

function HpBar({ label, hp, max, color }: { label: string; hp: number; max: number; color: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-20 shrink-0 text-slate-300">{label}</span>
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
        <span className="block h-full rounded-full" style={{ width: `${Math.min(100, (hp / max) * 100)}%`, background: color }} />
      </span>
      <span className="w-14 shrink-0 text-right font-mono text-slate-300">{hp} HP</span>
    </div>
  );
}

const SPEEDS = [1, 2, 4] as const;

export function Replay({ log }: { log: BattleLog }) {
  const frames = useMemo(() => replayFrames(log), [log]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);

  const last = frames.length - 1;
  const frame = frames[Math.min(index, last)];

  useEffect(() => {
    if (!playing) return;
    if (index >= last) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setIndex((i) => Math.min(i + 1, last)), 800 / speed);
    return () => clearTimeout(t);
  }, [playing, index, last, speed]);

  const caption = frame.event ? describeEvent(frame.event, log.units) : "Initial positions after setup.";
  const recent = useMemo(() => {
    const out: { i: number; round: number; text: string }[] = [];
    for (let i = Math.min(index, last); i > 0 && out.length < 8; i--) {
      const f = frames[i];
      if (f.event) out.push({ i, round: f.round, text: describeEvent(f.event, log.units) });
    }
    return out;
  }, [frames, index, last, log.units]);

  const step = (to: number) => {
    setPlaying(false);
    setIndex(Math.max(0, Math.min(last, to)));
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,560px)_1fr]">
      <div>
        <div className="mb-3 flex items-center justify-between gap-3">
          <span className="chip border-amber-500/50 text-amber-200">
            Round {frame.round === 0 ? "—" : frame.round} / 20
          </span>
          <span className="text-xs text-slate-500">
            step {index} / {last}
          </span>
        </div>
        <MapGrid map={log.map} units={frame.units} marks={frame.highlight} />
        <p className="panel mt-3 min-h-[3rem] px-4 py-2.5 text-base" aria-live="polite">
          {caption}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-secondary px-3" onClick={() => step(0)} aria-label="Restart">
            ⏮
          </button>
          <button type="button" className="btn btn-secondary px-3" disabled={index === 0} onClick={() => step(index - 1)} aria-label="Step back">
            ◀
          </button>
          <button
            type="button"
            className="btn btn-primary min-w-24"
            onClick={() => {
              if (!playing && index >= last) setIndex(0);
              setPlaying((p) => !p);
            }}
          >
            {playing ? "Pause" : "Play"}
          </button>
          <button type="button" className="btn btn-secondary px-3" disabled={index >= last} onClick={() => step(index + 1)} aria-label="Step forward">
            ▶
          </button>
          <div className="ml-auto flex items-center gap-1 text-xs text-slate-400">
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSpeed(s)}
                aria-pressed={speed === s}
                className={`rounded-md px-2 py-1 ${speed === s ? "bg-amber-400/15 text-amber-200" : "bg-slate-800 hover:bg-slate-700"}`}
              >
                {s}×
              </button>
            ))}
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={last}
          value={index}
          onChange={(e) => step(Number(e.target.value))}
          aria-label="Replay position"
          className="mt-3 w-full accent-amber-400"
        />
      </div>

      <div className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <Roster side="A" start={log.units} now={frame.units} />
          <Roster side="B" start={log.units} now={frame.units} />
        </div>
        <div className="panel p-4">
          <h3 className="panel-title text-base">Event log</h3>
          {recent.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">Press play to start the battle.</p>
          ) : (
            <ol className="mt-2 space-y-1.5 text-sm">
              {recent.map((r, k) => (
                <li key={r.i} className={`flex gap-2 ${k === 0 ? "text-slate-100" : "text-slate-400"}`}>
                  <span className="w-8 shrink-0 font-mono text-xs leading-5 text-slate-500">R{r.round}</span>
                  <button type="button" className="text-left hover:text-amber-200" onClick={() => step(r.i)}>
                    {r.text}
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}

function Roster({ side, start, now }: { side: Side; start: readonly Unit[]; now: readonly Unit[] }) {
  const units = start.filter((u) => u.side === side);
  const total = units.reduce((s, u) => s + (now.find((n) => n.id === u.id)?.hp ?? 0), 0);
  return (
    <div className={`panel p-3 ${side === "A" ? "bg-sky-950/30" : "bg-rose-950/30"}`}>
      <div className="flex items-center justify-between">
        <span className={`font-display font-semibold ${side === "A" ? "text-sky-300" : "text-rose-300"}`}>Player {side}</span>
        <span className="font-mono text-xs text-slate-400">{total} HP</span>
      </div>
      <ul className="mt-2 space-y-1.5">
        {units.map((u) => {
          const cur = now.find((n) => n.id === u.id);
          const hp = cur?.hp ?? 0;
          return (
            <li key={u.id} className={`flex items-center gap-2 ${cur ? "" : "opacity-40 grayscale"}`}>
              <UnitMedal kind={u.kind} hero={u.hero} side={u.side} className="h-7 w-7 shrink-0" />
              <span className="min-w-0 flex-1 truncate text-xs text-slate-300">{unitName(u)}</span>
              <span className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-800">
                <span
                  className="block h-full rounded-full bg-emerald-400"
                  style={{ width: `${(hp / u.maxHp) * 100}%` }}
                />
              </span>
              <span className="w-9 text-right font-mono text-[11px] text-slate-400">
                {hp}/{u.maxHp}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import type { BattleLog } from "@fogline/engine";
import { MapGrid } from "@/components/MapGrid";
import { describeEvent, replayFrames } from "@/lib/replay";

const REASON_TEXT: Record<string, string> = {
  hero: "a hero fell",
  wipe: "one army was wiped out",
  hp: "most remaining HP after round 20",
  draw: "equal remaining HP after round 20",
};

export function BattleSummary({ log }: { log: BattleLog }) {
  const { outcome, reason, hpA, hpB } = log.result;
  const headline = outcome === 3 ? "Draw" : outcome === 1 ? "Player A wins" : "Player B wins";
  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900 p-4">
      <p className="text-lg font-semibold">{headline}</p>
      <p className="text-sm text-slate-300">Decided by: {REASON_TEXT[reason] ?? reason}.</p>
      <p className="mt-1 text-sm text-slate-400">
        Remaining HP: <span className="text-sky-300">A {hpA}</span> · <span className="text-rose-300">B {hpB}</span>
      </p>
      {log.setup.length > 0 && (
        <p className="mt-1 text-xs text-slate-500">
          Setup: {log.setup.length} unit{log.setup.length > 1 ? "s were" : " was"} removed before round 1 (water or
          shared tile).
        </p>
      )}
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
  const btn =
    "rounded-md border border-slate-600 bg-slate-800 px-3 py-1.5 text-sm font-medium hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className="grid gap-4 md:grid-cols-[auto_1fr]">
      <MapGrid map={log.map} units={frame.units} marks={frame.highlight} />
      <div>
        <p className="text-sm text-slate-400">
          Round {frame.round === 0 ? "—" : frame.round} · step {index} / {last}
        </p>
        <p
          className="mt-2 min-h-[3rem] rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-base"
          aria-live="polite"
        >
          {caption}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={btn}
            onClick={() => {
              setPlaying(false);
              setIndex(0);
            }}
          >
            Restart
          </button>
          <button
            type="button"
            className={btn}
            disabled={index === 0}
            onClick={() => {
              setPlaying(false);
              setIndex((i) => Math.max(0, i - 1));
            }}
          >
            ◀ Step back
          </button>
          <button
            type="button"
            className="rounded-md bg-emerald-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-emerald-500"
            onClick={() => {
              if (!playing && index >= last) setIndex(0);
              setPlaying((p) => !p);
            }}
          >
            {playing ? "Pause" : "Play"}
          </button>
          <button
            type="button"
            className={btn}
            disabled={index >= last}
            onClick={() => {
              setPlaying(false);
              setIndex((i) => Math.min(last, i + 1));
            }}
          >
            Step forward ▶
          </button>
        </div>
        <div className="mt-3 flex items-center gap-2 text-sm text-slate-400">
          Speed
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSpeed(s)}
              aria-pressed={speed === s}
              className={`rounded px-2 py-1 ${speed === s ? "bg-slate-600 text-white" : "bg-slate-800 hover:bg-slate-700"}`}
            >
              {s}×
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

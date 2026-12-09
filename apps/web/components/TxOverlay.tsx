"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef } from "react";
import { txUrl } from "@/lib/chain";
import { shortHash } from "@/lib/format";
import { txCenter, useTxCenter, type ActiveTx, type Toast } from "@/lib/txCenter";

const GOLD = "#f6d77b";
const GREEN = "#34d399";
const RED = "#f43f5e";

function TxLink({ hash }: { hash: `0x${string}` }) {
  const url = txUrl(hash);
  if (!url) return <span className="font-mono">{shortHash(hash)}</span>;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="font-mono text-amber-200 underline underline-offset-2 hover:text-amber-100">
      {shortHash(hash)} ↗
    </a>
  );
}

/** The Fogline emblem inside a progress ring. The emblem sits fully inside the ring's inner circle. */
export function SealRing({ progress, tone, spinning, size = 176 }: { progress: number; tone: "busy" | "done" | "error"; spinning: boolean; size?: number }) {
  const r = 72;
  const c = 2 * Math.PI * r;
  const color = tone === "error" ? RED : tone === "done" ? GREEN : GOLD;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox="0 0 160 160" className="absolute inset-0 -rotate-90">
        <circle cx="80" cy="80" r={r} stroke="rgba(246,215,123,.14)" strokeWidth="7" fill="none" />
        <circle
          cx="80"
          cy="80"
          r={r}
          stroke={color}
          strokeWidth="7"
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, Math.max(0.04, progress)))}
          style={{ transition: "stroke-dashoffset .6s ease, stroke .3s" }}
        />
      </svg>
      {spinning && (
        <svg viewBox="0 0 160 160" className="absolute inset-0 animate-[spin_2.4s_linear_infinite]" aria-hidden>
          <circle cx="80" cy="80" r="60" stroke="rgba(246,215,123,.45)" strokeWidth="2" fill="none" strokeLinecap="round" strokeDasharray="60 317" />
        </svg>
      )}
      <div className="absolute inset-[27%] flex items-center justify-center rounded-full">
        <img src="/brand/emblem.png" alt="" className={`max-h-full max-w-full object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,.6)] ${spinning ? "animate-pulse" : ""}`} />
      </div>
    </div>
  );
}

function TxDialog({ tx }: { tx: ActiveTx }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) {
      d.showModal();
      // focus the dialog itself, not the first link inside it
      d.focus();
    }
  }, []);
  const done = tx.step >= tx.steps.length;
  const failed = !!tx.error;
  const current = done ? null : tx.steps[tx.step];
  const progress = done ? 1 : (tx.step + 0.5) / tx.steps.length;
  const close = () => txCenter.close(tx.id);
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby="txTitle"
      onCancel={(e) => {
        // Esc closes only when nothing is pending anymore
        if (!failed && !done) e.preventDefault();
        else close();
      }}
      className="m-auto outline-none w-[min(420px,calc(100%-2rem))] max-w-none overflow-visible border-0 bg-transparent p-0 text-slate-100 backdrop:bg-slate-950/75 backdrop:backdrop-blur-[2px]"
    >
      <div className="panel p-7 text-center" style={{ background: "linear-gradient(180deg, rgba(20,34,74,.98), rgba(10,20,48,.99))" }}>
        <p className="font-display text-sm font-semibold tracking-wide text-amber-200/80">{tx.title}</p>
        <div className="mt-4 flex justify-center">
          <SealRing progress={progress} tone={failed ? "error" : done ? "done" : "busy"} spinning={!failed && !done} />
        </div>
        <h2 id="txTitle" className="mt-4 font-display text-xl font-semibold text-amber-100">
          {failed ? "That did not go through" : done ? tx.doneTitle : current!.title}
        </h2>
        <p className="mt-1 text-sm text-slate-400" role="status" aria-live="polite">
          {failed ? tx.error : done ? tx.doneDetail || "Confirmed onchain." : current!.detail}
        </p>
        {tx.hash && (
          <p className="mt-2 text-sm text-slate-400">
            Tx <TxLink hash={tx.hash} />
          </p>
        )}
        <ol className="mt-4 flex justify-center gap-2" aria-label="Steps">
          {tx.steps.map((s, i) => (
            <li
              key={s.title}
              title={s.title}
              className={`h-2 rounded-full transition-all duration-300 ${
                i < tx.step || done ? "w-2 bg-emerald-400" : i === tx.step ? `w-6 ${failed ? "bg-rose-400" : "bg-amber-300"}` : "w-2 bg-slate-600"
              }`}
            >
              <span className="sr-only">{s.title}</span>
            </li>
          ))}
        </ol>
        {failed ? (
          <button type="button" className="btn btn-secondary mt-5" onClick={close}>
            Close
          </button>
        ) : (
          !done && <p className="mt-5 text-xs text-slate-500">Closing the tab does not cancel a transaction that was already sent.</p>
        )}
      </div>
    </dialog>
  );
}

function ToastPill({ t }: { t: Toast }) {
  const ring = t.kind === "ok" ? GREEN : t.kind === "error" ? RED : GOLD;
  return (
    <div role="status" className="panel pointer-events-auto flex w-[min(360px,calc(100vw-2rem))] items-center gap-3 rounded-full py-2 pl-2 pr-3 animate-[toastin_.35s_ease-out]" style={{ background: "linear-gradient(180deg, rgba(20,34,74,.97), rgba(10,20,48,.98))" }}>
      <span className="relative flex h-11 w-11 flex-none items-center justify-center rounded-full" style={{ boxShadow: `inset 0 0 0 3px ${ring}` }}>
        <img src="/brand/emblem.png" alt="" className="h-6 w-6 object-contain" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-sm font-semibold text-amber-100">{t.title}</p>
        {(t.text || t.hash) && (
          <p className="truncate text-xs text-slate-400">
            {t.text}
            {t.text && t.hash && " · "}
            {t.hash && <TxLink hash={t.hash} />}
          </p>
        )}
      </div>
      <button type="button" aria-label="Dismiss" className="px-1 text-lg leading-none text-slate-500 hover:text-slate-200" onClick={() => txCenter.dismiss(t.id)}>
        ×
      </button>
    </div>
  );
}

/** Renders the transaction step dialog and the toasts; mounted once in the layout. */
export function TxOverlay() {
  const { active, toasts } = useTxCenter();
  return (
    <>
      {active && <TxDialog key={active.id} tx={active} />}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex flex-col items-end gap-2">
        {toasts.map((t) => (
          <ToastPill key={t.id} t={t} />
        ))}
      </div>
    </>
  );
}

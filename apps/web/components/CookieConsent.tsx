"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { CONSENT_KEY, hasDecision, OPEN_SETTINGS_EVENT, writeDecision } from "@/lib/consent";

/** What Fogline keeps in the browser. All of it is needed for the game to work; nothing tracks. */
const STORAGE = [
  ["wagmi.store, wagmi.recentConnectorId, wagmi.injected.connected", "Remembers your wallet connection, so you stay connected on reload", "until you disconnect"],
  ["fogline:placement:<duel>:<address>", "Your own sealed army, so you can see it again after sealing. Never sent anywhere", "until you clear it"],
  ["fogline:sound", "Only set when you mute the replay sound", "until you unmute"],
  [CONSENT_KEY, "That you have seen this notice", "6 months"],
] as const;

export function CookieConsent() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [banner, setBanner] = useState(false);

  // first visit (or expired decision): show the banner
  useEffect(() => {
    if (!hasDecision()) setBanner(true);
  }, []);

  const openPrefs = useCallback(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);
  const closePrefs = () => dialog.current?.close();

  useEffect(() => {
    window.addEventListener(OPEN_SETTINGS_EVENT, openPrefs);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, openPrefs);
  }, [openPrefs]);

  const accept = () => {
    writeDecision();
    setBanner(false);
    closePrefs();
  };

  return (
    <>
      {banner && (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="ccTitle"
          aria-describedby="ccText"
          className="panel fixed bottom-4 left-1/2 z-50 grid w-[min(880px,calc(100%-2rem))] -translate-x-1/2 items-center gap-4 p-5 md:grid-cols-[1fr_auto] md:gap-8"
          style={{ background: "linear-gradient(180deg, rgba(20,34,74,.97), rgba(10,20,48,.98))" }}
        >
          <div>
            <p className="chip">Cookies &amp; storage</p>
            <h2 id="ccTitle" className="mt-2 font-display text-lg font-semibold text-amber-100">
              No tracking in the fog
            </h2>
            <p id="ccText" className="mt-1 text-sm text-slate-300">
              Fogline sets no cookies and loads no analytics or ads. Your browser only keeps your wallet connection,
              your own sealed army and this choice.{" "}
              <Link href="/privacy" className="text-amber-200 underline underline-offset-2">
                Details in the privacy policy.
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 md:flex-col md:items-stretch">
            <button type="button" className="btn btn-primary" onClick={accept}>
              Got it
            </button>
            <button type="button" className="text-sm text-slate-400 underline underline-offset-2 hover:text-slate-200" onClick={openPrefs}>
              What is stored?
            </button>
          </div>
        </div>
      )}

      <dialog
        ref={dialog}
        aria-labelledby="ccPrefsTitle"
        className="m-auto w-[min(640px,calc(100%-2rem))] max-w-none rounded-xl border border-amber-300/25 bg-slate-950 p-0 text-slate-100 shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm"
        onClick={(e) => {
          if (e.target === dialog.current) closePrefs(); // backdrop click
        }}
      >
        <div className="flex items-center justify-between border-b border-amber-300/15 px-5 py-4">
          <h2 id="ccPrefsTitle" className="font-display text-xl font-semibold text-amber-100">
            Cookie settings
          </h2>
          <button type="button" aria-label="Close dialog" className="text-2xl leading-none text-slate-400 hover:text-slate-100" onClick={closePrefs}>
            ×
          </button>
        </div>
        <div className="max-h-[60vh] space-y-4 overflow-auto px-5 py-4 text-sm text-slate-300">
          <p>
            Fogline uses no cookies and no third-party tracking. It keeps a few entries in your browser&apos;s local
            storage, all of them strictly necessary for the game. There is nothing optional to switch on or off.
          </p>
          <div className="grid gap-1.5">
            {STORAGE.map(([key, what, how]) => (
              <div key={key} className="grid gap-1 rounded-lg bg-slate-900/70 px-3 py-2 sm:grid-cols-[1.2fr_2fr_auto] sm:gap-3">
                <code className="break-all font-mono text-xs text-amber-100">{key}</code>
                <span>{what}</span>
                <span className="text-xs text-slate-400">{how}</span>
              </div>
            ))}
          </div>
          <p>
            To encrypt your army and to read the chain, your browser talks to the Zama relayer and a Sepolia RPC node.
            Details are in the{" "}
            <Link href="/privacy" onClick={closePrefs} className="text-amber-200 underline underline-offset-2">
              privacy policy (Datenschutzerklärung)
            </Link>
            . Questions: <a href="mailto:info@moon-labs.io" className="text-amber-200 underline underline-offset-2">info@moon-labs.io</a>.
          </p>
        </div>
        <div className="flex justify-end border-t border-amber-300/15 px-5 py-3">
          <button type="button" className="btn btn-primary" onClick={accept}>
            Got it
          </button>
        </div>
      </dialog>
    </>
  );
}

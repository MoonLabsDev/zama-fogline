"use client";

import { useSyncExternalStore } from "react";

/* Battle sound effects for the replay. Files live in public/sfx; the mute choice is kept in localStorage. */

export type Sfx = "melee-slash" | "melee-heavy" | "arrow-shot" | "arrow-hit" | "heal" | "kill" | "victory" | "defeat";

/** Short transient hits came out quieter than heal and the stings, so they get more gain. */
const VOLUME: Record<Sfx, number> = {
  "melee-slash": 0.9,
  "melee-heavy": 0.9,
  "arrow-shot": 1,
  "arrow-hit": 1,
  heal: 0.5,
  kill: 0.9,
  victory: 0.55,
  defeat: 0.55,
};

export const SOUND_KEY = "fogline:sound";
const listeners = new Set<() => void>();
const cache = new Map<Sfx, HTMLAudioElement>();

function readMuted(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) === "off";
  } catch {
    return false;
  }
}

export function setMuted(muted: boolean) {
  try {
    if (muted) localStorage.setItem(SOUND_KEY, "off");
    else localStorage.removeItem(SOUND_KEY);
  } catch {
    /* storage blocked: the choice only lasts for this page */
  }
  listeners.forEach((l) => l());
}

export function useMuted(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    readMuted,
    () => true,
  );
}

/** Plays one effect; overlapping plays of the same effect are fine (cloned node). */
export function playSfx(name: Sfx, rate = 1) {
  if (typeof window === "undefined" || readMuted()) return;
  let base = cache.get(name);
  if (!base) {
    base = new Audio(`/sfx/${name}.mp3`);
    base.preload = "auto";
    cache.set(name, base);
  }
  const a = base.cloneNode() as HTMLAudioElement;
  a.volume = VOLUME[name];
  a.playbackRate = rate;
  // Autoplay rules can reject before the first user gesture; the replay starts on a click, so this is rare.
  a.play().catch(() => {});
}

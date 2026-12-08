"use client";

import { useQuery } from "@tanstack/react-query";
import { useAccount } from "wagmi";
import { sameAddress, shortAddress } from "@/lib/format";
import type { PlayerDto } from "@/lib/types";

async function fetchLeaderboard(): Promise<PlayerDto[]> {
  const res = await fetch("/api/leaderboard");
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }
  return (await res.json()).players;
}

export default function LeaderboardPage() {
  const { address } = useAccount();
  const q = useQuery({ queryKey: ["leaderboard"], queryFn: fetchLeaderboard, refetchInterval: 10_000 });

  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 pt-8">
      <header className="flex items-center gap-4">
        <TrophyIcon />
        <div>
          <h1 className="text-[#f6d77b] [text-shadow:0_2px_0_#6b4a0f] font-display text-3xl font-bold tracking-wide">Leaderboard</h1>
          <p className="text-sm text-slate-400">Win 3 points, draw 1, loss 0. Awarded onchain after every duel.</p>
        </div>
      </header>
      {q.isPending && <p className="mt-6 text-slate-400">Loading…</p>}
      {q.error && <p className="mt-6 text-rose-300">Could not load the leaderboard: {q.error.message}</p>}
      {q.data && q.data.length === 0 && <p className="panel mt-6 px-5 py-6 text-slate-400">No finished duels yet.</p>}
      {q.data && q.data.length > 0 && <Board players={q.data} me={address} />}
    </main>
  );
}

const GOLD = "#f5b544";
const MEDAL = [GOLD, "#cbd5e1", "#d08a4f"];
const HEROES = ["bulwark", "falcon-eye", "field-medic", "standard-bearer", "storm-rider"];

/** A stable hero portrait per address, so every player has a face. */
const heroOf = (a: string) => HEROES[parseInt(a.slice(2, 6), 16) % HEROES.length];
const games = (p: PlayerDto) => p.wins + p.draws + p.losses;
const winRate = (p: PlayerDto) => (games(p) ? Math.round((p.wins / games(p)) * 100) : 0);

function Board({ players, me }: { players: PlayerDto[]; me?: string }) {
  const [top, ...rest] = players;
  return (
    <div className="mt-6 grid gap-5 lg:grid-cols-[320px_1fr]">
      <ChampionCard p={top} me={sameAddress(me, top.address)} />
      <ol className="grid content-start gap-2">
        {rest.length === 0 && (
          <li className="panel px-5 py-6 text-sm text-slate-400">No challengers yet. Play a duel to take the crown.</li>
        )}
        {rest.map((p, i) => {
          const rank = i + 2;
          const color = MEDAL[rank - 1];
          const mine = sameAddress(me, p.address);
          const big = rank <= 3;
          return (
            <li
              key={p.address}
              className={`flex items-center gap-3 rounded-xl border px-4 ${big ? "py-3" : "py-2"} ${mine ? "border-sky-500/60 bg-sky-500/10" : "border-slate-800 bg-slate-900/70"}`}
            >
              <span className="w-7 text-center font-display text-lg font-bold" style={{ color: color ?? "#64748b" }}>
                {rank}
              </span>
              <Portrait address={p.address} size={big ? 44 : 32} ring={color} />
              <div className="min-w-0">
                <div className="font-mono text-sm text-slate-200" title={p.address}>
                  {shortAddress(p.address)}
                  {mine && <span className="chip ml-2 font-sans text-sky-200">you</span>}
                </div>
                <WdlBar p={p} />
              </div>
              <span className="ml-auto hidden text-xs text-slate-500 sm:inline">
                {p.wins}W · {p.draws}D · {p.losses}L
              </span>
              <span className="w-12 text-right font-display text-xl font-bold text-amber-300">{p.points}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function ChampionCard({ p, me }: { p: PlayerDto; me: boolean }) {
  return (
    <div
      className="relative overflow-hidden rounded-2xl border-2 p-5"
      style={{ borderColor: GOLD, boxShadow: `0 0 50px ${GOLD}33` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/art/card/hero-${heroOf(p.address)}-a.webp`} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/70 to-transparent" />
      <div className="relative flex h-full min-h-[380px] flex-col justify-end">
        <span className="chip w-fit border-amber-400/60 text-amber-200">
          <CrownIcon /> Reigning champion
        </span>
        <span className="mt-3 font-mono text-sm text-slate-200" title={p.address}>
          {shortAddress(p.address)}
          {me && <span className="chip ml-2 font-sans text-sky-200">you</span>}
        </span>
        <span className="font-display text-5xl font-bold text-amber-200">{p.points}</span>
        <span className="text-xs uppercase tracking-widest text-slate-400">points</span>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          {(
            [
              ["Wins", p.wins],
              ["Win rate", `${winRate(p)}%`],
              ["Duels", games(p)],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="rounded-lg bg-slate-900/80 py-2">
              <div className="font-display text-lg font-bold text-slate-100">{value}</div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500">{label}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Portrait({ address, size, ring }: { address: string; size: number; ring?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/art/medal/hero-${heroOf(address)}-a.webp`}
      alt=""
      className="shrink-0 rounded-full object-cover"
      style={{ width: size, height: size, boxShadow: ring ? `0 0 0 2px ${ring}` : undefined }}
    />
  );
}

function WdlBar({ p }: { p: PlayerDto }) {
  const g = games(p) || 1;
  return (
    <div className="mt-1 flex h-1.5 w-32 overflow-hidden rounded-full bg-slate-800" title={`${p.wins} wins, ${p.draws} draws, ${p.losses} losses`}>
      <span style={{ width: `${(p.wins / g) * 100}%` }} className="bg-emerald-400" />
      <span style={{ width: `${(p.draws / g) * 100}%` }} className="bg-slate-400" />
      <span style={{ width: `${(p.losses / g) * 100}%` }} className="bg-rose-500" />
    </div>
  );
}

function CrownIcon() {
  return (
    <svg viewBox="0 0 40 20" className="h-3 w-5" aria-hidden>
      <path d="M2 18 6 4l8 8 6-10 6 10 8-8 4 14Z" fill={GOLD} />
    </svg>
  );
}

function TrophyIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-12 w-12 shrink-0" aria-hidden>
      <path d="M14 6h20v10c0 7-4 12-10 12S14 23 14 16z" fill="#f5b544" />
      <path d="M14 10H7c0 7 3 10 8 10M34 10h7c0 7-3 10-8 10" fill="none" stroke="#f5b544" strokeWidth="3" />
      <path d="M21 28h6v7h-6z" fill="#c98a1e" />
      <path d="M15 35h18v6H15z" fill="#f5b544" />
    </svg>
  );
}

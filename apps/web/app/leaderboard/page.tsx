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
    <main className="mx-auto max-w-4xl px-4 pb-16 pt-8">
      <header className="flex items-center gap-4">
        <TrophyIcon />
        <div>
          <h1 className="font-display text-3xl font-bold tracking-wide">Leaderboard</h1>
          <p className="text-sm text-slate-400">Win 3 points, draw 1, loss 0. Awarded onchain after every duel.</p>
        </div>
      </header>
      {q.isPending && <p className="mt-6 text-slate-400">Loading…</p>}
      {q.error && <p className="mt-6 text-rose-300">Could not load the leaderboard: {q.error.message}</p>}
      {q.data && q.data.length === 0 && <p className="panel mt-6 px-5 py-6 text-slate-400">No finished duels yet.</p>}
      {q.data && q.data.length > 0 && (
        <div className="panel mt-6 overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-slate-400">
              <tr className="border-b border-slate-700">
                <th className="px-4 py-3">Rank</th>
                <th className="px-4 py-3">Player</th>
                <th className="px-4 py-3 text-right">W</th>
                <th className="px-4 py-3 text-right">D</th>
                <th className="px-4 py-3 text-right">L</th>
                <th className="px-4 py-3 text-right">Points</th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((p, i) => {
                const me = sameAddress(address, p.address);
                return (
                  <tr
                    key={p.address}
                    className={`border-b border-slate-800/80 last:border-0 ${me ? "bg-sky-500/10 outline outline-1 -outline-offset-1 outline-sky-500/50" : ""}`}
                  >
                    <td className="px-4 py-3">
                      <RankBadge rank={i + 1} />
                    </td>
                    <td className="px-4 py-3 font-mono" title={p.address}>
                      {shortAddress(p.address)}
                      {me && <span className="chip ml-2 font-sans text-sky-200">you</span>}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-300">{p.wins}</td>
                    <td className="px-4 py-3 text-right text-slate-300">{p.draws}</td>
                    <td className="px-4 py-3 text-right text-slate-300">{p.losses}</td>
                    <td className="px-4 py-3 text-right font-display text-base font-bold text-amber-300">{p.points}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}

const MEDAL = ["#f5b544", "#cbd5e1", "#d08a4f"];

function RankBadge({ rank }: { rank: number }) {
  const color = MEDAL[rank - 1];
  if (!color) return <span className="inline-block w-7 text-center text-slate-400">{rank}</span>;
  return (
    <span
      className="inline-flex h-7 w-7 items-center justify-center rounded-full border-2 font-display text-xs font-bold"
      style={{ borderColor: color, color }}
    >
      {rank}
    </span>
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

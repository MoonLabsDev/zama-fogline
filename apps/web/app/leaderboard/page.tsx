"use client";

import { useQuery } from "@tanstack/react-query";
import { useAccount } from "wagmi";
import { ConnectButton } from "@/components/ConnectButton";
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
    <main className="mx-auto max-w-3xl px-4 py-8">
      <header className="flex items-start justify-between gap-4">
        <h1 className="text-2xl font-bold">Leaderboard</h1>
        <ConnectButton />
      </header>
      {q.isPending && <p className="mt-6 text-slate-400">Loading…</p>}
      {q.error && <p className="mt-6 text-rose-300">Could not load the leaderboard: {q.error.message}</p>}
      {q.data && q.data.length === 0 && <p className="mt-6 text-slate-400">No finished duels yet.</p>}
      {q.data && q.data.length > 0 && (
        <table className="mt-6 w-full text-left text-sm">
          <thead className="text-slate-400">
            <tr className="border-b border-slate-700">
              <th className="py-2 pr-2">Rank</th>
              <th className="py-2 pr-2">Player</th>
              <th className="py-2 pr-2 text-right">Points</th>
              <th className="py-2 pr-2 text-right">W</th>
              <th className="py-2 pr-2 text-right">D</th>
              <th className="py-2 text-right">L</th>
            </tr>
          </thead>
          <tbody>
            {q.data.map((p, i) => {
              const me = sameAddress(address, p.address);
              return (
                <tr key={p.address} className={`border-b border-slate-800 ${me ? "bg-sky-950/60 font-semibold" : ""}`}>
                  <td className="py-2 pr-2">{i + 1}</td>
                  <td className="py-2 pr-2 font-mono" title={p.address}>
                    {shortAddress(p.address)}
                    {me && <span className="ml-2 rounded bg-slate-700 px-1.5 py-0.5 font-sans text-xs">you</span>}
                  </td>
                  <td className="py-2 pr-2 text-right">{p.points}</td>
                  <td className="py-2 pr-2 text-right">{p.wins}</td>
                  <td className="py-2 pr-2 text-right">{p.draws}</td>
                  <td className="py-2 text-right">{p.losses}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </main>
  );
}

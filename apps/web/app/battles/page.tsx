"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useAccount } from "wagmi";
import { MiniMap } from "@/components/MiniMap";
import { sameAddress, shortAddress } from "@/lib/format";
import type { DuelDto } from "@/lib/types";

async function fetchBattles(): Promise<DuelDto[]> {
  const res = await fetch("/api/duels?status=resolved");
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }
  return (await res.json()).duels as DuelDto[];
}

export default function BattlesPage() {
  const { address } = useAccount();
  const q = useQuery({ queryKey: ["duels", "resolved"], queryFn: fetchBattles, refetchInterval: 10_000 });

  return (
    <main className="mx-auto max-w-6xl px-4 pb-16 pt-8">
      <header>
        <h1 className="font-display text-3xl font-bold tracking-wide text-[#f6d77b] [text-shadow:0_2px_0_#6b4a0f]">Battles</h1>
        <p className="mt-1 text-sm text-slate-400">
          Every finished duel, newest first. Open one to watch the replay and verify it against the chain.
        </p>
      </header>
      {q.isPending && <p className="mt-6 text-slate-400">Loading…</p>}
      {q.error && <p className="mt-6 text-rose-300">Could not load battles: {q.error.message}</p>}
      {q.data && q.data.length === 0 && <p className="panel mt-6 px-5 py-6 text-slate-400">No finished battles yet.</p>}
      {q.data && q.data.length > 0 && (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {q.data.map((d) => (
            <BattleCard key={d.id} d={d} me={address} />
          ))}
        </ul>
      )}
      <p className="mt-10 text-xs text-slate-500">Shows the latest 50 battles from the indexer.</p>
    </main>
  );
}

function BattleCard({ d, me }: { d: DuelDto; me?: string }) {
  const winner = d.outcome === 1 ? "A" : d.outcome === 2 ? "B" : null;
  const mine = sameAddress(d.playerA, me) || (!!d.playerB && sameAddress(d.playerB, me));
  const result = winner ? (d.forfeit ? "Won by forfeit" : "Victory") : "Draw";
  return (
    <li className={`panel flex gap-3 p-3 transition hover:border-slate-500 ${mine ? "border-amber-400/40" : ""}`}>
      <Link href={`/duel/${d.id}`} className="shrink-0" aria-label={`Open battle #${d.id}`}>
        <MiniMap mapSeed={d.mapSeed} className="w-24" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-baseline justify-between gap-2">
          <Link href={`/duel/${d.id}`} className="font-display font-semibold hover:text-amber-200">
            Duel #{d.id}
          </Link>
          {mine && <span className="text-xs text-amber-300">You played</span>}
        </div>
        <Player address={d.playerA} won={winner === "A"} draw={!winner} me={me} />
        {d.playerB && <Player address={d.playerB} won={winner === "B"} draw={!winner} me={me} />}
        <span className="mt-1 text-xs text-slate-400">{result}</span>
        <div className="mt-auto flex justify-end pt-2">
          <Link href={`/duel/${d.id}`} className="btn btn-secondary px-4 py-1.5">
            {d.forfeit ? "Details" : "Watch replay"}
          </Link>
        </div>
      </div>
    </li>
  );
}

function Player({ address, won, draw, me }: { address: string; won: boolean; draw: boolean; me?: string }) {
  const tone = draw ? "text-slate-300" : won ? "text-amber-200" : "text-slate-500";
  return (
    <span className={`mt-1 flex items-center gap-1.5 truncate font-mono text-xs ${tone}`}>
      <span aria-hidden className="w-3 text-center">{won ? "★" : draw ? "=" : "·"}</span>
      {shortAddress(address)}
      {sameAddress(address, me) && <span className="font-sans text-slate-400">(you)</span>}
      <span className="sr-only">{won ? "winner" : draw ? "draw" : "defeated"}</span>
    </span>
  );
}

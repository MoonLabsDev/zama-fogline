"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAccount } from "wagmi";
import { appChain } from "@/lib/chain";
import { isAddress, parseEventLogs, type TransactionReceipt } from "viem";
import { FogOfWar } from "@/components/FogOfWar";
import { MiniMap } from "@/components/MiniMap";
import { TxProgress, txBusyLabel } from "@/components/TxProgress";
import { tokenSrc } from "@/lib/art";
import { foglineDuelsAbi } from "@/lib/contract";
import { sameAddress, shortAddress, ZERO_ADDRESS } from "@/lib/format";
import { useContractTx } from "@/lib/useContractTx";
import { FaucetHint } from "@/components/FaucetHint";
import { needsMyPlacement } from "@/lib/awaiting";
import type { DuelDto } from "@/lib/types";

const STATUS_LABEL: Record<DuelDto["status"], string> = {
  open: "Open",
  placing: "Placing",
  sealed: "Sealed",
  resolved: "Resolved",
  cancelled: "Cancelled",
};

async function fetchDuels(query: string): Promise<DuelDto[]> {
  const res = await fetch(`/api/duels?${query}`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }
  return (await res.json()).duels as DuelDto[];
}

function duelIdFromReceipt(receipt: TransactionReceipt): bigint | null {
  const logs = parseEventLogs({ abi: foglineDuelsAbi, eventName: "DuelCreated", logs: receipt.logs });
  return logs[0]?.args.id ?? null;
}

export default function Lobby() {
  const router = useRouter();
  const { address, isConnected, chainId } = useAccount();
  const ready = isConnected && chainId === appChain.id;

  const create = useContractTx();
  const [creating, setCreating] = useState<"open" | "challenge" | null>(null);
  const join = useContractTx();
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [challenge, setChallenge] = useState("");

  const challengeError =
    challenge === ""
      ? null
      : !isAddress(challenge)
        ? "Enter a valid address (0x…)."
        : sameAddress(challenge, address)
          ? "You cannot challenge yourself."
          : challenge.toLowerCase() === ZERO_ADDRESS
            ? "Use “Create open duel” for an open duel."
            : null;

  const open = useQuery({
    queryKey: ["duels", "open"],
    queryFn: () => fetchDuels("status=open"),
    refetchInterval: 5000,
  });
  const mine = useQuery({
    queryKey: ["duels", "mine", address],
    queryFn: () => fetchDuels(`status=mine&address=${address}`),
    enabled: !!address,
    refetchInterval: 5000,
  });

  async function createDuel(opponent: `0x${string}`) {
    const open = opponent === ZERO_ADDRESS;
    setCreating(open ? "open" : "challenge");
    const receipt = await create.run(open ? "Create open duel" : "Send challenge", "createDuel", [opponent], {
      title: open ? "Creating an open duel" : "Sending your challenge",
      doneTitle: open ? "Open duel created" : "Challenge sent",
      doneDetail: open ? "Anyone can join it now." : "Only that address can join.",
    });
    const id = receipt && duelIdFromReceipt(receipt);
    if (id !== null && id !== undefined) router.push(`/duel/${id}`);
  }

  async function joinDuel(id: string) {
    setJoiningId(id);
    const receipt = await join.run(`Join duel #${id}`, "joinDuel", [BigInt(id)], {
      title: `Joining duel #${id}`,
      doneTitle: `Joined duel #${id}`,
      doneDetail: "Place your army before the 24h deadline.",
    });
    if (receipt) router.push(`/duel/${id}`);
  }

  const openDuels = (open.data ?? []).filter((d) => !sameAddress(d.playerA, address));
  const nowSec = Math.floor(Date.now() / 1000);
  const awaiting = (mine.data ?? []).filter((d) => needsMyPlacement(d, address, nowSec));
  const otherMine = (mine.data ?? []).filter((d) => !awaiting.includes(d));

  return (
    <main className="mx-auto max-w-6xl px-4 pb-16">
      <section
        className="relative mt-6 overflow-hidden rounded-2xl border border-amber-300/30 shadow-[inset_0_1px_0_rgba(255,230,160,.12),0_12px_30px_rgba(0,0,0,.45)]"
        style={{ background: "radial-gradient(ellipse at 75% 50%, rgba(140,170,230,.22), transparent 55%), linear-gradient(135deg, #142555, #0a1433)" }}
      >
        <div className="relative grid items-center gap-6 p-6 md:grid-cols-[1.1fr_1fr] md:p-10">
          <div>
            <p className="chip border-amber-500/40 text-amber-200">Confidential tactics on Zama FHEVM</p>
            <h1 className="mt-4 font-display text-4xl font-bold leading-tight tracking-wide text-[#f6d77b] [text-shadow:0_2px_0_#6b4a0f] md:text-5xl">
              Sealed deployment tactics
            </h1>
            <p className="mt-3 max-w-xl text-slate-300">
              Both players see the same map. Each places three troops and a hero in secret. Once both sides are
              sealed, the battle plays out on its own, and anyone can replay and verify it.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={!ready || create.busy}
                onClick={() => createDuel(ZERO_ADDRESS)}
                className="btn btn-primary px-6 py-3 text-base"
              >
                {creating === "open" && <TxProgress state={create.state} />}
                {creating === "open" ? txBusyLabel(create.state, "Create open duel") : "Create open duel"}
              </button>
              <a href="#how" className="btn btn-secondary px-5 py-3 text-base">
                How it works
              </a>
            </div>
            {!ready && (
              <p className="mt-3 text-sm text-slate-400">
                {isConnected ? `Switch to ${appChain.name} to play.` : `Connect a wallet on ${appChain.name} to create or join duels.`}
              </p>
            )}
            <FaucetHint />
          </div>
          <div className="relative mx-auto flex h-56 w-full max-w-md items-end justify-center md:h-72" aria-hidden>
            {/* eslint-disable @next/next/no-img-element -- static decorative art */}
            <img src={tokenSrc("hero", "A", 1)} alt="" className="absolute bottom-0 left-0 aspect-square w-[52%] max-w-[260px] object-cover" style={FADE} />
            <img src={tokenSrc("hero", "B", 4)} alt="" className="absolute bottom-0 right-0 aspect-square w-[52%] max-w-[260px] object-cover" style={FADE} />
            {/* eslint-enable @next/next/no-img-element */}
            <span className="relative mb-10 font-display text-3xl font-bold text-amber-300/90">vs</span>
          </div>
        </div>
        <FogOfWar />
      </section>

      <section className="mt-6 grid gap-4 md:grid-cols-[1fr_1.4fr]">
        <form
          className="panel p-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!challengeError && isAddress(challenge)) createDuel(challenge);
          }}
        >
          <h2 className="panel-title">Challenge an address</h2>
          <p className="mt-1 text-sm text-slate-400">A private duel only that address can join.</p>
          <div className="mt-3 flex gap-2">
            <input
              value={challenge}
              onChange={(e) => setChallenge(e.target.value.trim())}
              placeholder="0x…"
              aria-label="Opponent address"
              aria-invalid={!!challengeError}
              className="input min-w-0 flex-1 font-mono"
            />
            <button
              type="submit"
              disabled={!ready || create.busy || !challenge || !!challengeError}
              className="btn btn-secondary"
            >
              {creating === "challenge" && <TxProgress state={create.state} />}
              {creating === "challenge" ? txBusyLabel(create.state, "Challenge") : "Challenge"}
            </button>
          </div>
          {challengeError && <p className="mt-1 text-xs text-rose-300">{challengeError}</p>}
        </form>

        <div id="how" className="panel grid gap-4 p-5 sm:grid-cols-3">
          {[
            ["1 · Place", "Put 3 troops and 1 of 5 heroes anywhere in your half. Your setup is encrypted in the browser."],
            ["2 · Seal", "When both are in, the contract draws a secret battle seed and opens all three values at once."],
            ["3 · Verify", "The resolver plays the battle. Anyone can replay it from chain data and check the hash."],
          ].map(([t, d]) => (
            <div key={t}>
              <p className="font-display text-sm font-semibold text-amber-200">{t}</p>
              <p className="mt-1 text-sm text-slate-400">{d}</p>
            </div>
          ))}
        </div>
      </section>

      {awaiting.length > 0 && (
        <section className="mt-10" aria-labelledby="your-move">
          <div className="flex items-end justify-between gap-3">
            <h2 id="your-move" className="panel-title text-xl">
              Your move
            </h2>
            <span className="text-sm text-slate-500">
              {awaiting.length} {awaiting.length === 1 ? "duel waits" : "duels wait"} for your army
            </span>
          </div>
          <DuelList
            query={mine}
            duels={awaiting}
            empty=""
            me={address}
            highlight
            action={(d) => (
              <Link href={`/duel/${d.id}`} className="btn btn-primary px-4 py-1.5">
                Place army
              </Link>
            )}
          />
        </section>
      )}

      <section className="mt-10">
        <div className="flex items-end justify-between gap-3">
          <h2 className="panel-title text-xl">Open duels</h2>
          {open.data && <span className="text-sm text-slate-500">{openDuels.length} available</span>}
        </div>
        <DuelList
          query={open}
          duels={openDuels}
          empty="No open duels right now. Create one!"
          action={(d) => (
            <button
              type="button"
              disabled={!ready || join.busy}
              onClick={() => joinDuel(d.id)}
              className="btn btn-primary px-4 py-1.5"
            >
              {joiningId === d.id && <TxProgress state={join.state} />}
              {joiningId === d.id ? txBusyLabel(join.state, "Join") : "Join"}
            </button>
          )}
        />
      </section>

      <section className="mt-10">
        <h2 className="panel-title text-xl">My duels</h2>
        {address ? (
          <DuelList
            query={mine}
            duels={otherMine}
            empty={awaiting.length > 0 ? "No other duels." : "You have no duels yet."}
            me={address}
          />
        ) : (
          <p className="mt-2 text-sm text-slate-400">Connect a wallet to see your duels.</p>
        )}
      </section>

      <p className="mt-10 text-xs text-slate-500">
        Lists come from the indexer and can lag a few seconds behind the chain. A duel page always reads its
        state directly from the contract.
      </p>
    </main>
  );
}

/** Soft round fade so the square renders blend into the banner. */
const FADE = {
  maskImage: "radial-gradient(closest-side, black 62%, transparent 100%)",
  WebkitMaskImage: "radial-gradient(closest-side, black 62%, transparent 100%)",
} as const;

const STATUS_TONE: Record<DuelDto["status"], string> = {
  open: "border-emerald-700/60 text-emerald-300",
  placing: "border-sky-700/60 text-sky-300",
  sealed: "border-amber-600/60 text-amber-300",
  resolved: "border-slate-600 text-slate-300",
  cancelled: "border-slate-700 text-slate-500",
};

function DuelList({
  query,
  duels,
  empty,
  me,
  action,
  highlight,
}: {
  query: { isPending: boolean; error: Error | null };
  duels: DuelDto[];
  empty: string;
  me?: string;
  action?: (d: DuelDto) => ReactNode;
  highlight?: boolean;
}) {
  if (query.isPending) return <p className="mt-3 text-sm text-slate-400">Loading…</p>;
  if (query.error) return <p className="mt-3 text-sm text-rose-300">Could not load duels: {query.error.message}</p>;
  if (duels.length === 0) return <p className="panel mt-3 px-4 py-6 text-center text-sm text-slate-400">{empty}</p>;
  return (
    <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {duels.map((d) => {
        const opponent = me
          ? sameAddress(d.playerA, me)
            ? (d.playerB ?? (d.opponent !== ZERO_ADDRESS ? d.opponent : undefined))
            : d.playerA
          : undefined;
        return (
          <li
            key={d.id}
            className={`panel flex gap-3 p-3 transition hover:border-slate-500 ${highlight ? "border-amber-400/50 shadow-[0_0_18px_rgba(246,215,123,.12)]" : ""}`}
          >
            <Link href={`/duel/${d.id}`} className="shrink-0" aria-label={`Open duel #${d.id}`}>
              <MiniMap mapSeed={d.mapSeed} className="w-24" />
            </Link>
            <div className="flex min-w-0 flex-1 flex-col">
              <Link href={`/duel/${d.id}`} className="font-display font-semibold hover:text-amber-200">
                Duel #{d.id}
              </Link>
              <span className={`chip mt-1 w-fit ${STATUS_TONE[d.status]}`}>{STATUS_LABEL[d.status]}</span>
              {highlight && d.deadline ? (
                <span className="mt-1 text-xs text-amber-200/80">Deadline {new Date(d.deadline * 1000).toLocaleString()}</span>
              ) : null}
              <span className="mt-1 truncate font-mono text-xs text-slate-400">
                {me ? `vs ${opponent ? shortAddress(opponent) : "anyone"}` : `by ${shortAddress(d.playerA)}`}
              </span>
              <div className="mt-auto flex justify-end pt-2">
                {action ? (
                  action(d)
                ) : (
                  <Link href={`/duel/${d.id}`} className="btn btn-secondary px-4 py-1.5">
                    Open
                  </Link>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

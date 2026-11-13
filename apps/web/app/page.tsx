"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAccount } from "wagmi";
import { sepolia } from "wagmi/chains";
import { isAddress, parseEventLogs, type TransactionReceipt } from "viem";
import { ConnectButton } from "@/components/ConnectButton";
import { TxStatus } from "@/components/TxStatus";
import { foglineDuelsAbi } from "@/lib/contract";
import { sameAddress, shortAddress, ZERO_ADDRESS } from "@/lib/format";
import { useContractTx } from "@/lib/useContractTx";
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
  const ready = isConnected && chainId === sepolia.id;

  const create = useContractTx();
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
    const receipt = await create.run(
      opponent === ZERO_ADDRESS ? "Create open duel" : "Send challenge",
      "createDuel",
      [opponent],
    );
    const id = receipt && duelIdFromReceipt(receipt);
    if (id !== null && id !== undefined) router.push(`/duel/${id}`);
  }

  async function joinDuel(id: string) {
    setJoiningId(id);
    const receipt = await join.run(`Join duel #${id}`, "joinDuel", [BigInt(id)]);
    if (receipt) router.push(`/duel/${id}`);
  }

  const openDuels = (open.data ?? []).filter((d) => !sameAddress(d.playerA, address));

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Fogline</h1>
          <p className="mt-1 text-slate-400">
            A tactics duel fought in encrypted fog. Place 3 troops and a hero in secret; the battle plays out once
            both sides are sealed.
          </p>
        </div>
        <ConnectButton />
      </header>

      <section className="mt-8 grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-slate-700 bg-slate-900 p-4">
          <h2 className="font-semibold">Open duel</h2>
          <p className="mt-1 text-sm text-slate-400">Anyone can join. You can place your army right away.</p>
          <button
            type="button"
            disabled={!ready || create.busy}
            onClick={() => createDuel(ZERO_ADDRESS)}
            className="mt-3 rounded-md bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Create open duel
          </button>
        </div>

        <form
          className="rounded-lg border border-slate-700 bg-slate-900 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!challengeError && isAddress(challenge)) createDuel(challenge);
          }}
        >
          <h2 className="font-semibold">Challenge an address</h2>
          <p className="mt-1 text-sm text-slate-400">Only that address can join.</p>
          <div className="mt-3 flex gap-2">
            <input
              value={challenge}
              onChange={(e) => setChallenge(e.target.value.trim())}
              placeholder="0x…"
              aria-label="Opponent address"
              aria-invalid={!!challengeError}
              className="min-w-0 flex-1 rounded-md border border-slate-600 bg-slate-950 px-3 py-2 font-mono text-sm outline-none focus:border-sky-500"
            />
            <button
              type="submit"
              disabled={!ready || create.busy || !challenge || !!challengeError}
              className="rounded-md bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Challenge
            </button>
          </div>
          {challengeError && <p className="mt-1 text-xs text-rose-300">{challengeError}</p>}
        </form>
      </section>
      {!ready && (
        <p className="mt-3 text-sm text-slate-400">
          {isConnected ? "Switch to Sepolia to play." : "Connect a wallet on Sepolia to create or join duels."}
        </p>
      )}
      <TxStatus state={create.state} />

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Open duels</h2>
        <TxStatus state={join.state} />
        <DuelList
          query={open}
          duels={openDuels}
          empty="No open duels right now. Create one!"
          action={(d) => (
            <button
              type="button"
              disabled={!ready || join.busy}
              onClick={() => joinDuel(d.id)}
              className="rounded-md bg-emerald-600 px-3 py-1 text-sm font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {join.busy && joiningId === d.id ? "Joining…" : "Join"}
            </button>
          )}
        />
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">My duels</h2>
        {address ? (
          <DuelList query={mine} duels={mine.data ?? []} empty="You have no duels yet." me={address} />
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

function DuelList({
  query,
  duels,
  empty,
  me,
  action,
}: {
  query: { isPending: boolean; error: Error | null };
  duels: DuelDto[];
  empty: string;
  me?: string;
  action?: (d: DuelDto) => ReactNode;
}) {
  if (query.isPending) return <p className="mt-2 text-sm text-slate-400">Loading…</p>;
  if (query.error) return <p className="mt-2 text-sm text-rose-300">Could not load duels: {query.error.message}</p>;
  if (duels.length === 0) return <p className="mt-2 text-sm text-slate-400">{empty}</p>;
  return (
    <ul className="mt-3 divide-y divide-slate-800 rounded-lg border border-slate-700 bg-slate-900">
      {duels.map((d) => {
        const opponent = me
          ? sameAddress(d.playerA, me)
            ? (d.playerB ?? (d.opponent !== ZERO_ADDRESS ? d.opponent : undefined))
            : d.playerA
          : undefined;
        return (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <Link href={`/duel/${d.id}`} className="flex flex-wrap items-baseline gap-3 hover:text-sky-300">
              <span className="font-semibold">Duel #{d.id}</span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
                {STATUS_LABEL[d.status]}
              </span>
              <span className="text-sm text-slate-400">
                {me
                  ? `vs ${opponent ? shortAddress(opponent) : "anyone"}`
                  : `by ${shortAddress(d.playerA)}`}
              </span>
            </Link>
            {action ? action(d) : (
              <Link href={`/duel/${d.id}`} className="text-sm text-sky-300 hover:underline">
                Open
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

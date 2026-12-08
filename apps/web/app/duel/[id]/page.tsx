"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useAccount, useReadContract } from "wagmi";
import { appChain } from "@/lib/chain";
import {
  decodePlacement,
  encodePlacement,
  generateMap,
  toAbsolute,
  type Placement,
  type Side,
  type UnitKind,
} from "@fogline/engine";
import { MapGrid, UnitMedal, type MapUnit } from "@/components/MapGrid";
import { ReplaySection } from "@/components/ReplaySection";
import { LockIcon, PlacementEditor } from "@/components/PlacementEditor";
import { TxStatus } from "@/components/TxStatus";
import { FOGLINE_ADDRESS, foglineDuelsAbi } from "@/lib/contract";
import { encryptPlacement } from "@/lib/fhe";
import { formatCountdown, sameAddress, shortAddress, ZERO_ADDRESS } from "@/lib/format";
import { cardResults, type CardResult } from "@/lib/result";
import { useContractTx } from "@/lib/useContractTx";
import { verifyDuel } from "@/lib/verify";

const STATUS = { None: 0, Open: 1, Placing: 2, Sealed: 3, Resolved: 4, Cancelled: 5 } as const;
const STATUS_LABEL = ["Unknown", "Open", "Placing", "Sealed", "Resolved", "Cancelled"];
const TROOP_KINDS: readonly UnitKind[] = ["spearman", "rider", "archer"];

function storageKey(id: string, address: string) {
  return `fogline:placement:${id}:${address.toLowerCase()}`;
}

function loadOwnPlacement(id: string, address: string): Placement | null {
  try {
    const raw = window.localStorage.getItem(storageKey(id, address));
    return raw === null ? null : decodePlacement(Number(raw));
  } catch {
    return null;
  }
}

function saveOwnPlacement(id: string, address: string, encoded: number) {
  try {
    window.localStorage.setItem(storageKey(id, address), String(encoded));
  } catch {
    // Storage may be unavailable (private mode); the placement is still sealed onchain.
  }
}

function placementUnits(side: Side, p: Placement): MapUnit[] {
  return p.slots.map((slot, i) => ({
    id: i,
    side,
    kind: i === 3 ? "hero" : TROOP_KINDS[p.troops[i]],
    hero: i === 3 ? p.hero : undefined,
    ...toAbsolute(side, slot),
  }));
}

function useNow(): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export default function DuelPage() {
  const params = useParams<{ id: string }>();
  const rawId = params.id;
  const validId = /^[1-9]\d*$/.test(rawId ?? "");
  const id = validId ? BigInt(rawId) : 0n;

  const { address, isConnected, chainId } = useAccount();
  const ready = isConnected && chainId === appChain.id;
  const now = useNow();

  const duelQuery = useReadContract({
    address: FOGLINE_ADDRESS,
    abi: foglineDuelsAbi,
    functionName: "getDuel",
    args: [id],
    chainId: appChain.id,
    query: { enabled: validId && !!FOGLINE_ADDRESS, refetchInterval: 5000 },
  });
  const opponentQuery = useReadContract({
    address: FOGLINE_ADDRESS,
    abi: foglineDuelsAbi,
    functionName: "opponentOf",
    args: [id],
    chainId: appChain.id,
    query: { enabled: validId && !!FOGLINE_ADDRESS, refetchInterval: 5000 },
  });

  const duel = duelQuery.data;
  const map = useMemo(() => (duel && duel.mapSeed !== 0n ? generateMap(duel.mapSeed) : null), [duel]);

  const join = useContractTx();
  const seal = useContractTx();
  const cancel = useContractTx();
  const claim = useContractTx();

  // The battle replayed in the browser from the onchain cleartexts, once the duel is resolved.
  const resolvedLog = useMemo(() => {
    if (!duel || duel.status !== STATUS.Resolved || duel.forfeit) return null;
    try {
      return verifyDuel({
        mapSeed: BigInt(duel.mapSeed),
        clearA: Number(duel.clearA),
        clearB: Number(duel.clearB),
        clearSeed: BigInt(duel.clearSeed),
        outcome: Number(duel.outcome),
        replayHash: duel.replayHash,
      }).log;
    } catch {
      return null;
    }
  }, [duel]);

  const [ownPlacement, setOwnPlacement] = useState<Placement | null>(null);
  useEffect(() => {
    setOwnPlacement(address && validId ? loadOwnPlacement(rawId, address) : null);
  }, [address, rawId, validId]);

  if (!validId) return <Shell>Invalid duel id.</Shell>;
  if (!FOGLINE_ADDRESS) return <Shell>NEXT_PUBLIC_FOGLINE_ADDRESS is not configured.</Shell>;
  if (duelQuery.isPending) return <Shell>Loading duel from {appChain.name}…</Shell>;
  if (duelQuery.error) return <Shell>Could not read the duel: {duelQuery.error.message}</Shell>;
  if (!duel || duel.status === STATUS.None || !map) return <Shell>Duel #{rawId} does not exist.</Shell>;

  const status = duel.status;
  const opponent = opponentQuery.data ?? ZERO_ADDRESS;
  const hasB = duel.playerB !== ZERO_ADDRESS;
  const side: Side | null = sameAddress(address, duel.playerA)
    ? "A"
    : hasB && sameAddress(address, duel.playerB)
      ? "B"
      : null;
  const iPlaced = side === "A" ? duel.placedA : side === "B" ? duel.placedB : false;
  const deadline = Number(duel.deadline);
  const deadlinePassed = deadline > 0 && now > deadline;

  const canJoin =
    status === STATUS.Open &&
    // Wait for opponentOf: defaulting to "open" would briefly offer Join on a direct challenge.
    opponentQuery.data !== undefined &&
    !!address &&
    !sameAddress(address, duel.playerA) &&
    (opponent === ZERO_ADDRESS || sameAddress(opponent, address));
  const canPlace =
    !!side &&
    !iPlaced &&
    (side === "A" ? status === STATUS.Open || status === STATUS.Placing : status === STATUS.Placing) &&
    !deadlinePassed;
  const canCancel = side === "A" && status === STATUS.Open;
  const canClaim = status === STATUS.Placing && deadlinePassed;

  const refetch = () => {
    duelQuery.refetch();
    opponentQuery.refetch();
  };

  async function onSeal(placement: Placement) {
    if (!address) return;
    const encoded = encodePlacement(placement);
    const receipt = await seal.run("Seal placement", "submitPlacement", async () => {
      const { handle, proof } = await encryptPlacement(FOGLINE_ADDRESS, address, encoded);
      return [id, handle, proof] as const;
    });
    if (receipt) {
      saveOwnPlacement(rawId, address, encoded);
      setOwnPlacement(decodePlacement(encoded));
      refetch();
    }
  }

  const outcome = Number(duel.outcome);
  const resolved = status === STATUS.Resolved;
  const results = resolved ? cardResults({ outcome, forfeit: duel.forfeit, log: resolvedLog, viewer: side }) : null;

  return (
    <main className="mx-auto max-w-6xl px-4 pb-16 pt-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/" className="text-sm text-slate-400 hover:text-slate-200">
            ← Lobby
          </Link>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-wide">
            Duel #{rawId}
            <span className="chip ml-3 align-middle font-sans">{STATUS_LABEL[status] ?? "Unknown"}</span>
          </h1>
        </div>
      </header>

      <StatusTimeline status={status} placedA={duel.placedA} placedB={duel.placedB} />

      <section className="mt-6 grid gap-3 sm:grid-cols-2">
        <PlayerCard
          side="A"
          label="Player A"
          address={duel.playerA}
          placed={duel.placedA}
          you={side === "A"}
          note="Top half (rows 0–3)"
          result={results?.A}
        />
        <PlayerCard
          side="B"
          label="Player B"
          address={hasB ? duel.playerB : undefined}
          placed={duel.placedB}
          you={side === "B"}
          note="Bottom half (rows 4–7)"
          result={results?.B}
          waiting={
            hasB ? undefined : opponent !== ZERO_ADDRESS ? `Challenged: ${shortAddress(opponent)}` : "Open to anyone"
          }
        />
      </section>

      {status === STATUS.Placing && deadline > 0 && (
        <p className={`mt-3 text-sm ${deadlinePassed ? "text-amber-300" : "text-slate-300"}`}>
          {deadlinePassed
            ? "The placing deadline has passed."
            : `Placing deadline in ${formatCountdown(deadline - now)}.`}
        </p>
      )}

      {!ready && (canJoin || side) && (
        <p className="mt-3 text-sm text-amber-300">
          {isConnected ? `Switch to ${appChain.name} to act in this duel.` : "Connect your wallet to act."}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {canJoin && (
          <ActionButton
            disabled={!ready || join.busy}
            onClick={async () => (await join.run(`Join duel #${rawId}`, "joinDuel", [id])) && refetch()}
          >
            Join duel
          </ActionButton>
        )}
        {canCancel && (
          <ActionButton
            tone="danger"
            disabled={!ready || cancel.busy}
            onClick={async () => (await cancel.run("Cancel duel", "cancelDuel", [id])) && refetch()}
          >
            Cancel duel
          </ActionButton>
        )}
        {canClaim && (
          <ActionButton
            tone="warn"
            disabled={!ready || claim.busy}
            onClick={async () => (await claim.run("Claim timeout", "claimTimeout", [id])) && refetch()}
          >
            Claim timeout
          </ActionButton>
        )}
      </div>
      <TxStatus state={join.state} />
      <TxStatus state={cancel.state} />
      <TxStatus state={claim.state} />

      {status === STATUS.Sealed && (
        <Banner tone="info">
          <span className="inline-flex items-center gap-3">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-sky-300 border-t-transparent" aria-hidden />
            Both sides are sealed. The resolver is decrypting the placements and playing out the battle.
          </span>
        </Banner>
      )}
      {status === STATUS.Cancelled && <Banner tone="muted">This duel was cancelled.</Banner>}
      {!resolved && (
      <section className="mt-6">
        {canPlace ? (
          <>
            <h2 className="panel-title mb-4 text-xl">Place your army</h2>
            <PlacementEditor map={map} side={side!} busy={seal.busy} disabled={!ready} onSeal={onSeal} />
            <TxStatus state={seal.state} preparingText="Encrypting your placement in the browser…" />
          </>
        ) : (
          <>
            <h2 className="panel-title mb-4 text-xl">
              {side && iPlaced && ownPlacement ? "Your sealed setup" : "Battlefield"}
              {side && iPlaced && ownPlacement && (
                <span className="chip ml-1 font-sans text-xs">
                  <LockIcon className="h-3 w-3" /> only visible to you
                </span>
              )}
            </h2>
            <MapGrid
              map={map}
              units={side && iPlaced && ownPlacement ? placementUnits(side, ownPlacement) : []}
              highlightHalf={side && iPlaced && ownPlacement ? side : undefined}
            />
            <TxStatus state={seal.state} />
            {side && iPlaced && !ownPlacement && (
              <p className="mt-2 text-sm text-slate-400">
                Your placement is sealed. It was placed from another browser, so it is not shown here.
              </p>
            )}
            {canJoin && <p className="mt-2 text-sm text-slate-400">Join the duel to place your army.</p>}
          </>
        )}
      </section>
      )}

      {status === STATUS.Resolved && (
        <ReplaySection
          id={rawId}
          forfeit={duel.forfeit}
          local={resolvedLog}
          onchain={{
            mapSeed: BigInt(duel.mapSeed),
            clearA: Number(duel.clearA),
            clearB: Number(duel.clearB),
            clearSeed: BigInt(duel.clearSeed),
            outcome,
            replayHash: duel.replayHash,
          }}
        />
      )}
    </main>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto max-w-6xl px-4 pb-16 pt-6">
      <Link href="/" className="text-sm text-slate-400 hover:text-slate-200">
        ← Lobby
      </Link>
      <p className="panel mt-6 px-5 py-6 text-slate-300">{children}</p>
    </main>
  );
}

function PlayerCard({
  side,
  label,
  address,
  placed,
  you,
  note,
  waiting,
  result,
}: {
  side: Side;
  label: string;
  address?: string;
  placed: boolean;
  you: boolean;
  note: string;
  waiting?: string;
  result?: CardResult;
}) {
  if (result) return <ResultCard side={side} label={label} address={address} you={you} result={result} />;
  const accent = side === "A" ? "text-sky-300 bg-sky-950/30" : "text-rose-300 bg-rose-950/30";
  return (
    <div className={`panel flex items-center gap-4 p-4 ${accent}`}>
      <SideCrest side={side} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-display font-semibold">
            {label}
            {you && <span className="chip ml-2 font-sans">you</span>}
          </span>
          <span className={`flex items-center gap-1 text-sm ${placed ? "text-emerald-300" : "text-slate-500"}`}>
            {placed ? (
              <>
                <LockIcon className="h-3.5 w-3.5" /> Sealed
              </>
            ) : address ? (
              "Not placed"
            ) : (
              ""
            )}
          </span>
        </div>
        <p className="mt-1 truncate font-mono text-sm text-slate-300" title={address}>
          {address ? shortAddress(address) : (waiting ?? "—")}
        </p>
        <p className="text-xs text-slate-500">{note}</p>
      </div>
    </div>
  );
}

/** A resolved player's card: hero portrait (crowned or cracked) and the result in large type. */
function ResultCard({
  side,
  label,
  address,
  you,
  result,
}: {
  side: Side;
  label: string;
  address?: string;
  you: boolean;
  result: CardResult;
}) {
  const won = result.state === "won";
  const lost = result.state === "lost";
  return (
    <div
      className={`panel flex items-center gap-4 p-4 ${side === "A" ? "bg-sky-950/30" : "bg-rose-950/30"} ${won ? "border-amber-500/60" : ""}`}
    >
      <div className="relative h-16 w-16 shrink-0">
        {won && <span className="absolute -inset-2 rounded-full bg-[radial-gradient(circle,#f5b54466,transparent_70%)]" aria-hidden />}
        {result.hero !== undefined ? (
          <UnitMedal kind="hero" hero={result.hero} side={side} className={`h-16 w-16 ${lost ? "opacity-60 grayscale" : ""}`} />
        ) : (
          <span className={`grid h-16 w-16 place-items-center ${lost ? "opacity-60 grayscale" : ""}`}>
            <SideCrest side={side} />
          </span>
        )}
        {won && <CrownIcon className="absolute -top-3 left-1/2 h-4 w-6 -translate-x-1/2" />}
        {lost && (
          <svg viewBox="0 0 64 64" className="absolute inset-0" aria-hidden>
            <path d="M30 4 36 22 28 30 38 44 32 60" fill="none" stroke="#0b1020" strokeWidth="3" />
            <path d="M30 4 36 22 28 30 38 44 32 60" fill="none" stroke="#cbd5e1" strokeWidth="1" />
          </svg>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className={`font-display text-2xl font-bold ${won ? "text-amber-300" : "text-slate-300"}`}>{result.title}</p>
        <p className={`truncate font-display text-sm ${side === "A" ? "text-sky-300" : "text-rose-300"}`} title={address}>
          {label}
          {you && <span className="chip ml-2 font-sans text-xs">you</span>}
          {address && <span className="ml-2 font-mono text-xs text-slate-400">{shortAddress(address)}</span>}
        </p>
        <p className="text-xs text-slate-400">{result.detail}</p>
      </div>
    </div>
  );
}

function CrownIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 18" className={className} aria-hidden>
      <path d="M2 16 1 4l6 5 5-8 5 8 6-5-1 12z" fill="#f5b544" stroke="#7c5a14" strokeWidth=".8" />
      <circle cx="12" cy="1.8" r="1.4" fill="#fde68a" />
    </svg>
  );
}

function SideCrest({ side }: { side: Side }) {
  const color = side === "A" ? "#38bdf8" : "#fb7185";
  return (
    <svg viewBox="0 0 40 46" className="h-12 w-10 shrink-0" aria-hidden>
      <path d="M20 2 37 8v14c0 11-7 18-17 22C10 40 3 33 3 22V8z" fill="#0f172a" stroke={color} strokeWidth="2" />
      <text x="20" y="29" textAnchor="middle" fontSize="16" fontWeight="700" fill={color} fontFamily="serif">
        {side}
      </text>
    </svg>
  );
}

const TIMELINE = ["Created", "Joined", "Placed", "Sealed", "Resolved"] as const;

function StatusTimeline({ status, placedA, placedB }: { status: number; placedA: boolean; placedB: boolean }) {
  if (status === STATUS.Cancelled) return null;
  // Index of the last reached step.
  const reached =
    status >= STATUS.Resolved
      ? 4
      : status === STATUS.Sealed
        ? 3
        : placedA || placedB
          ? 2
          : status === STATUS.Placing
            ? 1
            : 0;
  return (
    <ol className="panel mt-5 flex items-center gap-1 px-4 py-3 sm:px-6" aria-label="Duel progress">
      {TIMELINE.map((label, i) => {
        const done = i < reached || (i === reached && i === 4);
        const current = i === reached && i !== 4;
        return (
          <li key={label} className="flex flex-1 items-center gap-1 last:flex-none" aria-current={current ? "step" : undefined}>
            <span className="flex flex-col items-center gap-1">
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-[11px] font-bold ${
                  done
                    ? "border-sky-400 bg-sky-500 text-slate-950"
                    : current
                      ? "border-amber-400 bg-amber-400/20 text-amber-200"
                      : "border-slate-600 text-slate-500"
                }`}
              >
                {done ? "✓" : i + 1}
              </span>
              <span className={`text-[11px] sm:text-xs ${current ? "text-amber-200" : done ? "text-slate-300" : "text-slate-500"}`}>
                {label}
              </span>
            </span>
            {i < TIMELINE.length - 1 && (
              <span className={`mb-5 h-0.5 flex-1 rounded ${i < reached ? "bg-sky-500/70" : "bg-slate-700"}`} />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function ActionButton({
  children,
  onClick,
  disabled,
  tone = "primary",
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: "primary" | "danger" | "warn";
}) {
  const color = tone === "danger" ? "btn-danger" : tone === "warn" ? "btn-secondary" : "btn-primary";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`btn ${color}`}
    >
      {children}
    </button>
  );
}

function Banner({ children, tone }: { children: ReactNode; tone: "info" | "good" | "muted" }) {
  const color =
    tone === "good"
      ? "border-emerald-700 bg-emerald-950/60 text-emerald-200"
      : tone === "muted"
        ? "border-slate-700 bg-slate-900 text-slate-400"
        : "border-sky-800 bg-sky-950/60 text-sky-200";
  return <div className={`mt-4 rounded-xl border px-5 py-4 font-medium ${color}`}>{children}</div>;
}

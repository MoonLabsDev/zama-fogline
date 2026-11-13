"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useAccount, useReadContract } from "wagmi";
import { sepolia } from "wagmi/chains";
import {
  decodePlacement,
  encodePlacement,
  generateMap,
  toAbsolute,
  type Placement,
  type Side,
  type UnitKind,
} from "@fogline/engine";
import { ConnectButton } from "@/components/ConnectButton";
import { MapGrid, type MapUnit } from "@/components/MapGrid";
import { ReplaySection } from "@/components/ReplaySection";
import { PlacementEditor } from "@/components/PlacementEditor";
import { TxStatus } from "@/components/TxStatus";
import { FOGLINE_ADDRESS, foglineDuelsAbi } from "@/lib/contract";
import { encryptPlacement } from "@/lib/fhe";
import { formatCountdown, sameAddress, shortAddress, ZERO_ADDRESS } from "@/lib/format";
import { useContractTx } from "@/lib/useContractTx";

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
  const ready = isConnected && chainId === sepolia.id;
  const now = useNow();

  const duelQuery = useReadContract({
    address: FOGLINE_ADDRESS,
    abi: foglineDuelsAbi,
    functionName: "getDuel",
    args: [id],
    chainId: sepolia.id,
    query: { enabled: validId && !!FOGLINE_ADDRESS, refetchInterval: 5000 },
  });
  const opponentQuery = useReadContract({
    address: FOGLINE_ADDRESS,
    abi: foglineDuelsAbi,
    functionName: "opponentOf",
    args: [id],
    chainId: sepolia.id,
    query: { enabled: validId && !!FOGLINE_ADDRESS, refetchInterval: 5000 },
  });

  const duel = duelQuery.data;
  const map = useMemo(() => (duel && duel.mapSeed !== 0n ? generateMap(duel.mapSeed) : null), [duel]);

  const join = useContractTx();
  const seal = useContractTx();
  const cancel = useContractTx();
  const claim = useContractTx();

  const [ownPlacement, setOwnPlacement] = useState<Placement | null>(null);
  useEffect(() => {
    setOwnPlacement(address && validId ? loadOwnPlacement(rawId, address) : null);
  }, [address, rawId, validId]);

  if (!validId) return <Shell>Invalid duel id.</Shell>;
  if (!FOGLINE_ADDRESS) return <Shell>NEXT_PUBLIC_FOGLINE_ADDRESS is not configured.</Shell>;
  if (duelQuery.isPending) return <Shell>Loading duel from Sepolia…</Shell>;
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
  const winnerSide: Side | null = outcome === 1 ? "A" : outcome === 2 ? "B" : null;
  const outcomeText =
    outcome === 3
      ? "Draw"
      : winnerSide
        ? side
          ? side === winnerSide
            ? "You won!"
            : "You lost."
          : `Player ${winnerSide} won`
        : "Resolved";

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/" className="text-sm text-slate-400 hover:text-slate-200">
            ← Lobby
          </Link>
          <h1 className="mt-1 text-2xl font-bold">
            Duel #{rawId}{" "}
            <span className="ml-2 rounded bg-slate-800 px-2 py-0.5 align-middle text-sm font-medium text-slate-300">
              {STATUS_LABEL[status] ?? "Unknown"}
            </span>
          </h1>
        </div>
        <ConnectButton />
      </header>

      <section className="mt-6 grid gap-3 sm:grid-cols-2">
        <PlayerCard
          label="Player A"
          color="text-sky-300"
          address={duel.playerA}
          placed={duel.placedA}
          you={side === "A"}
          note="Top half (rows 0–3)"
        />
        <PlayerCard
          label="Player B"
          color="text-rose-300"
          address={hasB ? duel.playerB : undefined}
          placed={duel.placedB}
          you={side === "B"}
          note="Bottom half (rows 4–7)"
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
          {isConnected ? "Switch to Sepolia to act in this duel." : "Connect your wallet to act."}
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
        <Banner tone="info">Battle sealed — waiting for the resolver to decrypt and play it out.</Banner>
      )}
      {status === STATUS.Cancelled && <Banner tone="muted">This duel was cancelled.</Banner>}
      {status === STATUS.Resolved && (
        <Banner tone={side && side === winnerSide ? "good" : "info"}>
          {outcomeText}
          {duel.forfeit ? " (by forfeit: the other side did not place in time)" : ""}
        </Banner>
      )}

      <section className="mt-6">
        {canPlace ? (
          <>
            <h2 className="mb-3 text-lg font-semibold">Place your army</h2>
            <PlacementEditor map={map} side={side!} busy={seal.busy} disabled={!ready} onSeal={onSeal} />
            <TxStatus state={seal.state} preparingText="Encrypting your placement in the browser…" />
          </>
        ) : (
          <>
            <h2 className="mb-3 text-lg font-semibold">
              {side && iPlaced && ownPlacement ? "Your sealed setup (only visible to you)" : "Map"}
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

      {status === STATUS.Resolved && (
        <ReplaySection
          id={rawId}
          forfeit={duel.forfeit}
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
    <main className="mx-auto max-w-5xl px-4 py-8">
      <header className="flex items-start justify-between gap-4">
        <Link href="/" className="text-sm text-slate-400 hover:text-slate-200">
          ← Lobby
        </Link>
        <ConnectButton />
      </header>
      <p className="mt-8 text-slate-300">{children}</p>
    </main>
  );
}

function PlayerCard({
  label,
  color,
  address,
  placed,
  you,
  note,
  waiting,
}: {
  label: string;
  color: string;
  address?: string;
  placed: boolean;
  you: boolean;
  note: string;
  waiting?: string;
}) {
  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900 p-4">
      <div className="flex items-center justify-between">
        <span className={`font-semibold ${color}`}>
          {label}
          {you && <span className="ml-2 rounded bg-slate-700 px-1.5 py-0.5 text-xs text-slate-200">you</span>}
        </span>
        <span className={`text-sm ${placed ? "text-emerald-300" : "text-slate-500"}`}>
          {placed ? "Sealed ✓" : address ? "Not placed" : ""}
        </span>
      </div>
      <p className="mt-1 font-mono text-sm text-slate-300" title={address}>
        {address ? shortAddress(address) : (waiting ?? "—")}
      </p>
      <p className="text-xs text-slate-500">{note}</p>
    </div>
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
  const color =
    tone === "danger"
      ? "bg-rose-700 hover:bg-rose-600"
      : tone === "warn"
        ? "bg-amber-600 hover:bg-amber-500"
        : "bg-emerald-600 hover:bg-emerald-500";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-md px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 ${color}`}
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
  return <p className={`mt-4 rounded-lg border px-4 py-3 font-medium ${color}`}>{children}</p>;
}

import { simulateBattle, type BattleLog } from "@fogline/engine";

export const STATUS_SEALED = 3;

export type Hex = `0x${string}`;

export interface Decrypted {
  clearValues: Record<string, bigint>;
  decryptionProof: Hex;
}

export interface ResolveArgs {
  id: bigint;
  clearA: number;
  clearB: number;
  clearSeed: bigint;
  decryptionProof: Hex;
  outcome: number;
  replayHash: Hex;
}

export interface ResolverDeps {
  decrypt(handles: Hex[]): Promise<Decrypted>;
  readDuel(id: string): Promise<{ status: number; mapSeed: bigint }>;
  sendResolve(args: ResolveArgs): Promise<Hex>;
  saveBattle(id: string, log: BattleLog): Promise<void>;
  /** Called after the resolve tx succeeded (stores the tx hash on the duel doc). */
  recordTx?(id: string, tx: Hex): Promise<void>;
  /** Injectable for tests. */
  sleep?(ms: number): Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function withRetry<T>(
  fn: () => Promise<T>,
  opts: { attempts: number; baseMs: number; sleep?: (ms: number) => Promise<void> },
): Promise<T> {
  const sleep = opts.sleep ?? defaultSleep;
  let lastError: unknown;
  for (let attempt = 0; attempt < opts.attempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < opts.attempts - 1) await sleep(opts.baseMs * 2 ** attempt);
    }
  }
  throw lastError;
}

function lookup(values: Record<string, bigint>, handle: string): bigint {
  const want = handle.toLowerCase();
  for (const [k, v] of Object.entries(values)) {
    if (k.toLowerCase() === want) return BigInt(v);
  }
  throw new Error(`decryption result is missing handle ${handle}`);
}

export async function resolveDuel(
  deps: ResolverDeps,
  duelId: string,
  handles: { a: string; b: string; seed: string },
): Promise<"resolved" | "skipped"> {
  const duel = await deps.readDuel(duelId);
  if (duel.status !== STATUS_SEALED) return "skipped";

  // The proof is bound to handle order: always [a, b, seed].
  const order = [handles.a, handles.b, handles.seed] as Hex[];
  const dec = await withRetry(() => deps.decrypt(order), { attempts: 5, baseMs: 2000, sleep: deps.sleep });
  const clearA = lookup(dec.clearValues, handles.a);
  const clearB = lookup(dec.clearValues, handles.b);
  const clearSeed = lookup(dec.clearValues, handles.seed);

  const log = simulateBattle({
    mapSeed: duel.mapSeed,
    battleSeed: clearSeed,
    placementA: Number(clearA),
    placementB: Number(clearB),
  });
  // Persist before the tx so a failed send still leaves the replay.
  await deps.saveBattle(duelId, log);

  const args: ResolveArgs = {
    id: BigInt(duelId),
    clearA: Number(clearA),
    clearB: Number(clearB),
    clearSeed,
    decryptionProof: dec.decryptionProof,
    outcome: log.result.outcome,
    replayHash: log.replayHash as Hex,
  };
  const tx = await withRetry(
    async () => {
      try {
        return await deps.sendResolve(args);
      } catch (err) {
        // Another resolver may have finished it meanwhile: that counts as done.
        const now = await deps.readDuel(duelId).catch(() => undefined);
        if (now && now.status !== STATUS_SEALED) return null;
        throw err;
      }
    },
    { attempts: 3, baseMs: 2000, sleep: deps.sleep },
  );
  if (tx === null) return "skipped";
  await deps.recordTx?.(duelId, tx);
  return "resolved";
}

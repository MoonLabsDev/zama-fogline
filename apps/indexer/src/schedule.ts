
/** First retry delay after a failed resolve attempt. */
export const BACKOFF_BASE_MS = 30_000;
/** Upper bound for the retry delay. */
export const BACKOFF_CAP_MS = 10 * 60_000;

/** Delay before the next attempt after `attempts` consecutive failures (1-based). */
export function backoffMs(attempts: number): number {
  if (attempts <= 0) return 0;
  const exp = BACKOFF_BASE_MS * 2 ** Math.min(attempts - 1, 30);
  return Math.min(BACKOFF_CAP_MS, exp);
}

/** A sealed duel joined with its resolve job. */
export interface ResolveCandidate {
  _id: string;
  status: string;
  handles?: { a: string; b: string; seed: string };
  nextAttemptAt?: Date;
}

/**
 * Picks the sealed duels that are due for a resolve attempt at `now`: sealed, with handles,
 * and either never tried or past their backoff. Oldest due first, then by numeric id.
 */
export function dueDuels<T extends ResolveCandidate>(docs: T[], now: Date): T[] {
  const at = (d: T) => (d.nextAttemptAt ? new Date(d.nextAttemptAt).getTime() : 0);
  return docs
    .filter((d) => d.status === "sealed" && !!d.handles && at(d) <= now.getTime())
    .sort((x, y) => at(x) - at(y) || compareIds(x._id, y._id));
}

function compareIds(a: string, b: string): number {
  try {
    const x = BigInt(a);
    const y = BigInt(b);
    return x < y ? -1 : x > y ? 1 : 0;
  } catch {
    return a < b ? -1 : a > b ? 1 : 0;
  }
}

/** Fields to store on the duel doc after a failed attempt. */
export function failureFields(
  previousAttempts: number | undefined,
  err: unknown,
  now: Date,
): { resolveAttempts: number; nextAttemptAt: Date; lastError: string } {
  const resolveAttempts = (previousAttempts ?? 0) + 1;
  const message = err instanceof Error ? err.message : String(err);
  return {
    resolveAttempts,
    nextAttemptAt: new Date(now.getTime() + backoffMs(resolveAttempts)),
    lastError: message.slice(0, 500),
  };
}

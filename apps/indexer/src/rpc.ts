import { custom, fallback, http, type EIP1193RequestFn, type Transport } from "viem";

/*
 * RPC throttling for the resolver, modelled on evm-indexer's RpcPool:
 * - each RPC has a request gap that opens on HTTP 429 (100 ms, doubling per further 429)
 *   and halves after 20 successes in a row, dropping to 0 below 100 ms;
 * - retryable errors (429, 5xx, timeouts) are retried on the same RPC after 100, 500, 2500 ms,
 *   then the next RPC takes over. Reverts are never retried here.
 */

export const RETRY_DELAYS = [100, 500, 2500];
const GAP_START_MS = 100;
const GAP_MAX_MS = 30_000;
const CALM_STREAK = 20;

export class RateGap {
  gapMs = 0;
  private streak = 0;
  private next = 0;
  constructor(private readonly now: () => number = Date.now) {}

  /** Milliseconds to wait before the next request may go out (and reserves that slot). */
  reserve(): number {
    const t = this.now();
    const at = Math.max(t, this.next);
    this.next = at + this.gapMs;
    return at - t;
  }
  ok(): void {
    if (this.gapMs === 0) return;
    if (++this.streak >= CALM_STREAK) {
      this.streak = 0;
      this.gapMs = this.gapMs / 2 < GAP_START_MS ? 0 : this.gapMs / 2;
    }
  }
  rateLimited(): void {
    this.streak = 0;
    this.gapMs = this.gapMs === 0 ? GAP_START_MS : Math.min(GAP_MAX_MS, this.gapMs * 2);
  }
}

export function isRateLimit(err: unknown): boolean {
  const e = err as { status?: number; cause?: { status?: number }; message?: string; details?: string };
  if (e?.status === 429 || e?.cause?.status === 429) return true;
  const text = `${e?.message ?? ""} ${e?.details ?? ""}`.toLowerCase();
  return text.includes("429") || text.includes("rate limit") || text.includes("too many requests");
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Errors worth retrying on the same RPC: rate limits, 5xx, timeouts and dropped connections. */
export function isRetryable(err: unknown): boolean {
  if (isRateLimit(err)) return true;
  const e = err as { status?: number; name?: string; message?: string; cause?: { status?: number } };
  const status = e?.status ?? e?.cause?.status;
  if (status !== undefined && status >= 500) return true;
  const text = `${e?.name ?? ""} ${e?.message ?? ""}`.toLowerCase();
  return /timeout|timed out|fetch failed|econnreset|econnrefused|socket hang up|network/.test(text);
}

/** One RPC with its own gap and retry ladder; after the last retry the fallback moves on. */
export function throttledHttp(url: string, gap = new RateGap(), delays = RETRY_DELAYS): Transport {
  const base = http(url, { retryCount: 0, timeout: 30_000 });
  return (params) => {
    const inner = base({ ...params, retryCount: 0 });
    const request = async (args: Parameters<EIP1193RequestFn>[0]) => {
      for (let attempt = 0; ; attempt++) {
        const wait = gap.reserve();
        if (wait > 0) await sleep(wait);
        try {
          const result = await inner.request(args);
          gap.ok();
          return result;
        } catch (err) {
          if (isRateLimit(err)) gap.rateLimited();
          if (attempt >= delays.length || !isRetryable(err)) throw err;
          await sleep(delays[attempt]);
        }
      }
    };
    return custom({ request } as { request: EIP1193RequestFn }, { key: "throttled", name: url, retryCount: 0 })(params);
  };
}

/** Failover over all RPCs, each throttled on its own. */
export function rpcTransport(urls: string[]): Transport {
  if (urls.length === 0) throw new Error("no RPC URL configured");
  const list = urls.map((u) => throttledHttp(u));
  return list.length === 1 ? list[0] : fallback(list, { rank: false, retryCount: 0 });
}

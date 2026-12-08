import { describe, expect, it } from "vitest";
import { RateGap, isRateLimit, isRetryable } from "../src/rpc";
import { pollInterval, rpcList } from "../chainOptions";

describe("RateGap", () => {
  it("opens at 100 ms on the first 429 and doubles after that", () => {
    const g = new RateGap(() => 0);
    expect(g.gapMs).toBe(0);
    g.rateLimited();
    expect(g.gapMs).toBe(100);
    g.rateLimited();
    expect(g.gapMs).toBe(200);
  });
  it("halves after 20 successes and closes below 100 ms", () => {
    const g = new RateGap(() => 0);
    g.rateLimited();
    g.rateLimited(); // 200
    for (let i = 0; i < 20; i++) g.ok();
    expect(g.gapMs).toBe(100);
    for (let i = 0; i < 20; i++) g.ok();
    expect(g.gapMs).toBe(0);
  });
  it("spaces requests by the gap", () => {
    let t = 1000;
    const g = new RateGap(() => t);
    g.rateLimited(); // 100 ms
    expect(g.reserve()).toBe(0);
    expect(g.reserve()).toBe(100);
    expect(g.reserve()).toBe(200);
    t = 1500;
    expect(g.reserve()).toBe(0);
  });
});

describe("error classification", () => {
  it("detects rate limits", () => {
    expect(isRateLimit({ status: 429 })).toBe(true);
    expect(isRateLimit({ message: "Too Many Requests" })).toBe(true);
    expect(isRateLimit({ message: "execution reverted" })).toBe(false);
  });
  it("retries network trouble but not reverts", () => {
    expect(isRetryable({ status: 503 })).toBe(true);
    expect(isRetryable({ name: "TimeoutError", message: "The request took too long" })).toBe(true);
    expect(isRetryable({ message: "fetch failed" })).toBe(true);
    expect(isRetryable({ message: "execution reverted: not sealed" })).toBe(false);
  });
});

describe("chain options", () => {
  it("puts RPC_URL in front for the chain CHAIN_ID names", () => {
    const env = { RPC_URL: "https://a, https://b", CHAIN_ID: "11155111" };
    expect(rpcList(11155111, ["https://c", "https://a"], env)).toEqual(["https://a", "https://b", "https://c"]);
    expect(rpcList(31337, ["http://x"], env)).toEqual(["http://x"]);
  });
  it("reads INDEXER_POLL_MS", () => {
    expect(pollInterval(12000, { INDEXER_POLL_MS: "5000" })).toBe(5000);
    expect(pollInterval(12000, { INDEXER_POLL_MS: "x" })).toBe(12000);
  });
});

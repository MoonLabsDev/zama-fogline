import { describe, expect, it, vi } from "vitest";
import { resolveDuel, withRetry, type ResolverDeps } from "../src/resolver";

const HA = `0x${"aa".repeat(32)}` as const;
const HB = `0x${"bb".repeat(32)}` as const;
const HS = `0x${"cc".repeat(32)}` as const;
const handles = { a: HA, b: HB, seed: HS };
const PROOF = "0xdeadbeef" as const;

function makeDeps(over: Partial<ResolverDeps> = {}, calls: string[] = []): ResolverDeps {
  return {
    decrypt: vi.fn(async () => {
      calls.push("decrypt");
      return { clearValues: { [HA.toUpperCase().replace("0X", "0x")]: 3n, [HB]: 9n, [HS]: 12345n }, decryptionProof: PROOF };
    }),
    readDuel: vi.fn(async () => ({ status: 3, mapSeed: 42n })),
    sendResolve: vi.fn(async () => {
      calls.push("send");
      return `0x${"01".repeat(32)}` as const;
    }),
    saveBattle: vi.fn(async () => {
      calls.push("save");
    }),
    sleep: async () => {},
    ...over,
  };
}

describe("resolveDuel", () => {
  it("decrypts, simulates, saves and sends the resolution", async () => {
    const deps = makeDeps();
    const res = await resolveDuel(deps, "1", handles);
    expect(res).toBe("resolved");
    expect(deps.decrypt).toHaveBeenCalledWith([HA, HB, HS]);
    const [, log] = (deps.saveBattle as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(log.placementA).toBe(3);
    const args = (deps.sendResolve as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(args.outcome).toBe(log.result.outcome);
    expect(args.replayHash).toBe(log.replayHash);
    expect(args).toMatchObject({ id: 1n, clearA: 3, clearB: 9, clearSeed: 12345n, decryptionProof: PROOF });
  });

  it("skips without decrypting when the duel is no longer sealed", async () => {
    const deps = makeDeps({ readDuel: vi.fn(async () => ({ status: 4, mapSeed: 42n })) });
    expect(await resolveDuel(deps, "1", handles)).toBe("skipped");
    expect(deps.decrypt).not.toHaveBeenCalled();
    expect(deps.sendResolve).not.toHaveBeenCalled();
  });

  it("retries decryption and sends once", async () => {
    let n = 0;
    const ok = { clearValues: { [HA]: 1n, [HB]: 2n, [HS]: 3n }, decryptionProof: PROOF } as const;
    const deps = makeDeps({
      decrypt: vi.fn(async () => {
        if (n++ < 2) throw new Error("relayer down");
        return ok;
      }),
    });
    expect(await resolveDuel(deps, "1", handles)).toBe("resolved");
    expect(deps.decrypt).toHaveBeenCalledTimes(3);
    expect(deps.sendResolve).toHaveBeenCalledTimes(1);
  });

  it("saves the battle before sending the tx, and keeps it if the tx fails", async () => {
    const calls: string[] = [];
    const deps = makeDeps({}, calls);
    await resolveDuel(deps, "1", handles);
    expect(calls.indexOf("save")).toBeLessThan(calls.indexOf("send"));

    const failing = makeDeps({ sendResolve: vi.fn(async () => { throw new Error("revert"); }) });
    await expect(resolveDuel(failing, "1", handles)).rejects.toThrow("revert");
    expect(failing.saveBattle).toHaveBeenCalledTimes(1);
  });

  it("treats a failed send as skipped when the duel got resolved meanwhile", async () => {
    let reads = 0;
    const deps = makeDeps({
      readDuel: vi.fn(async () => ({ status: reads++ === 0 ? 3 : 4, mapSeed: 42n })),
      sendResolve: vi.fn(async () => { throw new Error("AlreadyResolved"); }),
    });
    expect(await resolveDuel(deps, "1", handles)).toBe("skipped");
  });
});

describe("withRetry", () => {
  it("backs off exponentially and rethrows the last error", async () => {
    const sleeps: number[] = [];
    const fn = vi.fn(async () => { throw new Error("boom"); });
    await expect(withRetry(fn, { attempts: 3, baseMs: 10, sleep: async (ms) => { sleeps.push(ms); } })).rejects.toThrow("boom");
    expect(fn).toHaveBeenCalledTimes(3);
    expect(sleeps).toEqual([10, 20]);
  });
});

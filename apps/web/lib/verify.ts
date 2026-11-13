import { simulateBattle, type BattleLog } from "@fogline/engine";

export interface OnchainDuelResult {
  mapSeed: bigint;
  clearA: number;
  clearB: number;
  clearSeed: bigint;
  outcome: number;
  replayHash: `0x${string}`;
}

/** Re-runs the deterministic engine from the onchain cleartexts and compares hash and outcome. */
export function verifyDuel(onchain: OnchainDuelResult): { ok: boolean; log: BattleLog } {
  const log = simulateBattle({
    mapSeed: onchain.mapSeed,
    battleSeed: onchain.clearSeed,
    placementA: onchain.clearA,
    placementB: onchain.clearB,
  });
  const ok =
    log.replayHash.toLowerCase() === onchain.replayHash.toLowerCase() &&
    Number(log.result.outcome) === Number(onchain.outcome);
  return { ok, log };
}

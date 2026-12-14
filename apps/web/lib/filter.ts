import { isAddress } from "viem";

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

export type DuelFilterResult =
  | { ok: true; filter: Record<string, unknown> }
  | { ok: false; error: string };

/** Builds the Mongo filter for GET /api/duels, or a validation error. */
export function buildDuelFilter(params: {
  status: string | null;
  address: string | null;
}): DuelFilterResult {
  const { status, address } = params;
  if (status === null) return { ok: true, filter: {} };
  if (status === "open") {
    // Open lobby: no opponent chosen (direct challenges carry a nonzero opponent).
    return { ok: true, filter: { status: "open", opponent: ZERO_ADDRESS } };
  }
  if (status === "resolved") {
    // Public battle history: every finished duel, including forfeits.
    return { ok: true, filter: { status: "resolved" } };
  }
  if (status === "mine") {
    if (!address || !isAddress(address)) return { ok: false, error: "invalid address" };
    const a = address.toLowerCase();
    return { ok: true, filter: { $or: [{ playerA: a }, { playerB: a }, { opponent: a }] } };
  }
  return { ok: false, error: "invalid status" };
}

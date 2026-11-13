import { keccak_256 } from "@noble/hashes/sha3.js";

function normalise(value: unknown): unknown {
  if (typeof value === "bigint") return value.toString(10);
  if (Array.isArray(value)) return value.map(normalise);
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value as object).sort()) {
      const v = (value as Record<string, unknown>)[k];
      if (v !== undefined) out[k] = normalise(v);
    }
    return out;
  }
  return value;
}

/** Deterministic JSON: sorted keys, no whitespace, bigints as decimal strings. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(normalise(value));
}

export function keccakHex(text: string): `0x${string}` {
  const bytes = keccak_256(new TextEncoder().encode(text));
  let hex = "";
  for (const b of bytes) hex += b.toString(16).padStart(2, "0");
  return `0x${hex}`;
}

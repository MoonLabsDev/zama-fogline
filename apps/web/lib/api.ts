import { NextResponse } from "next/server";

export function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Maps unexpected failures (missing env, Mongo down) to a generic 500 JSON error. The detail
 * is logged on the server only, never sent to the client.
 */
export function serverError(e: unknown) {
  console.error("API error:", e);
  return jsonError("internal error", 500);
}

export function parseDuelId(id: string): string | null {
  return /^[1-9]\d*$/.test(id) ? id : null;
}

import { NextResponse } from "next/server";

export function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

/** Maps unexpected failures (missing env, Mongo down) to a 500 JSON error. */
export function serverError(e: unknown) {
  return jsonError(e instanceof Error ? e.message : "internal error", 500);
}

export function parseDuelId(id: string): string | null {
  return /^[1-9]\d*$/.test(id) ? id : null;
}

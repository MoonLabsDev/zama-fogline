import { NextResponse } from "next/server";
import { COLLECTIONS, getDb } from "@/lib/db";
import { jsonError, parseDuelId, serverError } from "@/lib/api";
import { toDuelDto } from "@/lib/serialize";
import type { DuelDoc, ResolveJobDoc } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = parseDuelId((await ctx.params).id);
  if (!id) return jsonError("invalid duel id", 400);
  try {
    const db = await getDb();
    const doc = await db.collection<DuelDoc>(COLLECTIONS.duels).findOne({ _id: id });
    if (!doc) return jsonError("duel not found", 404);
    const job = await db.collection<ResolveJobDoc>(COLLECTIONS.jobs).findOne({ _id: id });
    return NextResponse.json(toDuelDto(doc, job));
  } catch (e) {
    return serverError(e);
  }
}

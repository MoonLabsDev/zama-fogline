import { NextResponse } from "next/server";
import { COLLECTIONS, getDb } from "@/lib/db";
import { jsonError, parseDuelId, serverError } from "@/lib/api";
import type { BattleDoc } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = parseDuelId((await ctx.params).id);
  if (!id) return jsonError("invalid duel id", 400);
  try {
    const db = await getDb();
    const doc = await db.collection<BattleDoc>(COLLECTIONS.battles).findOne({ _id: id });
    if (!doc) return jsonError("battle log not found", 404);
    return NextResponse.json(doc.log);
  } catch (e) {
    return serverError(e);
  }
}

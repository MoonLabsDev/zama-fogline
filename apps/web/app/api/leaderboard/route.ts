import { NextResponse } from "next/server";
import { COLLECTIONS, getDb } from "@/lib/db";
import { serverError } from "@/lib/api";
import { toPlayerDto } from "@/lib/serialize";
import type { PlayerDoc } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await getDb();
    const docs = await db
      .collection<PlayerDoc>(COLLECTIONS.players)
      .find({})
      .sort({ points: -1, wins: -1 })
      .limit(50)
      .toArray();
    return NextResponse.json({ players: docs.map(toPlayerDto) });
  } catch (e) {
    return serverError(e);
  }
}

import { NextResponse, type NextRequest } from "next/server";
import { COLLECTIONS, getDb } from "@/lib/db";
import { jsonError, serverError } from "@/lib/api";
import { buildDuelFilter } from "@/lib/filter";
import { toDuelDto } from "@/lib/serialize";
import type { DuelDoc } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LIMIT = 50;

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const status = params.get("status");
  const address = params.get("address");

  const built = buildDuelFilter({ status, address });
  if (!built.ok) return jsonError(built.error, 400);
  const filter = built.filter;

  try {
    const db = await getDb();
    // Ids are stored as strings, so use numeric collation to sort 10 after 9.
    const docs = await db
      .collection<DuelDoc>(COLLECTIONS.duels)
      .find(filter)
      .collation({ locale: "en", numericOrdering: true })
      .sort({ _id: -1 })
      .limit(LIMIT)
      .toArray();
    return NextResponse.json({ duels: docs.map((d) => toDuelDto(d)) });
  } catch (e) {
    return serverError(e);
  }
}

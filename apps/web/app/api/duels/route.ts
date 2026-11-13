import { NextResponse, type NextRequest } from "next/server";
import { isAddress } from "viem";
import { getDb } from "@/lib/db";
import { jsonError, serverError } from "@/lib/api";
import { toDuelDto } from "@/lib/serialize";
import type { DuelDoc } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LIMIT = 50;

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const status = params.get("status");
  const address = params.get("address");

  let filter: Record<string, unknown> = {};
  if (status === "open") {
    // Open lobby: still open and no opponent has joined (playerB is only set on join).
    filter = { status: "open", playerB: { $exists: false } };
  } else if (status === "mine") {
    if (!address || !isAddress(address)) return jsonError("invalid address", 400);
    const a = address.toLowerCase();
    filter = { $or: [{ playerA: a }, { playerB: a }, { opponent: a }] };
  } else if (status !== null) {
    return jsonError("invalid status", 400);
  }

  try {
    const db = await getDb();
    // Ids are stored as strings, so use numeric collation to sort 10 after 9.
    const docs = await db
      .collection<DuelDoc>("duels")
      .find(filter)
      .collation({ locale: "en", numericOrdering: true })
      .sort({ _id: -1 })
      .limit(LIMIT)
      .toArray();
    return NextResponse.json({ duels: docs.map(toDuelDto) });
  } catch (e) {
    return serverError(e);
  }
}

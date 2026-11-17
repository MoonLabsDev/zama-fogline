import { NextResponse, type NextRequest } from "next/server";
import { isAddress } from "viem";
import { jsonError } from "@/lib/api";
import { IS_LOCAL, LOCAL_RPC_URL } from "@/lib/chain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Local mock only (`yarn dev:local`): encrypts a placement through the FHEVM mock of the local
 * Hardhat node, standing in for the relayer SDK in the browser. The value travels in clear
 * text, which is fine for a mock and the reason this route refuses to run in Sepolia mode.
 */
export async function POST(req: NextRequest) {
  if (!IS_LOCAL) return jsonError("Not found", 404);

  let body: { contract?: unknown; user?: unknown; value?: unknown };
  try {
    body = await req.json();
  } catch {
    return jsonError("Body must be JSON", 400);
  }
  const { contract, user, value } = body;
  if (typeof contract !== "string" || !isAddress(contract)) return jsonError("Invalid contract address", 400);
  if (typeof user !== "string" || !isAddress(user)) return jsonError("Invalid user address", 400);
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 0xffffffff) {
    return jsonError("value must be a uint32", 400);
  }

  try {
    // Imported lazily so the Sepolia build never loads the mock.
    const { mockEncryptUint32 } = await import("@fogline/contracts/exports/mock");
    return NextResponse.json(await mockEncryptUint32(LOCAL_RPC_URL, contract, user, value));
  } catch (e) {
    // Local dev only, so the real reason (e.g. node not running) is more useful than a 500.
    console.error("Mock encryption failed:", e);
    return jsonError(e instanceof Error ? e.message : String(e), 502);
  }
}

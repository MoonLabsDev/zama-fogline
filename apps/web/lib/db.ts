import { MongoClient, type Db } from "mongodb";

const g = globalThis as unknown as { __foglineMongo?: Promise<MongoClient> };

/** Chain the indexer runs for; entity collections carry its id (`ent_<chainId>_<Table>`). */
export const CHAIN_ID = process.env.NEXT_PUBLIC_CHAIN === "local" ? 31337 : 11155111;

export const COLLECTIONS = {
  duels: `ent_${CHAIN_ID}_Duel`,
  players: `ent_${CHAIN_ID}_Player`,
  jobs: "resolve_jobs",
  battles: "battles",
} as const;

/**
 * Cached client (survives dev hot reload). Uses MONGO_URI + MONGO_DB like the indexer;
 * MONGO_URL with the database in its path still works.
 */
export async function getDb(): Promise<Db> {
  const uri = process.env.MONGO_URI || process.env.MONGO_URL;
  if (!uri) throw new Error("MONGO_URI is not set");
  g.__foglineMongo ??= new MongoClient(uri).connect();
  try {
    const client = await g.__foglineMongo;
    if (process.env.MONGO_DB) return client.db(process.env.MONGO_DB);
    const hasName = new URL(uri).pathname.length > 1;
    return hasName ? client.db() : client.db("fogline");
  } catch (e) {
    g.__foglineMongo = undefined;
    throw e;
  }
}

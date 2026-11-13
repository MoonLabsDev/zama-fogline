import { MongoClient, type Db } from "mongodb";

const g = globalThis as unknown as { __foglineMongo?: Promise<MongoClient> };

/** Cached client (survives dev hot reload). Reads MONGO_URL lazily. */
export async function getDb(): Promise<Db> {
  const url = process.env.MONGO_URL;
  if (!url) throw new Error("MONGO_URL is not set");
  g.__foglineMongo ??= new MongoClient(url).connect();
  try {
    const client = await g.__foglineMongo;
    // Database name comes from the URL path; fall back to "fogline" when absent.
    const hasName = new URL(url).pathname.length > 1;
    return hasName ? client.db() : client.db("fogline");
  } catch (e) {
    g.__foglineMongo = undefined;
    throw e;
  }
}

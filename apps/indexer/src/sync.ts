import type { Db } from "mongodb";
import type { PublicClient } from "viem";
import { foglineDuelsAbi } from "@fogline/contracts";
import type { Outcome } from "@fogline/engine";
import type { Config } from "./config";
import type { DuelDoc, MetaDoc, PlayerDoc } from "./db";
import { chainDuelToDoc, eventToUpdate, playerDeltas, type ChainDuel, type DecodedFoglineLog } from "./events";

export interface SyncCtx {
  client: PublicClient;
  db: Db;
  config: Config;
}

export type ReadDuel = (id: string) => Promise<{ duel: ChainDuel; opponent: string }>;

export function chainReader(client: PublicClient, contract: `0x${string}`): ReadDuel {
  return async (id) => {
    const [duel, opponent] = await Promise.all([
      client.readContract({ address: contract, abi: foglineDuelsAbi, functionName: "getDuel", args: [BigInt(id)] }),
      client.readContract({ address: contract, abi: foglineDuelsAbi, functionName: "opponentOf", args: [BigInt(id)] }),
    ]);
    return { duel: duel as unknown as ChainDuel, opponent: opponent as string };
  };
}

/**
 * Applies one decoded log to Mongo. A duel unknown to Mongo (START_BLOCK after its creation)
 * is backfilled from chain state first. Re-applying a log never double counts player stats.
 */
export async function applyLog(db: Db, log: DecodedFoglineLog, readDuel: ReadDuel): Promise<void> {
  const duels = db.collection<DuelDoc>("duels");
  const id = log.args.id !== undefined ? String(log.args.id) : undefined;
  let current = id ? ((await duels.findOne({ _id: id })) ?? undefined) : undefined;
  if (id && !current && log.eventName !== "DuelCreated" && log.eventName !== "ResolverChanged") {
    const { duel, opponent } = await readDuel(id);
    const backfill = chainDuelToDoc(id, duel, opponent);
    await duels.updateOne({ _id: id }, { $setOnInsert: backfill }, { upsert: true });
    current = (await duels.findOne({ _id: id })) ?? undefined;
  }
  const upd = eventToUpdate(log, current);
  if (!upd) return;
  await duels.updateOne(
    { _id: upd.duelId },
    { $set: { ...upd.set, updatedAt: new Date() } },
    { upsert: true },
  );

  if (log.eventName === "DuelResolved") {
    const doc = await duels.findOne({ _id: upd.duelId });
    if (!doc) throw new Error(`duel ${upd.duelId} missing after update`);
    // Validate before claiming so a bad doc never consumes the applied flag.
    const deltas = playerDeltas(doc, Number(log.args.outcome) as Outcome);
    // Claim the duel atomically: only the first processing wins the $inc.
    const claimed = await duels.findOneAndUpdate(
      { _id: upd.duelId, applied: { $ne: true } },
      { $set: { applied: true } },
    );
    if (!claimed) return;
    const players = db.collection<PlayerDoc>("players");
    for (const d of deltas) {
      await players.updateOne(
        { _id: d.address },
        { $inc: { points: d.points, wins: d.win, losses: d.loss, draws: d.draw } },
        { upsert: true },
      );
    }
  }
}

export async function syncOnce(ctx: SyncCtx): Promise<{ from: bigint; to: bigint; sealed: string[] }> {
  const { client, db, config } = ctx;
  const meta = db.collection<MetaDoc>("meta");
  const cursor = await meta.findOne({ _id: "cursor" });
  const from = cursor ? BigInt(cursor.block) : config.startBlock;
  const latest = await client.getBlockNumber();
  const to = latest > config.confirmations ? latest - config.confirmations : 0n;
  const readDuel = chainReader(client, config.contract);
  const sealed: string[] = [];
  if (to < from) return { from, to, sealed };

  for (let start = from; start <= to; start += config.logChunk) {
    const end = start + config.logChunk - 1n < to ? start + config.logChunk - 1n : to;
    const logs = (await client.getContractEvents({
      address: config.contract,
      abi: foglineDuelsAbi,
      fromBlock: start,
      toBlock: end,
    })) as unknown as DecodedFoglineLog[];
    logs.sort((x, y) =>
      x.blockNumber === y.blockNumber
        ? Number(x.logIndex) - Number(y.logIndex)
        : Number((x.blockNumber ?? 0n) - (y.blockNumber ?? 0n)),
    );
    for (const log of logs) {
      await applyLog(db, log, readDuel);
      if (log.eventName === "DuelSealed") sealed.push(String(log.args.id));
    }
    await meta.updateOne({ _id: "cursor" }, { $set: { block: (end + 1n).toString() } }, { upsert: true });
  }
  return { from, to, sealed };
}

import type { Db } from "mongodb";
import type { PublicClient } from "viem";
import { foglineDuelsAbi } from "@fogline/contracts";
import type { Outcome } from "@fogline/engine";
import type { Config } from "./config";
import type { DuelDoc, MetaDoc, PlayerDoc } from "./db";
import { eventToUpdate, playerDeltas, type DecodedFoglineLog } from "./events";

export interface SyncCtx {
  client: PublicClient;
  db: Db;
  config: Config;
}

/** Applies one decoded log to Mongo. Re-applying a log never double counts player stats. */
export async function applyLog(db: Db, log: DecodedFoglineLog): Promise<void> {
  const duels = db.collection<DuelDoc>("duels");
  const id = log.args.id !== undefined ? String(log.args.id) : undefined;
  const current = id ? ((await duels.findOne({ _id: id })) ?? undefined) : undefined;
  const upd = eventToUpdate(log, current);
  if (!upd) return;
  await duels.updateOne(
    { _id: upd.duelId },
    { $set: { ...upd.set, updatedAt: new Date() } },
    { upsert: true },
  );

  if (log.eventName === "DuelResolved") {
    // Claim the duel atomically: only the first processing wins the $inc.
    const claimed = await duels.findOneAndUpdate(
      { _id: upd.duelId, applied: { $ne: true } },
      { $set: { applied: true } },
      { returnDocument: "after" },
    );
    if (!claimed || !claimed.playerB) return;
    const players = db.collection<PlayerDoc>("players");
    for (const d of playerDeltas(claimed, Number(log.args.outcome) as Outcome)) {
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
      await applyLog(db, log);
      if (log.eventName === "DuelSealed") sealed.push(String(log.args.id));
    }
    await meta.updateOne({ _id: "cursor" }, { $set: { block: (end + 1n).toString() } }, { upsert: true });
  }
  return { from, to, sealed };
}

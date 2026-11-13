import { MongoClient } from "mongodb";
import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { foglineDuelsAbi } from "@fogline/contracts";
import { loadConfig } from "./config";
import type { BattleDoc, DuelDoc } from "./db";
import { createDecryptor } from "./relayer";
import { resolveDuel, type Hex, type ResolverDeps } from "./resolver";
import { syncOnce } from "./sync";

async function main() {
  const config = loadConfig();
  const mongo = new MongoClient(config.mongoUrl);
  await mongo.connect();
  const db = mongo.db();
  const duels = db.collection<DuelDoc>("duels");
  const battles = db.collection<BattleDoc>("battles");

  const transport = http(config.rpcUrl);
  const client = createPublicClient({ chain: sepolia, transport });
  const account = privateKeyToAccount(config.resolverKey);
  const wallet = createWalletClient({ account, chain: sepolia, transport });
  const decrypt = await createDecryptor(config.rpcUrl);

  const deps: ResolverDeps = {
    decrypt,
    readDuel: async (id) => {
      const d = (await client.readContract({
        address: config.contract,
        abi: foglineDuelsAbi,
        functionName: "getDuel",
        args: [BigInt(id)],
      })) as unknown as { status: number; mapSeed: bigint };
      return { status: Number(d.status), mapSeed: BigInt(d.mapSeed) };
    },
    sendResolve: async (a) => {
      const hash = await wallet.writeContract({
        address: config.contract,
        abi: foglineDuelsAbi,
        functionName: "resolveDuel",
        args: [a.id, a.clearA, a.clearB, a.clearSeed, a.decryptionProof, a.outcome, a.replayHash],
      });
      const receipt = await client.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error(`resolveDuel reverted in ${hash}`);
      return hash as Hex;
    },
    saveBattle: async (id, log) => {
      await battles.updateOne({ _id: id }, { $set: { log, replayHash: log.replayHash } }, { upsert: true });
    },
    recordTx: async (id, tx) => {
      await duels.updateOne({ _id: id }, { $set: { resolveTx: tx, updatedAt: new Date() } });
    },
  };

  let running = true;
  let wake: (() => void) | undefined;
  const stop = () => {
    running = false;
    wake?.();
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  const resolveOne = async (id: string) => {
    if (!running) return;
    try {
      const doc = await duels.findOne({ _id: id });
      if (!doc?.handles) {
        console.warn(`duel ${id}: no handles stored yet, skipping`);
        return;
      }
      const res = await resolveDuel(deps, id, doc.handles);
      console.log(`duel ${id}: ${res}`);
    } catch (err) {
      console.error(`duel ${id}: resolve failed`, err);
    }
  };

  // Catch up on duels that were sealed while the indexer was down.
  for (const d of await duels.find({ status: "sealed" }, { projection: { _id: 1 } }).toArray()) {
    await resolveOne(d._id);
  }

  const sleep = (ms: number) =>
    new Promise<void>((r) => {
      const t = setTimeout(r, ms);
      wake = () => {
        clearTimeout(t);
        r();
      };
    });

  while (running) {
    try {
      const { sealed } = await syncOnce({ client, db, config });
      for (const id of sealed) await resolveOne(id);
    } catch (err) {
      console.error("sync failed", err);
    }
    if (running) await sleep(config.pollMs);
  }
  await mongo.close();
  console.log("indexer stopped");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

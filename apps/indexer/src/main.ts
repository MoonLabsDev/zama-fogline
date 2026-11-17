import { MongoClient } from "mongodb";
import { createPublicClient, createWalletClient, defineChain, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { foglineDuelsAbi } from "@fogline/contracts";
import { loadConfig } from "./config";
import type { BattleDoc, DuelDoc } from "./db";
import { createDecryptor, createMockDecryptor } from "./relayer";
import { resolveDuel, type Hex, type ResolverDeps } from "./resolver";
import { dueDuels, failureFields } from "./schedule";
import { syncOnce } from "./sync";

async function main() {
  const config = loadConfig();
  const mongo = new MongoClient(config.mongoUrl);
  await mongo.connect();
  const db = mongo.db();
  const duels = db.collection<DuelDoc>("duels");
  const battles = db.collection<BattleDoc>("battles");

  const transport = http(config.rpcUrl);
  const chain =
    config.chain === "local"
      ? defineChain({
          id: 31337,
          name: "Fogline local",
          nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
          rpcUrls: { default: { http: [config.rpcUrl] } },
        })
      : sepolia;
  const client = createPublicClient({ chain, transport });
  const account = privateKeyToAccount(config.resolverKey);
  const wallet = createWalletClient({ account, chain, transport });
  if (config.chain === "local") console.log(`Local mode: FHEVM mock node at ${config.rpcUrl}`);

  // Refuse to run with a key the contract does not accept: every resolve would revert.
  const onchainResolver = (await client.readContract({
    address: config.contract,
    abi: foglineDuelsAbi,
    functionName: "resolver",
  })) as string;
  if (onchainResolver.toLowerCase() !== account.address.toLowerCase()) {
    console.error(
      [
        "FATAL: RESOLVER_PRIVATE_KEY does not belong to the contract's resolver.",
        `  contract ${config.contract} resolver(): ${onchainResolver}`,
        `  RESOLVER_PRIVATE_KEY address:        ${account.address}`,
        "Fix the key in .env, or as the contract owner run",
        `  npx hardhat --network sepolia fogline:set-resolver --address ${account.address}`,
      ].join("\n"),
    );
    await mongo.close();
    process.exit(1);
  }
  const decrypt = await (config.chain === "local" ? createMockDecryptor : createDecryptor)(config.rpcUrl);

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

  // One attempt per due duel. Failures are recorded on the doc with a growing backoff, so a
  // duel stays in the queue until it resolves (or the chain moves it out of Sealed).
  const resolveOne = async (doc: DuelDoc) => {
    if (!running || !doc.handles) return;
    try {
      const res = await resolveDuel(deps, doc._id, doc.handles);
      console.log(`duel ${doc._id}: ${res}`);
      if (doc.resolveAttempts || doc.nextAttemptAt || doc.lastError) {
        await duels.updateOne(
          { _id: doc._id },
          { $unset: { resolveAttempts: "", nextAttemptAt: "", lastError: "" } },
        );
      }
    } catch (err) {
      const fields = failureFields(doc.resolveAttempts, err, new Date());
      console.error(
        `duel ${doc._id}: resolve attempt ${fields.resolveAttempts} failed, next try at ${fields.nextAttemptAt.toISOString()}`,
        err,
      );
      await duels.updateOne({ _id: doc._id }, { $set: fields });
    }
  };

  const resolveDue = async () => {
    const sealed = await duels
      .find(
        { status: "sealed" },
        { projection: { _id: 1, status: 1, handles: 1, resolveAttempts: 1, nextAttemptAt: 1, lastError: 1 } },
      )
      .toArray();
    for (const d of dueDuels(sealed, new Date())) {
      if (!running) break;
      await resolveOne(d);
    }
  };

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
      await syncOnce({ client, db, config });
    } catch (err) {
      console.error("sync failed", err);
    }
    // Every iteration re-reads all sealed duels from Mongo, so failed or missed ones are retried.
    try {
      await resolveDue();
    } catch (err) {
      console.error("resolve pass failed", err);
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

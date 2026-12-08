import { createServer } from "node:http";
import { MongoClient } from "mongodb";
import { createPublicClient, createWalletClient, defineChain } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { foglineDuelsAbi } from "@fogline/contracts";
import { LOCAL_CHAIN_ID, loadConfig } from "./config";
import { BATTLES, JOBS, duelCollection, type BattleDoc, type DuelRow, type ResolveJob } from "./db";
import { createDecryptor, createMockDecryptor } from "./relayer";
import { resolveDuel, type Hex, type ResolverDeps } from "./resolver";
import { rpcTransport } from "./rpc";
import { dueDuels, failureFields, type ResolveCandidate } from "./schedule";

/*
 * Resolver worker, the third process next to `evm-indexer index` and `evm-indexer process`.
 * It reads sealed duels from the processor's Duel entities, decrypts them through the relayer,
 * simulates the battle and sends resolveDuel. Its own state (retries, tx hash) and the battle
 * logs live outside the entity collections, so a processor replay never touches them.
 */

const HEALTH_WINDOW_MS = 60_000;
const SHUTDOWN_TIMEOUT_MS = 30_000;

async function main() {
  const config = loadConfig();
  const mongo = new MongoClient(config.mongoUri);
  await mongo.connect();
  const db = mongo.db(config.mongoDb);
  const duels = db.collection<DuelRow>(duelCollection(config.chainId));
  const jobs = db.collection<ResolveJob>(JOBS);
  const battles = db.collection<BattleDoc>(BATTLES);

  const transport = rpcTransport(config.rpcUrls);
  const chain =
    config.chainId === LOCAL_CHAIN_ID
      ? defineChain({
          id: LOCAL_CHAIN_ID,
          name: "Fogline local",
          nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
          rpcUrls: { default: { http: config.rpcUrls } },
        })
      : sepolia;
  const client = createPublicClient({ chain, transport });
  const account = privateKeyToAccount(config.resolverKey);
  const wallet = createWalletClient({ account, chain, transport });
  console.log(`resolver: chain ${config.chainId}, ${config.rpcUrls.length} RPC(s), account ${account.address}`);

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
  const decrypt = await (config.chainId === LOCAL_CHAIN_ID ? createMockDecryptor : createDecryptor)(config.rpcUrls[0]);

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
      await jobs.updateOne({ _id: id }, { $set: { resolveTx: tx, updatedAt: new Date() } }, { upsert: true });
    },
  };

  // ---- health: 200 while the loop made progress in the last minute ----
  let lastProgress = Date.now();
  let lastPass: { at: string; due: number } | undefined;
  const server = createServer((req, res) => {
    const healthy = Date.now() - lastProgress < HEALTH_WINDOW_MS;
    if (req.url === "/health") {
      res.writeHead(healthy ? 200 : 503, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: healthy }));
    } else if (req.url === "/status") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ chainId: config.chainId, healthy, lastPass }));
    } else {
      res.writeHead(404).end();
    }
  });
  server.listen(config.port, () => console.log(`resolver: status server on :${config.port}`));

  // ---- shutdown: finish the current duel, then close ----
  let running = true;
  let wake: (() => void) | undefined;
  const stop = () => {
    if (!running) return;
    running = false;
    console.log("resolver: stopping after the current duel");
    wake?.();
    setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  const sleep = (ms: number) =>
    new Promise<void>((r) => {
      const t = setTimeout(r, ms);
      wake = () => {
        clearTimeout(t);
        r();
      };
    });

  // One attempt per due duel. Failures are kept on the job with a growing backoff, so a duel stays
  // in the queue until it resolves (or the chain moves it out of Sealed).
  const resolveOne = async (c: ResolveCandidate, job?: ResolveJob) => {
    if (!running || !c.handles) return;
    try {
      const res = await resolveDuel(deps, c._id, c.handles);
      console.log(`duel ${c._id}: ${res}`);
      if (job?.resolveAttempts || job?.nextAttemptAt || job?.lastError) {
        await jobs.updateOne({ _id: c._id }, { $unset: { resolveAttempts: "", nextAttemptAt: "", lastError: "" } });
      }
    } catch (err) {
      const fields = failureFields(job?.resolveAttempts, err, new Date());
      console.error(
        `duel ${c._id}: resolve attempt ${fields.resolveAttempts} failed, next try at ${fields.nextAttemptAt.toISOString()}`,
        err,
      );
      await jobs.updateOne({ _id: c._id }, { $set: { ...fields, updatedAt: new Date() } }, { upsert: true });
    }
  };

  const pass = async () => {
    const sealed = await duels
      .find({ status: "sealed" }, { projection: { _id: 1, status: 1, handleA: 1, handleB: 1, handleSeed: 1 } })
      .toArray();
    const jobDocs = await jobs.find({ _id: { $in: sealed.map((d) => d._id) } }).toArray();
    const byId = new Map(jobDocs.map((j) => [j._id, j]));
    const candidates: ResolveCandidate[] = sealed.map((d) => ({
      _id: d._id,
      status: d.status,
      handles: d.handleA && d.handleB && d.handleSeed ? { a: d.handleA, b: d.handleB, seed: d.handleSeed } : undefined,
      nextAttemptAt: byId.get(d._id)?.nextAttemptAt,
    }));
    const due = dueDuels(candidates, new Date());
    for (const c of due) {
      if (!running) break;
      await resolveOne(c, byId.get(c._id));
    }
    lastPass = { at: new Date().toISOString(), due: due.length };
  };

  while (running) {
    try {
      await pass();
      lastProgress = Date.now();
    } catch (err) {
      console.error("resolver pass failed", err);
    }
    if (running) await sleep(config.pollMs);
  }
  server.close();
  await mongo.close();
  console.log("resolver stopped");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

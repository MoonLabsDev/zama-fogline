/**
 * `yarn dev:local`: a full Fogline stack on this machine, without Zama and without real gas.
 *
 * 1. Starts a Hardhat node with the FHEVM mock on LOCAL_RPC_URL (default port 8546), unless
 *    one already answers there.
 * 2. Deploys FoglineDuels and sets the resolver to a Hardhat test account.
 * 3. Starts MongoDB (docker compose) if needed and empties the `fogline-local` database, since
 *    the in-memory chain starts empty every time.
 * 4. Runs the evm-indexer `index` and `process` processes, the resolver worker and the web app
 *    in local mode (CHAIN_ID=31337, NEXT_PUBLIC_CHAIN=local).
 *
 * The mock is not confidential: the node logs every clear value. Local testing only.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { MongoClient } from "mongodb";
import { createPublicClient, createWalletClient, defineChain, http, type Abi, type Hex } from "viem";
import { mnemonicToAccount } from "viem/accounts";

const ROOT = resolve(import.meta.dirname, "..");
const RPC_URL = process.env.LOCAL_RPC_URL || "http://127.0.0.1:8546";
const MONGO_BASE = process.env.LOCAL_MONGO_URL || "mongodb://localhost:27017";
const MONGO_DB = "fogline-local";
const MONGO_URL = `${MONGO_BASE.replace(/\/$/, "")}/${MONGO_DB}`;
const MNEMONIC = "test test test test test test test test test test test junk";
const ARTIFACT = resolve(ROOT, "packages/contracts/artifacts/contracts/FoglineDuels.sol/FoglineDuels.json");

/** Hardhat's default accounts; the keys are public. Index 6 is the mock relayer signer, avoid it. */
const deployer = mnemonicToAccount(MNEMONIC, { addressIndex: 0 });
const resolverAccount = mnemonicToAccount(MNEMONIC, { addressIndex: 3 });
const resolverKey = (() => {
  const key = resolverAccount.getHdKey().privateKey;
  if (!key) throw new Error("Could not derive the resolver key");
  return `0x${Buffer.from(key).toString("hex")}` as Hex;
})();

const chain = defineChain({
  id: 31337,
  name: "Fogline local",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
});

const children: ChildProcess[] = [];
const port = new URL(RPC_URL).port || "8546";

function log(msg: string) {
  console.log(`\x1b[33m[dev:local]\x1b[0m ${msg}`);
}

function run(name: string, color: number, args: string[], env: Record<string, string> = {}): ChildProcess {
  const child = spawn(`yarn ${args.join(" ")}`, {
    cwd: ROOT,
    shell: true,
    env: { ...process.env, FORCE_COLOR: "1", ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const prefix = `\x1b[${color}m[${name}]\x1b[0m `;
  const pipe = (stream: NodeJS.ReadableStream, out: NodeJS.WriteStream) => {
    let buf = "";
    stream.on("data", (d: Buffer) => {
      buf += d.toString();
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? "";
      for (const l of lines) out.write(prefix + l + "\n");
    });
  };
  pipe(child.stdout!, process.stdout);
  pipe(child.stderr!, process.stderr);
  child.on("exit", (code) => log(`${name} exited (${code ?? "signal"})`));
  children.push(child);
  return child;
}

function stopAll() {
  for (const c of children) {
    if (c.pid === undefined || c.exitCode !== null) continue;
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" });
    else c.kill("SIGTERM");
  }
}

async function rpc(method: string): Promise<unknown> {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: [] }),
  });
  const body = (await res.json()) as { result?: unknown; error?: { message: string } };
  if (body.error) throw new Error(body.error.message);
  return body.result;
}

async function mockNodeUp(): Promise<boolean> {
  try {
    await rpc("fhevm_relayer_metadata");
    return true;
  } catch {
    return false;
  }
}

async function waitFor(what: string, check: () => Promise<boolean>, timeoutMs: number) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

async function startChain() {
  if (await mockNodeUp()) {
    log(`Using the FHEVM mock node already running at ${RPC_URL}`);
    return;
  }
  try {
    await rpc("eth_chainId");
    throw new Error(`${RPC_URL} answers but is not a Hardhat node with the FHEVM mock. Set LOCAL_RPC_URL to a free port.`);
  } catch (e) {
    if ((e as Error).message.includes("not a Hardhat node")) throw e;
  }
  log(`Starting the Hardhat node with the FHEVM mock on port ${port}…`);
  run("chain", 35, ["workspace", "@fogline/contracts", "hardhat", "node", "--network", "hardhat", "--no-deploy", "--port", port]);
  await waitFor("the Hardhat node", mockNodeUp, 180_000);
}

async function deploy(): Promise<{ address: Hex; block: bigint }> {
  if (!existsSync(ARTIFACT)) {
    log("Compiling contracts…");
    const r = spawnSync("yarn", ["workspace", "@fogline/contracts", "compile"], { cwd: ROOT, shell: true, stdio: "inherit" });
    if (r.status !== 0) throw new Error("Contract compilation failed");
  }
  const artifact = JSON.parse(readFileSync(ARTIFACT, "utf8")) as { abi: Abi; bytecode: Hex };
  const transport = http(RPC_URL);
  const client = createPublicClient({ chain, transport });
  const wallet = createWalletClient({ account: deployer, chain, transport });

  const hash = await wallet.deployContract({ abi: artifact.abi, bytecode: artifact.bytecode });
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (!receipt.contractAddress) throw new Error("Deployment returned no contract address");
  const address = receipt.contractAddress;
  const setHash = await wallet.writeContract({
    address,
    abi: artifact.abi,
    functionName: "setResolver",
    args: [resolverAccount.address],
  });
  await client.waitForTransactionReceipt({ hash: setHash });
  return { address, block: receipt.blockNumber };
}

async function mongoReachable(): Promise<boolean> {
  const client = new MongoClient(MONGO_URL, { serverSelectionTimeoutMS: 1500 });
  try {
    await client.connect();
    await client.db().command({ ping: 1 });
    return true;
  } catch {
    return false;
  } finally {
    await client.close().catch(() => {});
  }
}

async function startMongo() {
  if (!(await mongoReachable())) {
    log("Starting MongoDB (docker compose up -d mongo)…");
    const r = spawnSync("docker", ["compose", "up", "-d", "mongo"], { cwd: ROOT, stdio: "inherit", shell: true });
    if (r.status !== 0) throw new Error("Could not start MongoDB. Is Docker running? Or set LOCAL_MONGO_URL.");
    await waitFor("MongoDB", mongoReachable, 60_000);
  }
  // Fresh chain, fresh index: stale duels from an earlier run would point at nothing.
  const client = new MongoClient(MONGO_URL);
  await client.connect();
  await client.db().dropDatabase();
  await client.close();
}

async function main() {
  process.on("SIGINT", () => {
    stopAll();
    process.exit(0);
  });
  process.on("exit", stopAll);

  await startChain();
  const { address, block } = await deploy();
  log(`FoglineDuels deployed at ${address} (block ${block}), resolver ${resolverAccount.address}`);
  await startMongo();
  log(`MongoDB ready, database fogline-local emptied`);

  // Same layout as cSDC: indexer (raw events) and processor (entities) are separate evm-indexer
  // processes that share only MongoDB; the resolver worker acts on the processor's entities.
  const indexerEnv = {
    CHAIN_ID: "31337",
    RPC_URL,
    MONGO_URI: MONGO_BASE,
    MONGO_DB,
    FOGLINE_ADDRESS: address,
    START_BLOCK: String(block),
  };
  run("index", 36, ["workspace", "@fogline/indexer", "index"], { ...indexerEnv, PORT: "3101" });
  run("process", 34, ["workspace", "@fogline/indexer", "process"], { ...indexerEnv, PORT: "3102" });
  run("resolve", 35, ["workspace", "@fogline/indexer", "resolve"], {
    ...indexerEnv,
    RESOLVER_PRIVATE_KEY: resolverKey,
    PORT: "3103",
  });
  run("web", 32, ["workspace", "@fogline/web", "dev"], {
    NEXT_PUBLIC_CHAIN: "local",
    NEXT_PUBLIC_LOCAL_RPC_URL: RPC_URL,
    NEXT_PUBLIC_FOGLINE_ADDRESS: address,
    MONGO_URI: MONGO_BASE,
    MONGO_DB,
  });

  log("Open http://localhost:3000 and connect as Player A or Player B (Hardhat test accounts, no wallet needed).");
  log("Two players: use a second browser or a private window for the other side. Ctrl+C stops everything.");
}

main().catch((e) => {
  console.error(`\x1b[31m[dev:local]\x1b[0m ${(e as Error).message}`);
  stopAll();
  process.exit(1);
});

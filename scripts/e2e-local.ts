/**
 * `yarn e2e:local`: plays one duel against a running `yarn dev:local` stack and waits until the
 * indexer, processor and resolver have carried it to "resolved" with a battle log and leaderboard.
 *
 * Reads the contract address from the web API's duel list is not possible before the first duel,
 * so it takes FOGLINE_ADDRESS from the env or from the dev:local log line.
 */
import { readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, defineChain, http, parseEventLogs, type Hex } from "viem";
import { mnemonicToAccount } from "viem/accounts";
import { foglineDuelsAbi } from "@fogline/contracts";
import { mockEncryptUint32 } from "@fogline/contracts/exports/mock";
import { encodePlacement, type Placement } from "@fogline/engine";

const RPC = process.env.LOCAL_RPC_URL || "http://127.0.0.1:8546";
const WEB = process.env.WEB_URL || "http://localhost:3000";
const MNEMONIC = "test test test test test test test test test test test junk";

function contractAddress(): Hex {
  if (process.env.FOGLINE_ADDRESS) return process.env.FOGLINE_ADDRESS as Hex;
  const logFile = process.argv[2];
  if (logFile) {
    const m = readFileSync(logFile, "utf8").match(/FoglineDuels deployed at (0x[0-9a-fA-F]{40})/g);
    if (m) return m[m.length - 1].split(" ").pop() as Hex;
  }
  throw new Error("set FOGLINE_ADDRESS or pass the dev:local log file");
}

const chain = defineChain({
  id: 31337,
  name: "local",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [RPC] } },
});
const client = createPublicClient({ chain, transport: http(RPC) });
const a = mnemonicToAccount(MNEMONIC, { addressIndex: 1 });
const b = mnemonicToAccount(MNEMONIC, { addressIndex: 2 });
const walletA = createWalletClient({ account: a, chain, transport: http(RPC) });
const walletB = createWalletClient({ account: b, chain, transport: http(RPC) });

const placement: Placement = {
  slots: [
    { x: 1, row: 1 },
    { x: 3, row: 1 },
    { x: 5, row: 1 },
    { x: 4, row: 0 },
  ],
  troops: [0, 1, 2],
  hero: 1,
};

async function send(wallet: typeof walletA, address: Hex, functionName: string, args: unknown[]) {
  const hash = await wallet.writeContract({ address, abi: foglineDuelsAbi, functionName, args } as never);
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`${functionName} reverted`);
  return receipt;
}

async function main() {
  const address = contractAddress();
  const created = await send(walletA, address, "createDuel", ["0x0000000000000000000000000000000000000000"]);
  const [ev] = parseEventLogs({ abi: foglineDuelsAbi, logs: created.logs, eventName: "DuelCreated" });
  const id = (ev as unknown as { args: { id: bigint } }).args.id;
  console.log(`duel ${id} created`);
  await send(walletB, address, "joinDuel", [id]);
  for (const [wallet, user] of [
    [walletA, a.address],
    [walletB, b.address],
  ] as const) {
    const enc = await mockEncryptUint32(RPC, address, user, encodePlacement(placement));
    await send(wallet, address, "submitPlacement", [id, enc.handle, enc.proof]);
  }
  console.log(`duel ${id} sealed, waiting for indexer → processor → resolver …`);

  const started = Date.now();
  for (;;) {
    const res = await fetch(`${WEB}/api/duels/${id}`);
    const duel = res.ok ? ((await res.json()) as { status: string; resolveTx?: string; outcome?: number }) : undefined;
    if (duel?.status === "resolved") {
      const log = await fetch(`${WEB}/api/duels/${id}/log`);
      const board = (await (await fetch(`${WEB}/api/leaderboard`)).json()) as { players: unknown[] };
      console.log(
        `duel ${id} resolved after ${((Date.now() - started) / 1000).toFixed(1)}s: outcome ${duel.outcome}, tx ${duel.resolveTx}, ` +
          `battle log ${log.ok ? "ok" : "missing"}, leaderboard rows ${board.players.length}`,
      );
      if (!log.ok || !duel.resolveTx) process.exit(1);
      return;
    }
    if (Date.now() - started > 120_000) throw new Error(`timeout, last status ${duel?.status ?? "unknown"}`);
    await new Promise((r) => setTimeout(r, 1000));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

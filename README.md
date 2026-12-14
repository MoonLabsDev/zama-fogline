# Fogline

Fogline is a turn-based tactics duel with **sealed deployment**, built on Zama FHEVM (Sepolia) for the Zama Developer Program Season 5, Confidential Gaming. Two players see the same 8x8 map and each secretly places three troops and one hero in their own half. Once both placements are locked in, the contract makes them decryptable, the battle is simulated automatically, and anyone can replay and verify it. There are no stakes or money, only a points leaderboard.

> **Disclaimer:** This project is not audited, endorsed or operated by Zama. Use at your own risk.

## How to play

Play at https://fogline.moon-labs.io. You need a browser wallet (for example MetaMask) on Sepolia with a little Sepolia ETH for gas; the [Google Cloud faucet](https://cloud.google.com/application/web3/faucet/ethereum/sepolia) gives it out for free (also linked in the app).

1. **Connect.** Click connect in the header. If your wallet is on another network, use "Switch to Sepolia".
2. **Start a duel.** In the lobby, either click **Create open duel** (anyone can join) or enter an address under **Challenge an address** to fight one specific player. You can also pick a duel from **Open duels** and click **Join**.
3. **Read the map.** Both players see the same 8x8 map. It is mirrored, so both halves are equally good. Forests give +1 defence and cost 2 movement, hills give ranged units +1 range and cost 2 movement, water blocks movement. Each tile shows its effect and movement cost.
4. **Place your army.** Pick a hero, then click tiles in your own half (the enemy half is covered by fog) to place three troops and the hero. For each troop choose Spearman, Rider or Archer. The panel next to the map shows each unit's stats and what it is strong and weak against.
5. **Seal.** Click **Seal placement**. Your browser encrypts the placement and sends it to the contract. From now on nobody can read it, not your opponent and not the server. Only you see your own setup again ("Your sealed setup · only visible to you").
6. **Wait for the battle.** When both players have sealed, the battle runs automatically within a minute or two. You have 24 hours after the opponent joins to seal. If your opponent never seals, click **Claim timeout** after the deadline and win by forfeit. A duel nobody joined can be closed with **Cancel duel**.
7. **Watch and verify.** Press play to watch the battle replay round by round with its event log. **Verify this battle** re-runs the battle in your browser from the values stored onchain and checks that it matches the recorded result.
8. **Climb the leaderboard.** A win gives 3 points, a draw 1, a loss 0. There is no money at stake.

**Tactics.** Spearmen beat Riders, Riders beat Archers, Archers beat Spearmen (strong hits deal 6/4 damage, weak ones 3/4). Your hero is your king: if it dies you lose at once, so keep it out of the first clash unless it is a Bulwark. Since you cannot see the enemy setup, you are guessing what the opponent fears and what they will expect from you. That guess is the game.

## How a duel works (onchain)

1. **Create.** A player calls `createDuel(opponent)` (or leaves it open as a lobby game). The contract derives a public map seed.
2. **Join.** The opponent calls `joinDuel(id)` if the duel is open. The placement deadline is join time + 24h.
3. **Place.** Each player picks tiles in their own half, three troop types and a hero. The browser encrypts the placement (one `euint32`) with the Zama relayer SDK and calls `submitPlacement`.
4. **Seal.** When the second placement arrives, the contract draws a random battle seed with `FHE.randEuint64()` and marks both placements and the seed as publicly decryptable.
5. **Resolve.** The resolver fetches the public decryption from the relayer, runs the battle engine, and calls `resolveDuel` with the KMS decryption proof, the outcome and a replay hash. The contract verifies the proof, stores the cleartexts, and awards points (win 3, draw 1, loss 0).
6. **Replay and verify.** The web app plays the battle back. "Verify" re-runs the engine in the browser from the cleartexts stored onchain and compares the replay hash.

## Why this needs FHE

- **Second-mover advantage.** If placements were public, whoever deploys second counters the first. Sealed placement removes that.
- **No reveal refusal.** In commit-reveal, a losing player can simply refuse to reveal. Here the contract itself makes the sealed placements publicly decryptable the moment the second one arrives, so no player cooperation is needed.
- **Unknown seed.** The battle seed is drawn onchain at sealing time. Nobody, neither players nor resolver, knows it while placing.
- **Checkable results.** The resolver must submit the KMS decryption proof. The contract verifies it with `FHE.checkSignatures` and stores the cleartext inputs onchain, so anyone can re-run the battle from chain data alone and compare the replay hash.

## What stays encrypted, who can see it, and when

Each placement is one `euint32` (tile, troop type and hero of all four units packed into 32 bits), encrypted in the player's browser before it leaves the machine. The battle seed is one `euint64` drawn by the contract.

| Value | Type | Until both players sealed | From sealing until resolve | After resolve |
|-------|------|---------------------------|----------------------------|---------------|
| Map seed | `uint64`, clear | everyone | everyone | everyone |
| Placement of player A | `euint32` | **player A** and the contract only (`FHE.allowThis`, `FHE.allow(placement, playerA)`) | publicly decryptable (`FHE.makePubliclyDecryptable`) | cleartext stored onchain |
| Placement of player B | `euint32` | **player B** and the contract only | publicly decryptable | cleartext stored onchain |
| Battle seed | `euint64` | does not exist yet | publicly decryptable, drawn in the same transaction | cleartext stored onchain |
| Outcome, replay hash, points | clear | n/a | n/a | everyone |

Nobody else is ever on the ACL before sealing: not the opponent, not the resolver, not the deployer. The server does not hold a decryption key; the Zama KMS releases the cleartext only once the contract has marked a value publicly decryptable, and that happens only in the transaction that receives the second placement.

### Why early visibility would break the game

- **Opponent's placement visible before you seal.** The second player would simply counter the first: spearmen in front of the riders, archers out of reach, the hero away from the main attack. Every duel would be won by whoever waits longer. Sealed placement is what makes Fogline a game of reading your opponent instead of reacting to them.
- **Your own placement readable by the opponent through the chain.** Transactions are public. Without encryption, the calldata of `submitPlacement` would show the setup to anyone watching the mempool, so the opponent could still wait, read it and answer.
- **Battle seed known before placing.** The seed decides which side acts first in each of the up to 20 rounds. With the seed known, both players could simulate every candidate setup offline and pick the one that wins against the expected answer. Placement would become a computation, not a decision.
- **Battle seed known to one side or to the resolver.** That party could time its placement, or the resolver could favour one player. The seed is drawn only when the second placement arrives, after both setups are fixed, and it is encrypted at birth.
- **Commit-reveal instead of FHE.** A losing player could simply refuse to reveal. Here no player has to reveal anything; the contract opens both placements itself.

## Where randomness is used

| Random value | Source | Used for | Why this source |
|--------------|--------|----------|-----------------|
| Map seed | `keccak256(block.prevrandao, duel id, contract address)` in `createDuel` | terrain of the 8x8 map (forests, hills, water), generated by the engine's splitmix64 PRNG from this seed and mirrored to both halves | must be public before placement, because both players plan on the same map; it only shapes a symmetric map, so knowing it early gives nobody an edge |
| Battle seed | `FHE.randEuint64()` in the transaction of the second placement | seeds the engine's PRNG; each round one PRNG bit decides which side has initiative (acts first) | must stay unknown until both placements are fixed; encrypted onchain randomness gives a value that nobody, including the resolver, can read or influence before it is made public |

Everything else in the battle is deterministic: movement, targeting (taunting Bulwark, then lowest HP, ties by unit id) and damage follow fixed rules. Given the two placements and the two seeds, anyone gets the same battle, which is what the **Verify** button checks.

## Game rules

**Map.** 8x8, generated from the map seed for the top half and point-mirrored, so both halves are equal. Terrain: Plains; Forest (+1 defence, movement cost 2); Hill (+1 range for ranged units on it, movement cost 2); Water (impassable, at most 3 per half, never on the middle rows). Each player places in their own half only.

**Units.**

| Unit | HP | ATK | DEF | MOVE | RANGE | Strong vs | Weak vs |
|------|----|-----|-----|------|-------|-----------|---------|
| Spearman | 10 | 4 | 1 | 2 | 1 | Rider | Archer |
| Rider | 9 | 4 | 0 | 4 | 1 | Archer | Spearman |
| Archer | 7 | 3 | 0 | 2 | 2 | Spearman | Rider |
| Hero | 14 | 4 | 1 | 3 | 1 | none | none |

Strong deals 6/4 damage, weak 3/4, otherwise 4/4. Heroes are neutral.

**Heroes.**

0. Standard-Bearer: adjacent allies get +1 DEF.
1. Bulwark: HP 20, DEF 2; enemies that have him in range must target him.
2. Field Medic: at the end of each round heals adjacent allies and herself by 1 HP.
3. Storm Rider: MOVE 6 in round 1, MOVE 3 afterwards.
4. Falcon Eye: RANGE 2 and always acts first in a round.

**Battle.** Up to 20 rounds, fully automatic. Each round a PRNG bit picks the initiative side. A unit attacks if an enemy is in range, otherwise moves toward the nearest reachable enemy and then attacks if possible. Targets: a taunting Bulwark, else lowest HP.

**Win conditions.** A side loses immediately when its hero dies or it has no units left. After round 20 the side with more total remaining HP wins; equal HP is a draw.

## Fairness and verification

- The battle engine (`packages/engine`) is a pure, deterministic TypeScript package. The resolver and the browser import the same code.
- The replay hash is `keccak256` of a canonical JSON (sorted keys, no whitespace, bigints as decimal strings) of the version, map seed, battle seed, both placements, all rounds and the result.
- The contract stores the cleartext placements and battle seed after resolve. The **Verify** button on the duel page reads them from the contract, re-simulates, and compares the resulting hash with the one stored onchain.

## Architecture

```
packages/contracts   Hardhat 2 + @fhevm/solidity, FoglineDuels.sol
packages/engine      pure TypeScript simulation (vitest)
apps/indexer         evm-indexer index + process (chain events -> MongoDB entities), resolver worker (public decrypt, simulate, resolveDuel)
apps/web             Next.js 16 + wagmi + @zama-fhe/relayer-sdk, API routes read MongoDB
docker-compose.yml   MongoDB for local development
```

```
Browser (web)                 Sepolia: FoglineDuels              index/process + resolver      MongoDB
  | encrypt placement (relayer SDK)    |                               |                          |
  |--- submitPlacement --------------->|                               |                          |
  |                                    | 2nd placement: randEuint64,   |                          |
  |                                    | makePubliclyDecryptable       |                          |
  |                                    |--- DuelSealed --------------->|                          |
  |                                    |                               | publicDecrypt (relayer)  |
  |                                    |                               | simulate (engine)        |
  |                                    |                               |--- duels, battle log --->|
  |                                    |<-- resolveDuel(cleartexts,    |                          |
  |                                    |    KMS proof, outcome, hash)  |                          |
  |                                    | checkSignatures, store, points|                          |
  |<-- /api/* duels, logs, leaderboard ------------------------------------------------------------|
  | Verify: re-run engine from onchain cleartexts, compare replay hash                              |
```

## Repository layout

```
packages/contracts/   contracts/FoglineDuels.sol, deploy/, test/, tasks/, hardhat.config.ts
packages/engine/      src/ (rules, map, pathfinding, simulate, canonical JSON), test/
apps/indexer/         chains.ts, addresses.ts, schema.ts, indexer.config.ts, abis/ (evm-indexer project),
                      src/ (event handlers, resolver worker, throttled RPC), test/
apps/web/             app/ (pages and /api routes), components/, lib/, test/
```

## Local mock mode (no Zama, no gas)

Plays complete duels on this machine, with no Sepolia, no Zama relayer, no wallet extension and no real gas:

```bash
yarn install
yarn dev:local
```

Needs only Node and Docker (for MongoDB). Then open http://localhost:3000 and click **Player A** or **Player B** in the header. These are Hardhat test accounts that the local node signs for. To play both sides, use a second browser or a private window, or disconnect and pick the other player.

What `yarn dev:local` (`scripts/dev-local.ts`) does:

1. Starts a Hardhat node with the FHEVM mock on port 8546, or reuses one already running there. The default 8545 is left free for other local chains.
2. Deploys `FoglineDuels` and makes Hardhat account 3 the resolver.
3. Starts MongoDB with `docker compose up -d mongo` if it is not reachable, and empties the `fogline-local` database, because the chain starts empty every time.
4. Runs the three backend processes against chain 31337 (`index` on port 3101, `process` on 3102, `resolve` on 3103) and the web app with `NEXT_PUBLIC_CHAIN=local`. Ctrl+C stops everything.

With the stack running, `yarn e2e:local <dev-local log file>` (or with `FOGLINE_ADDRESS` set) plays one duel with Hardhat accounts 1 and 2 and checks that it gets resolved, with battle log, resolve transaction and leaderboard rows.

| | Sepolia | Local mock |
|---|---|---|
| Chain | Sepolia | Hardhat node, chain id 31337, port 8546 |
| Wallet | injected browser wallet | built-in Player A / Player B test accounts |
| Encryption in the web app | relayer SDK in the browser | `POST /api/dev/encrypt` (FHEVM mock, local mode only) |
| Decryption in the resolver | Zama relayer `publicDecrypt` | FHEVM mock `publicDecrypt` |
| Database | `MONGO_URI` + `MONGO_DB` | `fogline-local` |

The mock is not confidential: the placement goes to the dev API route in clear text, and the Hardhat node logs every decrypted value. Use it to test game flow and UI, not privacy. Override the ports with `LOCAL_RPC_URL` and `LOCAL_MONGO_URL`.

To remove the local MongoDB afterwards: `docker compose down -v`.

## Prerequisites

- Node 22+ (the Zama relayer SDK requires it)
- Yarn 1 (classic)
- Docker (for MongoDB)
- A Sepolia RPC URL (`SEPOLIA_RPC_URL`, or an Infura key in `INFURA_API_KEY`)
- Funded Sepolia accounts: a deployer and a resolver (for `resolveDuel` gas), plus a wallet per player (injected browser wallet)

## Setup

1. **Install.**

   ```bash
   yarn install --frozen-lockfile
   ```

2. **Environment.** Copy `.env.example` to `.env` at the repo root and fill it in as you go (see steps 5 and 6). The indexer processes read `apps/indexer/.env` (the resolver also reads the root `.env`); see step 5. The contracts package reads `packages/contracts/.env` (step 4).

3. **Start MongoDB.**

   ```bash
   docker compose up -d
   ```

4. **Compile and test the contracts, then deploy to Sepolia.**

   ```bash
   yarn workspace @fogline/contracts compile
   yarn workspace @fogline/contracts test

   cd packages/contracts
   cp .env.example .env   # DEPLOYER_PRIVATE_KEY, RESOLVER_ADDRESS, SEPOLIA_RPC_URL or INFURA_API_KEY, ETHERSCAN_API_KEY
   yarn deploy:sepolia
   ```

   Instead of `.env` the Hardhat vars `MNEMONIC`, `INFURA_API_KEY` and `ETHERSCAN_API_KEY` work too (`npx hardhat vars set ...`); a value in `.env` wins.

   The deploy script prints the `FoglineDuels` address. If `RESOLVER_ADDRESS` is set it also calls `setResolver`. If you skipped it, set the resolver later as the contract owner (the deployer), from `packages/contracts`:

   ```bash
   npx hardhat --network sepolia fogline:set-resolver --address 0xYourResolverAddress
   ```

   The task uses the hardhat-deploy deployment address; pass `--contract 0x...` to target another one. The resolver checks at startup that `RESOLVER_PRIVATE_KEY` belongs to the onchain `resolver()` and exits with an error naming both addresses if not.

5. **Configure the indexer** (`apps/indexer/.env`):

   | Variable | Meaning |
   |----------|---------|
   | `CHAIN_ID` | `11155111` for Sepolia |
   | `RPC_URL` | Sepolia RPC endpoint, or a comma-separated failover list; a public endpoint is appended as last fallback |
   | `MONGO_URI`, `MONGO_DB` | e.g. `mongodb://localhost:27017` and `fogline` |
   | `FOGLINE_ADDRESS` | deployed contract address |
   | `START_BLOCK` | block of the deployment, where log scanning starts |
   | `RESOLVER_PRIVATE_KEY` | private key of the resolver address set on the contract (resolver only) |
   | `INDEXER_POLL_MS` | optional, default 12000 on Sepolia (about one block) |
   | `RESOLVER_POLL_MS` | optional, default 6000 |
   | `PORT` | health server port; set one per process when they run side by side |

6. **Configure the web app.** Next.js reads env files from `apps/web`, so create `apps/web/.env.local`:

   ```
   NEXT_PUBLIC_FOGLINE_ADDRESS=0x...
   NEXT_PUBLIC_SEPOLIA_RPC_URL=https://...
   MONGO_URI=mongodb://localhost:27017
   MONGO_DB=fogline
   ```

7. **Run.** In four terminals:

   ```bash
   PORT=3101 yarn dev:indexer     # chain logs -> sys_events
   PORT=3102 yarn dev:processor   # sys_events -> Duel / Player entities
   PORT=3103 yarn dev:resolver    # sealed duels -> decrypt, simulate, resolveDuel
   yarn dev:web
   ```

   Each backend process answers `/health` and `/status` on its port.

   Open http://localhost:3000 and connect an injected wallet on Sepolia. `yarn dev:web` first copies the relayer SDK bundle into `apps/web/public` (the `predev` script).

8. **Cleanup.** `docker compose down` stops MongoDB. Add `-v` to also wipe the Mongo volume.

## Indexer architecture

The backend follows the MoonLabs evm-indexer layout: three processes that share nothing but MongoDB, so each can be restarted, scaled or replayed on its own.

| Process | Command | Reads | Writes |
|---------|---------|-------|--------|
| index | `evm-indexer index` | chain logs of `FoglineDuels` | raw events in `sys_events` |
| process | `evm-indexer process` | `sys_events`, in block order | entities `ent_<chainId>_Duel`, `ent_<chainId>_Player` |
| resolve | `tsx src/worker.ts` | sealed duels from the Duel entities | `resolve_jobs` (attempts, backoff, tx), `battles` (battle logs), `resolveDuel` transactions |

RPC throttling:

- index and process use evm-indexer's RPC pool: a retry ladder of 100 ms, 500 ms and 2.5 s; a rate gap that starts at 100 ms on the first HTTP 429, doubles on each further one and halves after 20 successes; a log range and block batch that shrink and grow with the RPC's answers; and failover across every URL in `RPC_URL`.
- The resolver uses the same rules for its own calls: a viem transport with the same retry ladder and rate gap, falling back across the URLs in order.

Replay: the event handlers are pure and the Player points are applied once per duel, so the entities can be rebuilt from `sys_events` at any time:

```bash
yarn workspace @fogline/indexer set-revision --chain 11155111   # rebuild entities from the stored events
yarn workspace @fogline/indexer reset --chain 11155111          # drop everything and re-index from START_BLOCK
```

The resolver keeps its state in `resolve_jobs` and `battles`, outside the entities, so a replay never loses a resolve attempt or a battle log.

## Testing

```bash
yarn test     # all workspaces
yarn build    # type-checks engine and indexer, compiles contracts, runs next build
```

| Workspace | Runner | Covers |
|-----------|--------|--------|
| `packages/contracts` | Hardhat (mocha) on the FHEVM mock | duel lifecycle, encrypted placement, sealing, `resolveDuel` proof flow, timeouts, cancel, points |
| `packages/engine` | vitest | PRNG, placement encoding, map generation, canonical JSON, simulation |
| `apps/indexer` | vitest | event-to-entity mapping, points, resolver logic, resolve retry scheduling, RPC throttling and retry |
| `apps/web` | vitest | placement helpers, replay, verification, API serialization, filters, error mapping |

Status: the unit and contract tests above pass. A full duel in local mock mode (`yarn dev:local`) has been played end to end in the browser, from create to verified replay. The contract is deployed and verified on Sepolia; a full duel there has not been played end to end yet.

## Deployment (Sepolia + VPS)

Live on Sepolia: FoglineDuels [`0x664a686BE770213e833217285309d49B26F31183`](https://sepolia.etherscan.io/address/0x664a686BE770213e833217285309d49B26F31183) (deploy block 12302223), app at https://fogline.moon-labs.io.

Three steps, each described in [docker/vps/README.md](docker/vps/README.md):

1. Deploy `FoglineDuels` to Sepolia with a resolver address (`yarn deploy:sepolia` in `packages/contracts`) and fund the resolver with Sepolia ETH.
2. Build and push the two images with `yarn docker:update`: `fogline-web` (Next.js standalone, the contract address baked in from `apps/web/.env.release`) and `fogline-indexer` (one image for `index`, `process` and `resolve`), both to `loesil/docker_server`.
3. On the VPS, start `docker/vps/docker-compose.yml`: MongoDB, the three backend processes and the web app at https://fogline.moon-labs.io, behind the shared Traefik and updated by the shared Watchtower.

## Trust model and known limitations

- The resolver is trusted to award points, but every result is publicly verifiable: the cleartext inputs and replay hash are onchain and the engine is open. The contract only checks that the outcome is 1, 2 or 3; it does not re-simulate the battle.
- There is no dispute system. If the resolver is stuck, the owner can replace the resolver address.
- The indexer backfills from the chain using a persisted block cursor, so it can be restarted, and the entities can be rebuilt from the stored events with `set-revision`.
- Every pass the resolver retries all sealed duels that are not resolved yet. A failed attempt is recorded in `resolve_jobs` (attempts, next attempt time, last error) with a backoff from 30 s doubling up to 10 min.
- Placements close at the deadline (`submitPlacement` reverts with `DeadlinePassed`), so after it the duel can only be settled with `claimTimeout`.
- The web app uses polling and the injected wallet connector only.

## License

The contracts package (`packages/contracts`) is licensed under BSD-3-Clause-Clear, inherited from the Zama FHEVM Hardhat template; see `packages/contracts/LICENSE`. No license has been declared for the rest of the repository.

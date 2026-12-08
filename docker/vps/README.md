### Info

Runs Fogline on Sepolia (compose project `fogline`) from the images pushed to `loesil/docker_server:fogline-*` (`yarn docker:push`), at https://fogline.moon-labs.io.

| Service | Image | What it does |
|---------|-------|--------------|
| `mongo` | `mongo:7` | data in `./data/mongo` next to this file |
| `index` | `fogline-indexer` | chain logs of `FoglineDuels` -> `sys_events` (health on 3101) |
| `process` | `fogline-indexer` | `sys_events` -> Duel / Player entities (health on 3102) |
| `resolve` | `fogline-indexer` | sealed duels -> Zama relayer public decrypt, simulate, `resolveDuel` (health on 3103) |
| `web` | `fogline-web` | Next.js app and its API routes, behind Traefik |

Traefik and Watchtower are shared with the other stacks on the VPS and are not part of this file: `web` joins the external network `proxy_traefik` with `traefik.instance=docker-manager`, and every service carries `com.centurylinklabs.watchtower.enable=true`, so the shared Watchtower pulls new images after `yarn docker:push`.

### 1. Deploy the contract to Sepolia (once, from your machine)

Needs: a deployer mnemonic with some Sepolia ETH, an Infura key, and a separate resolver wallet.

```bash
cd packages/contracts
npx hardhat vars set MNEMONIC            # deployer = account 0, pays the deployment
npx hardhat vars set INFURA_API_KEY
npx hardhat vars set ETHERSCAN_API_KEY   # optional, for verify
RESOLVER_ADDRESS=0xResolver yarn deploy:sepolia
yarn verify:sepolia 0xFoglineDuels       # optional, shows the source and author header on Etherscan
```

Note the printed `FoglineDuels` address and the deployment block (Etherscan, "Contract Creation"). Send the resolver address some Sepolia ETH: it pays the gas of every `resolveDuel`.

### 2. Build and push the images (from your machine)

```bash
cp apps/web/.env.release.example apps/web/.env.release   # set NEXT_PUBLIC_FOGLINE_ADDRESS
docker login                                             # account with access to loesil/docker_server
yarn docker:update                                       # = docker:build + docker:push, both images
```

`yarn docker:build web|indexer` and `yarn docker:push web|indexer` handle one image. The web image bakes the `NEXT_PUBLIC_*` values in: rebuild it when the contract address changes.

### 3. Start the stack (on the VPS)

- copy this folder (`docker/vps`) to the VPS; nothing else from the repo is needed
- `docker login` with an account that has access to `loesil/docker_server`
- DNS: an A record `fogline.moon-labs.io` -> the VPS
- `cp .env.sample .env` (`APP_HOST`)
- `cp env/indexer.env.sample env/indexer.env`: `FOGLINE_ADDRESS`, `START_BLOCK`, `RPC_URL`
- `cp env/resolver.env.sample env/resolver.env`: `RESOLVER_PRIVATE_KEY`
- the external network must exist (the Traefik stack usually creates it): `docker network create proxy_traefik`
- `docker compose up -d`, then `docker compose ps` until all services are healthy

### Operations

- logs: `docker compose logs -f resolve`
- status: `docker compose exec index node -e "fetch('http://127.0.0.1:3101/status').then(r=>r.text()).then(console.log)"`
- rebuild the entities from the stored events (after a handler change): `docker compose run --rm process set-revision --chain 11155111`
- a new contract: update `FOGLINE_ADDRESS` / `START_BLOCK`, rebuild and push the web image, then `docker compose run --rm index reset --chain 11155111` and `docker compose up -d`

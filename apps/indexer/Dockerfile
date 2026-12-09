# syntax=docker/dockerfile:1
# One image for the three backend processes: `index`, `process` (evm-indexer) and `resolve` (the resolver worker).
# Build context: repo root (scripts/docker-build.mjs). The command picks the process, see docker-entrypoint.sh.

############################
# 1) Builder: full install, build the evm-indexer git dependency, generate the indexer types
############################
FROM node:22-bookworm-slim AS builder
WORKDIR /app

# evm-indexer is a git dependency, yarn needs git to fetch it
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json yarn.lock ./
COPY scripts/build-evm-indexer.cjs scripts/
COPY packages/engine/package.json packages/engine/
COPY packages/contracts/package.json packages/contracts/
COPY apps/indexer/package.json apps/indexer/
COPY apps/web/package.json apps/web/
# the root postinstall builds evm-indexer's dist/ with the root TypeScript
RUN yarn install --frozen-lockfile --network-timeout 600000

COPY packages/engine packages/engine
COPY packages/contracts/exports packages/contracts/exports
COPY apps/indexer apps/indexer
RUN yarn workspace @fogline/indexer codegen

############################
# 2) Production dependencies of the indexer only. The repo is a yarn workspace, so a plain
#    `yarn install --production` would also pull in web's tree (next, react, wagmi: ~400 MB).
#    The root manifest is rewritten to list only the workspaces the indexer needs.
############################
# same libc as the runtime, so platform-specific optional packages match
FROM node:22-alpine AS deps
WORKDIR /app

RUN apk add --no-cache git

COPY package.json yarn.lock ./
COPY packages/engine/package.json packages/engine/
COPY packages/contracts/package.json packages/contracts/
COPY apps/indexer/package.json apps/indexer/
RUN node -e "const f='package.json',p=require('./'+f);p.workspaces=['packages/engine','packages/contracts','apps/indexer'];delete p.scripts;delete p.devDependencies;require('fs').writeFileSync(f,JSON.stringify(p,null,2))"   && yarn install --production --pure-lockfile --ignore-scripts --network-timeout 600000   && yarn cache clean

############################
# 3) Runtime: alpine node, no git, no build tools
############################
FROM node:22-alpine AS runtime
WORKDIR /app

RUN apk add --no-cache tini

# the pruned install: root and nested node_modules plus the workspace manifests
COPY --from=deps /app ./
# evm-indexer's dist/ was built in the builder (TypeScript is not part of the production install)
COPY --from=builder /app/node_modules/evm-indexer/dist node_modules/evm-indexer/dist
COPY packages/engine packages/engine
COPY packages/contracts/exports packages/contracts/exports
COPY apps/indexer apps/indexer
COPY --from=builder /app/apps/indexer/generated apps/indexer/generated
COPY apps/indexer/docker-entrypoint.sh /usr/local/bin/fogline-indexer
RUN sed -i 's/$//' /usr/local/bin/fogline-indexer && chmod +x /usr/local/bin/fogline-indexer

ENV NODE_ENV=production
USER node
WORKDIR /app/apps/indexer

# tini as PID 1 passes SIGTERM on, so evm-indexer and the resolver stop cleanly between events
ENTRYPOINT ["/sbin/tini", "--", "/usr/local/bin/fogline-indexer"]
CMD ["index"]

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
# 2) Runtime: production dependencies only, plus the built pieces from the builder
############################
FROM node:22-bookworm-slim AS runtime
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates tini \
  && rm -rf /var/lib/apt/lists/*

COPY package.json yarn.lock ./
COPY packages/engine/package.json packages/engine/
COPY packages/contracts/package.json packages/contracts/
COPY apps/indexer/package.json apps/indexer/
COPY apps/web/package.json apps/web/
# no lifecycle scripts: evm-indexer's dist/ comes from the builder, TypeScript is not installed here
RUN yarn install --frozen-lockfile --production --ignore-scripts --network-timeout 600000 \
  && yarn cache clean

COPY --from=builder /app/node_modules/evm-indexer/dist node_modules/evm-indexer/dist
COPY --from=builder /app/packages/engine packages/engine
COPY --from=builder /app/packages/contracts/exports packages/contracts/exports
COPY --from=builder /app/apps/indexer apps/indexer
COPY apps/indexer/docker-entrypoint.sh /usr/local/bin/fogline-indexer
RUN sed -i 's/\r$//' /usr/local/bin/fogline-indexer && chmod +x /usr/local/bin/fogline-indexer

ENV NODE_ENV=production
USER node
WORKDIR /app/apps/indexer

# tini as PID 1 passes SIGTERM on, so evm-indexer and the resolver stop cleanly between events
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/fogline-indexer"]
CMD ["index"]

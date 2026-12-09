# syntax=docker/dockerfile:1
# Fogline web app (Next.js standalone). Build context: repo root (scripts/docker-build.mjs).
# NEXT_PUBLIC_* are inlined into the client bundle at build time, so they are build args, read by
# scripts/docker-build.mjs from apps/web/.env.release. Rebuild the image when they change.

############################
# 1) Builder
############################
FROM node:22-bookworm-slim AS builder
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json yarn.lock ./
COPY scripts/build-evm-indexer.cjs scripts/
COPY packages/engine/package.json packages/engine/
COPY packages/contracts/package.json packages/contracts/
COPY apps/indexer/package.json apps/indexer/
COPY apps/web/package.json apps/web/
RUN yarn install --frozen-lockfile --network-timeout 600000

COPY packages/engine packages/engine
COPY packages/contracts/exports packages/contracts/exports
COPY apps/web apps/web

ARG NEXT_PUBLIC_FOGLINE_ADDRESS
ARG NEXT_PUBLIC_SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
ARG NEXT_PUBLIC_CHAIN=sepolia
RUN test -n "$NEXT_PUBLIC_FOGLINE_ADDRESS" \
  || { echo "ERROR: NEXT_PUBLIC_FOGLINE_ADDRESS is not set (apps/web/.env.release)" >&2; exit 1; }
ENV NEXT_PUBLIC_FOGLINE_ADDRESS=$NEXT_PUBLIC_FOGLINE_ADDRESS \
    NEXT_PUBLIC_SEPOLIA_RPC_URL=$NEXT_PUBLIC_SEPOLIA_RPC_URL \
    NEXT_PUBLIC_CHAIN=$NEXT_PUBLIC_CHAIN \
    NEXT_OUTPUT=standalone \
    NEXT_TELEMETRY_DISABLED=1

# prebuild copies the relayer SDK bundle and its WASM into public/
RUN yarn workspace @fogline/web build

############################
# 2) Runtime: the traced standalone server, static files and public/
############################
# alpine: the standalone server needs nothing from glibc, saves ~100 MB of base image
FROM node:22-alpine AS runtime
WORKDIR /app

# HOSTNAME: the standalone server binds to $HOSTNAME, which Docker sets to the container id otherwise
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000

COPY --from=builder --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=node:node /app/apps/web/public ./apps/web/public

USER node
EXPOSE 3000

ARG BUILD_COMMIT
ENV BUILD_COMMIT=${BUILD_COMMIT}

CMD ["node", "apps/web/server.js"]

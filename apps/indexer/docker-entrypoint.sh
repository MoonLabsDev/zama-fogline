#!/bin/sh
# Picks the backend process. Node is exec'd directly (no yarn in between), so SIGTERM reaches it.
#   index | process | set-revision | reset | codegen   -> evm-indexer CLI
#   resolve                                            -> resolver worker
set -e
cmd="${1:-index}"
case "$cmd" in
  index|process|set-revision|reset|codegen)
    exec node /app/node_modules/evm-indexer/dist/cli/index.js "$@"
    ;;
  resolve)
    exec node /app/node_modules/tsx/dist/cli.mjs src/worker.ts
    ;;
  *)
    echo "unknown command: $cmd (index, process, resolve, set-revision, reset)" >&2
    exit 2
    ;;
esac

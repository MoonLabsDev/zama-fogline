// evm-indexer is a git dependency. Yarn 1 does not run its `prepare` build on install, so build
// dist/ here when it is missing (the package ships its TypeScript sources).
const { existsSync } = require("node:fs");
const { join } = require("node:path");
const { spawnSync } = require("node:child_process");

const pkg = join(__dirname, "..", "node_modules", "evm-indexer");
if (!existsSync(pkg) || existsSync(join(pkg, "dist", "cli", "index.js"))) process.exit(0);
const tsc = require.resolve("typescript/bin/tsc");
console.log("building evm-indexer …");
// Its own type errors (missing @types/express in a production install) do not block the emit.
spawnSync(process.execPath, [tsc, "-p", join(pkg, "tsconfig.json")], { stdio: "ignore" });
if (!existsSync(join(pkg, "dist", "cli", "index.js"))) {
  console.error("evm-indexer build failed");
  process.exit(1);
}

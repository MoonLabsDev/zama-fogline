// yarn docker:build [web|indexer] — builds the Fogline images from the repo root.
//   web      fogline-web      apps/web/Dockerfile, NEXT_PUBLIC_* from apps/web/.env.release as build args
//   indexer  fogline-indexer  apps/indexer/Dockerfile (index, process and resolve in one image)
// Without an argument both are built. Values already set in the shell win over .env.release.
// Plain node (no shell substitution), so it runs the same under cmd.exe, PowerShell and bash.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const targets = process.argv.slice(2).length ? process.argv.slice(2) : ["web", "indexer"];

function readEnv(file) {
  const env = {};
  if (!existsSync(file)) return env;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return env;
}

function commit() {
  const r = spawnSync("git", ["-C", root, "rev-parse", "--short", "HEAD"], { encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : "";
}

const WEB_KEYS = ["NEXT_PUBLIC_FOGLINE_ADDRESS", "NEXT_PUBLIC_SEPOLIA_RPC_URL", "NEXT_PUBLIC_CHAIN"];

for (const target of targets) {
  const args = ["build", "--build-arg", `BUILD_COMMIT=${commit()}`];
  if (target === "web") {
    const envFile = resolve(root, "apps/web/.env.release");
    if (!existsSync(envFile)) {
      console.error("apps/web/.env.release is missing (copy apps/web/.env.release.example)");
      process.exit(1);
    }
    const fileEnv = readEnv(envFile);
    for (const k of WEB_KEYS) {
      const v = process.env[k] ?? fileEnv[k];
      if (v) args.push("--build-arg", `${k}=${v}`);
    }
    args.push("-f", resolve(root, "apps/web/Dockerfile"), "-t", "fogline-web", root);
  } else if (target === "indexer") {
    args.push("-f", resolve(root, "apps/indexer/Dockerfile"), "-t", "fogline-indexer", root);
  } else {
    console.error(`unknown target ${target} (web, indexer)`);
    process.exit(2);
  }
  console.log(`docker build ${target} (commit ${commit() || "unknown"})`);
  const r = spawnSync("docker", args, { stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

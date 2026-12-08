// yarn docker:push [web|indexer] — tags the local images and pushes them to loesil/docker_server:fogline-*.
// Watchtower on the VPS pulls them within its poll interval. Without an argument both are pushed.
import { spawnSync } from "node:child_process";

const REPO = "loesil/docker_server";
const targets = process.argv.slice(2).length ? process.argv.slice(2) : ["web", "indexer"];

function docker(...args) {
  const r = spawnSync("docker", args, { stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

for (const target of targets) {
  if (target !== "web" && target !== "indexer") {
    console.error(`unknown target ${target} (web, indexer)`);
    process.exit(2);
  }
  const local = `fogline-${target}`;
  const remote = `${REPO}:fogline-${target}`;
  docker("tag", local, remote);
  docker("push", remote);
}

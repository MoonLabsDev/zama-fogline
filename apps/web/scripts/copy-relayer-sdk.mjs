// Copies the relayer SDK browser bundle into public/. The UMD bundle loads its WASM and
// worker from the origin root (/tfhe_bg.wasm, /kms_lib_bg.wasm, /workerHelpers.js), so
// they are served as static files instead of being run through the bundler.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const sdkDir = path.dirname(require.resolve("@zama-fhe/relayer-sdk/package.json"));
const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
mkdirSync(publicDir, { recursive: true });

const files = [
  ["relayer-sdk-js.umd.cjs", "relayer-sdk-js.umd.js"],
  ["tfhe_bg.wasm", "tfhe_bg.wasm"],
  ["kms_lib_bg.wasm", "kms_lib_bg.wasm"],
  ["workerHelpers.js", "workerHelpers.js"],
];
for (const [from, to] of files) {
  copyFileSync(path.join(sdkDir, "bundle", from), path.join(publicDir, to));
}
console.log(`relayer SDK bundle copied to ${publicDir}`);

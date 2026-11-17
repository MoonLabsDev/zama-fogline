"use client";

import { toHex, type Hex } from "viem";
import type { FhevmInstance } from "@zama-fhe/relayer-sdk/bundle";
import { IS_LOCAL } from "./chain";

type RelayerSdk = typeof import("@zama-fhe/relayer-sdk/bundle");

/** Self-hosted UMD build of the relayer SDK (copied to public/ by scripts/copy-relayer-sdk.mjs). */
const SDK_SCRIPT = "/relayer-sdk-js.umd.js";

let sdkPromise: Promise<RelayerSdk> | null = null;
let instancePromise: Promise<FhevmInstance> | null = null;

/**
 * Loads the SDK as a plain script tag instead of bundling it: Turbopack does not finish
 * bundling `@zama-fhe/relayer-sdk/web` (multi-MB WASM plus a self-spawning worker), and the
 * UMD build fetches its WASM and worker from the origin root, where public/ serves them.
 */
function loadSdk(): Promise<RelayerSdk> {
  const w = window as unknown as { relayerSDK?: RelayerSdk };
  if (w.relayerSDK) return Promise.resolve(w.relayerSDK);
  if (!sdkPromise) {
    sdkPromise = new Promise<RelayerSdk>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SDK_SCRIPT;
      script.async = true;
      script.onload = () =>
        w.relayerSDK ? resolve(w.relayerSDK) : reject(new Error("Relayer SDK did not initialise"));
      script.onerror = () => reject(new Error(`Could not load ${SDK_SCRIPT}`));
      document.head.appendChild(script);
    });
    sdkPromise.catch(() => {
      sdkPromise = null;
    });
  }
  return sdkPromise;
}

/**
 * Lazily loads the relayer SDK in the browser, initialises its WASM and creates one cached
 * FHEVM instance for Sepolia, using the injected wallet as the network provider.
 */
export function getFhe(): Promise<FhevmInstance> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("FHE encryption is only available in the browser"));
  }
  if (!instancePromise) {
    instancePromise = (async () => {
      const ethereum = (window as unknown as { ethereum?: unknown }).ethereum;
      if (!ethereum) throw new Error("No injected wallet found (window.ethereum)");
      const sdk = await loadSdk();
      await sdk.initSDK();
      return sdk.createInstance({
        ...sdk.SepoliaConfig,
        network: ethereum as Parameters<RelayerSdk["createInstance"]>[0]["network"],
      });
    })();
    // A failed init (e.g. relayer unreachable) must not poison later attempts.
    instancePromise.catch(() => {
      instancePromise = null;
    });
  }
  return instancePromise;
}

function asHex(v: Uint8Array | string): Hex {
  return typeof v === "string" ? (v.startsWith("0x") ? (v as Hex) : (`0x${v}` as Hex)) : toHex(v);
}

/** Encrypts a uint32 placement for `contract`, bound to `user`, returning handle and proof. */
export async function encryptPlacement(
  contract: `0x${string}`,
  user: `0x${string}`,
  value: number,
): Promise<{ handle: Hex; proof: Hex }> {
  if (IS_LOCAL) return encryptWithLocalMock(contract, user, value);
  const instance = await getFhe();
  const { handles, inputProof } = await instance
    .createEncryptedInput(contract, user)
    .add32(value)
    .encrypt();
  return { handle: asHex(handles[0]), proof: asHex(inputProof) };
}

/** Local mock mode: the dev API route encrypts through the Hardhat node's FHEVM mock. */
async function encryptWithLocalMock(
  contract: `0x${string}`,
  user: `0x${string}`,
  value: number,
): Promise<{ handle: Hex; proof: Hex }> {
  const res = await fetch("/api/dev/encrypt", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ contract, user, value }),
  });
  const body = (await res.json().catch(() => ({}))) as { handle?: Hex; proof?: Hex; error?: string };
  if (!res.ok || !body.handle || !body.proof) {
    throw new Error(`Local mock encryption failed: ${body.error ?? res.statusText}`);
  }
  return { handle: body.handle, proof: body.proof };
}

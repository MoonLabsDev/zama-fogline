import { createInstance, SepoliaConfig } from "@zama-fhe/relayer-sdk/node";
import type { Decrypted, Hex } from "./resolver";

/** Public decryption through the Zama relayer. Handles are passed in order and never reordered. */
export async function createDecryptor(rpcUrl: string): Promise<(handles: Hex[]) => Promise<Decrypted>> {
  const instance = await createInstance({ ...SepoliaConfig, network: rpcUrl });
  return async (handles) => {
    const res = await instance.publicDecrypt(handles);
    const clearValues: Record<string, bigint> = {};
    for (const [k, v] of Object.entries(res.clearValues)) clearValues[k] = BigInt(v as bigint | boolean | string);
    return { clearValues, decryptionProof: res.decryptionProof as Hex };
  };
}

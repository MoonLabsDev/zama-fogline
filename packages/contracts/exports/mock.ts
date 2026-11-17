import { contracts, MockFhevmInstance } from "@fhevm/mock-utils";
import { JsonRpcProvider } from "ethers";

/**
 * FHEVM mock helpers for local development against `yarn chain` (Hardhat node with the FHEVM
 * mock). The node answers the relayer RPC methods itself, so no Zama relayer is involved and
 * the "ciphertexts" are not confidential. Never use this against a real network.
 *
 * Server-side only (Node): imports ethers and the relayer SDK's node build.
 */

interface RelayerMetadata {
  chainId: number;
  gatewayChainId: number;
  ACLAddress: `0x${string}`;
  KMSVerifierAddress: `0x${string}`;
  InputVerifierAddress: `0x${string}`;
}

const instances = new Map<string, Promise<MockFhevmInstance>>();

/** One cached mock instance per RPC URL. A failed creation is not cached. */
export function getMockFhevm(rpcUrl: string): Promise<MockFhevmInstance> {
  let p = instances.get(rpcUrl);
  if (!p) {
    p = createMockFhevm(rpcUrl);
    instances.set(rpcUrl, p);
    p.catch(() => instances.delete(rpcUrl));
  }
  return p;
}

async function createMockFhevm(rpcUrl: string): Promise<MockFhevmInstance> {
  const provider = new JsonRpcProvider(rpcUrl, undefined, { staticNetwork: true });
  let meta: RelayerMetadata;
  try {
    meta = (await provider.send("fhevm_relayer_metadata", [])) as RelayerMetadata;
  } catch (e) {
    throw new Error(
      `No FHEVM mock node at ${rpcUrl} (start it with \`yarn dev:local\`): ${(e as Error).message}`,
    );
  }
  // The gateway addresses live in the EIP-712 domains of the verifier contracts.
  const kms = await contracts.KMSVerifier.create(provider, meta.KMSVerifierAddress);
  const input = await contracts.InputVerifier.create(provider, meta.InputVerifierAddress);
  return MockFhevmInstance.create(
    provider,
    provider,
    {
      aclContractAddress: meta.ACLAddress,
      chainId: meta.chainId,
      gatewayChainId: meta.gatewayChainId,
      inputVerifierContractAddress: meta.InputVerifierAddress,
      kmsContractAddress: meta.KMSVerifierAddress,
      verifyingContractAddressDecryption: kms.gatewayDecryptionAddress,
      verifyingContractAddressInputVerification: input.gatewayInputVerificationAddress,
    },
    {
      inputVerifierProperties: input.inputVerifierProperties,
      kmsVerifierProperties: kms.kmsVerifierProperties,
    },
  );
}

const toHex = (v: Uint8Array | string): `0x${string}` =>
  typeof v === "string"
    ? ((v.startsWith("0x") ? v : `0x${v}`) as `0x${string}`)
    : (`0x${Buffer.from(v).toString("hex")}` as `0x${string}`);

/** Mock-encrypts a uint32 for `contract`, bound to `user`, like the relayer SDK would. */
export async function mockEncryptUint32(
  rpcUrl: string,
  contract: `0x${string}`,
  user: `0x${string}`,
  value: number,
): Promise<{ handle: `0x${string}`; proof: `0x${string}` }> {
  const fhevm = await getMockFhevm(rpcUrl);
  const { handles, inputProof } = await fhevm.createEncryptedInput(contract, user).add32(value).encrypt();
  return { handle: toHex(handles[0]), proof: toHex(inputProof) };
}

/** Mock public decryption, same result shape as the relayer SDK's `publicDecrypt`. */
export async function mockPublicDecrypt(
  rpcUrl: string,
  handles: `0x${string}`[],
): Promise<{ clearValues: Record<string, bigint>; decryptionProof: `0x${string}` }> {
  const fhevm = await getMockFhevm(rpcUrl);
  const res = await fhevm.publicDecrypt(handles);
  const clearValues: Record<string, bigint> = {};
  for (const [k, v] of Object.entries(res.clearValues)) clearValues[k] = BigInt(v as bigint | boolean | string);
  return { clearValues, decryptionProof: toHex(res.decryptionProof as string) };
}

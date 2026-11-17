import { createConfig, createConnector, http } from "wagmi";
import { injected, mock } from "wagmi/connectors";
import { appChain, IS_LOCAL, LOCAL_RPC_URL } from "./chain";

/** Hardhat test accounts 1 and 2. Their keys are public; the local node signs for them. */
export const DEV_PLAYERS = [
  { id: "dev-a", name: "Player A", address: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8" },
  { id: "dev-b", name: "Player B", address: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC" },
] as const;

/** wagmi's mock connector, renamed so two of them can coexist. */
function devAccount(p: (typeof DEV_PLAYERS)[number]) {
  const base = mock({ accounts: [p.address], features: { reconnect: true } });
  return createConnector((config) => ({ ...base(config), id: p.id, name: p.name }));
}

export const wagmiConfig = createConfig({
  chains: [appChain],
  connectors: IS_LOCAL ? DEV_PLAYERS.map(devAccount) : [injected()],
  transports: {
    [appChain.id]: http(IS_LOCAL ? LOCAL_RPC_URL : process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL),
  },
  ssr: true,
});

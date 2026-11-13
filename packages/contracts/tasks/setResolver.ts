import { task } from "hardhat/config";

// Usage: npx hardhat --network sepolia fogline:set-resolver --address 0x...
// Must be sent by the contract owner (the deployer, account 0 of MNEMONIC).
task("fogline:set-resolver", "Sets the resolver address on the deployed FoglineDuels contract")
  .addParam("address", "New resolver address")
  .addOptionalParam("contract", "FoglineDuels address (defaults to the hardhat-deploy deployment)")
  .setAction(async (args: { address: string; contract?: string }, hre) => {
    const resolver = hre.ethers.getAddress(args.address);
    const contractAddress = args.contract
      ? hre.ethers.getAddress(args.contract)
      : (await hre.deployments.get("FoglineDuels")).address;
    const duels = await hre.ethers.getContractAt("FoglineDuels", contractAddress);

    const current = await duels.resolver();
    if (current === resolver) {
      console.log(`Resolver of ${contractAddress} is already ${resolver}`);
      return;
    }
    const tx = await duels.setResolver(resolver);
    await tx.wait();
    console.log(`Resolver of ${contractAddress} changed from ${current} to ${resolver} (tx ${tx.hash})`);
  });

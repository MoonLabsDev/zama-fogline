import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy, execute, read } = hre.deployments;

  const deployed = await deploy("FoglineDuels", {
    from: deployer,
    log: true,
  });

  console.log(`FoglineDuels contract: `, deployed.address);

  // Normalise (accepts lowercase); throws on a mistyped mixed-case checksum.
  const resolverAddress = process.env.RESOLVER_ADDRESS
    ? hre.ethers.getAddress(process.env.RESOLVER_ADDRESS)
    : undefined;
  if (resolverAddress) {
    const current = (await read("FoglineDuels", "resolver")) as string;
    if (current !== resolverAddress) {
      await execute("FoglineDuels", { from: deployer, log: true }, "setResolver", resolverAddress);
    }
    console.log(`FoglineDuels resolver: `, resolverAddress);
  }
};
export default func;
func.id = "deploy_foglineDuels"; // id required to prevent reexecution
func.tags = ["FoglineDuels"];

import { ethers, network } from "hardhat";
import { TESTNETS } from "../src/chains";

/**
 * Testnet deployment of the (ownerless) CollectionFactory.
 *
 * SAFETY GUARDS — this script refuses to run unless ALL hold:
 *  1. The selected network is baseSepolia (84532) or avalancheFuji (43113).
 *     Mainnet is not configured anywhere in this repo.
 *  2. CONFIRM_TESTNET_DEPLOY=YES is set explicitly.
 *  3. TESTNET_DEPLOYER_PRIVATE_KEY is provided via the environment
 *     (a throwaway testnet-only key; never a production key).
 *
 * Note the deployer gains no privileges: the factory has no owner, and
 * each artist later deploys their own collection from their own wallet.
 * This script intentionally does NOT create any artist collection.
 *
 * Example (Base Sepolia):
 *   CONFIRM_TESTNET_DEPLOY=YES TESTNET_DEPLOYER_PRIVATE_KEY=0x... \
 *     npm run deploy:base-sepolia
 */
async function main() {
  const allowed = Object.values(TESTNETS).map((c) => c.key);
  if (!allowed.includes(network.name as (typeof allowed)[number])) {
    throw new Error(
      `Refusing: network "${network.name}" is not an allowed testnet (${allowed.join(", ")}).`
    );
  }
  if (process.env.CONFIRM_TESTNET_DEPLOY !== "YES") {
    throw new Error("Refusing: set CONFIRM_TESTNET_DEPLOY=YES to deploy to a testnet.");
  }
  if (!process.env.TESTNET_DEPLOYER_PRIVATE_KEY) {
    throw new Error("Refusing: TESTNET_DEPLOYER_PRIVATE_KEY is not set.");
  }

  const adapter = TESTNETS[network.name as keyof typeof TESTNETS];
  const { chainId } = await ethers.provider.getNetwork();
  if (Number(chainId) !== adapter.chainId) {
    throw new Error(
      `Refusing: RPC reports chainId ${chainId}, expected ${adapter.chainId} for ${adapter.name}.`
    );
  }

  const [deployer] = await ethers.getSigners();
  console.log(`Deploying CollectionFactory to ${adapter.name} (${adapter.chainId})`);
  console.log("Deployer (gains no privileges):", deployer.address);

  const Factory = await ethers.getContractFactory("CollectionFactory");
  const factory = await Factory.deploy();
  await factory.waitForDeployment();

  const address = await factory.getAddress();
  console.log("CollectionFactory:", address);
  console.log("Explorer:", `${adapter.explorerUrl}/address/${address}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

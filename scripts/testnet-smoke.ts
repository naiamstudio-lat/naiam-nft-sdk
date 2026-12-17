import { ethers, network } from "hardhat";
import { createHash } from "crypto";

/**
 * Testnet smoke test against an already-deployed CollectionFactory:
 * creates a throwaway test collection (700 bps, 6:1), mints one test
 * artwork, and verifies royaltyInfo points at the splitter with the
 * exact 7% amount. Testnets only; refuses any other network.
 *
 * Usage:
 *   FACTORY_ADDRESS=0x... CONFIRM_TESTNET_DEPLOY=YES \
 *     npx hardhat run scripts/testnet-smoke.ts --network avalancheFuji
 */
async function main() {
  if (!["baseSepolia", "avalancheFuji"].includes(network.name)) {
    throw new Error(`Refusing: ${network.name} is not an allowed testnet.`);
  }
  if (process.env.CONFIRM_TESTNET_DEPLOY !== "YES") {
    throw new Error("Refusing: set CONFIRM_TESTNET_DEPLOY=YES.");
  }
  const factoryAddress = process.env.FACTORY_ADDRESS;
  if (!factoryAddress) throw new Error("Refusing: FACTORY_ADDRESS is not set.");

  const [artist] = await ethers.getSigners();
  const factory = await ethers.getContractAt("CollectionFactory", factoryAddress);

  // Throwaway platform recipient for this test collection only (the
  // splitter requires artist != platform); production collections choose
  // the real platform wallet. No sale is made against this collection.
  const testPlatform = "0x000000000000000000000000000000000000dEaD";
  const createTx = await factory.deployCollection(
    "Vanguardiart Testnet Smoke",
    "VTEST",
    testPlatform,
    6,
    1,
    700,
    "https://nft.vanguardiart.com/"
  );
  const createReceipt = await createTx.wait();
  let collectionAddress = "";
  let splitterAddress = "";
  for (const log of createReceipt!.logs) {
    try {
      const parsed = factory.interface.parseLog(log);
      if (parsed?.name === "CollectionCreated") {
        collectionAddress = parsed.args.collection;
        splitterAddress = parsed.args.splitter;
      }
    } catch {}
  }
  if (!collectionAddress) throw new Error("CollectionCreated event not found.");
  console.log("createCollection tx:", createTx.hash);
  console.log("ArtistCollection:", collectionAddress);
  console.log("RoyaltySplitter:", splitterAddress);

  const collection = await ethers.getContractAt("ArtistCollection", collectionAddress);
  const artworkHash = "0x" + createHash("sha256").update("vanguardiart-testnet-smoke-artwork").digest("hex");
  const legalHash = "0x" + createHash("sha256").update("vanguardiart-testnet-smoke-terms-v1").digest("hex");
  const metadata = Buffer.from(
    JSON.stringify({ name: "Vanguardiart testnet smoke artwork", description: "Throwaway test token. No value." })
  ).toString("base64");
  const mintTx = await collection.mint(
    artist.address,
    `data:application/json;base64,${metadata}`,
    artworkHash,
    legalHash,
    "v1.0-test",
    1 // DigitalLicense
  );
  await mintTx.wait();
  console.log("mint tx:", mintTx.hash);
  console.log("ownerOf(1):", await collection.ownerOf(1));

  const salePrice = ethers.parseEther("1");
  const [receiver, amount] = await collection.royaltyInfo(1, salePrice);
  console.log("royaltyInfo(1, 1 native):", receiver, amount.toString());
  if (receiver.toLowerCase() !== splitterAddress.toLowerCase()) {
    throw new Error("royalty receiver is not the splitter");
  }
  if (amount !== (salePrice * 700n) / 10000n) {
    throw new Error(`royalty amount ${amount} != 7% of sale price`);
  }
  const splitter = await ethers.getContractAt("RoyaltySplitter", splitterAddress);
  console.log("splitter weights:", (await splitter.artistWeight()).toString(), (await splitter.platformWeight()).toString());
  console.log("SMOKE OK");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

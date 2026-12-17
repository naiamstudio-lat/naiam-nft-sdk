import { ethers } from "hardhat";
import { RECOMMENDED_ROYALTY } from "../src/chains";

/**
 * Local simulation only (in-process Hardhat network, no real chain).
 * Deploys the factory, creates a demo artist collection with the
 * RECOMMENDED royalty parameters (6% artist + 1% platform), mints one
 * artwork, and prints the resulting royalty routing.
 *
 * Run: npm run deploy:local
 */
async function main() {
  const [platform, artist] = await ethers.getSigners();

  const Factory = await ethers.getContractFactory("CollectionFactory");
  const factory = await Factory.deploy();
  await factory.waitForDeployment();
  console.log("CollectionFactory (local):", await factory.getAddress());

  const tx = await factory
    .connect(artist)
    .deployCollection(
      "Demo Room",
      "DEMO",
      platform.address,
      RECOMMENDED_ROYALTY.artistWeight,
      RECOMMENDED_ROYALTY.platformWeight,
      RECOMMENDED_ROYALTY.royaltyBps,
      "ipfs://demo-contract-metadata"
    );
  const receipt = await tx.wait();
  const event = receipt?.logs
    .map((log) => {
      try {
        return factory.interface.parseLog(log);
      } catch {
        return null;
      }
    })
    .find((parsed) => parsed?.name === "CollectionCreated");
  if (!event) throw new Error("CollectionCreated event not found");

  const collectionAddress = event.args.collection as string;
  const splitterAddress = event.args.splitter as string;
  console.log("ArtistCollection (local):", collectionAddress);
  console.log("RoyaltySplitter  (local):", splitterAddress);
  console.log("Artist (only minter):    ", artist.address);
  console.log("Platform payee:          ", platform.address);

  const collection = await ethers.getContractAt("ArtistCollection", collectionAddress);
  const artworkHash = ethers.sha256(ethers.toUtf8Bytes("demo artwork master file"));
  const legalHash = ethers.sha256(ethers.toUtf8Bytes("demo legal terms v1.0"));
  await collection
    .connect(artist)
    .mint(artist.address, "ipfs://demo-token-1", artworkHash, legalHash, "v1.0", 1);

  const [receiver, amount] = await collection.royaltyInfo(1, ethers.parseEther("10"));
  console.log(
    `royaltyInfo(token 1, 10 ETH sale) -> ${ethers.formatEther(amount)} ETH to splitter ${receiver}`
  );
  console.log("Local simulation OK. Nothing was deployed to a real network.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

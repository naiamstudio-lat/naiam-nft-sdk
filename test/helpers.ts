import { ethers } from "hardhat";
import { RECOMMENDED_ROYALTY } from "../src/chains";

export const ARTWORK_HASH = ethers.sha256(ethers.toUtf8Bytes("artwork master file v1"));
export const LEGAL_HASH = ethers.sha256(ethers.toUtf8Bytes("legal terms document v1.0"));
export const ZERO_HASH = ethers.ZeroHash;

/** Deploy factory (by `factoryDeployer`) + a collection created by `artist`. */
export async function deployViaFactory() {
  const [factoryDeployer, artist, platform, collector, stranger] =
    await ethers.getSigners();

  const Factory = await ethers.getContractFactory("CollectionFactory");
  const factory = await Factory.connect(factoryDeployer).deploy();
  await factory.waitForDeployment();

  const tx = await factory
    .connect(artist)
    .deployCollection(
      "El despertar Ikira (test)",
      "IKIRA",
      platform.address,
      RECOMMENDED_ROYALTY.artistWeight,
      RECOMMENDED_ROYALTY.platformWeight,
      RECOMMENDED_ROYALTY.royaltyBps,
      "ipfs://contract-metadata"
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

  const collection = await ethers.getContractAt(
    "ArtistCollection",
    event.args.collection as string
  );
  const splitter = await ethers.getContractAt(
    "RoyaltySplitter",
    event.args.splitter as string
  );

  return { factory, collection, splitter, factoryDeployer, artist, platform, collector, stranger };
}

export async function mintOne(
  collection: Awaited<ReturnType<typeof deployViaFactory>>["collection"],
  artist: Awaited<ReturnType<typeof deployViaFactory>>["artist"],
  to: string,
  model: 0 | 1 = 1
) {
  return collection
    .connect(artist)
    .mint(to, "ipfs://token-1", ARTWORK_HASH, LEGAL_HASH, "v1.0", model);
}

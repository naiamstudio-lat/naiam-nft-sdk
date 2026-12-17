import { expect } from "chai";
import { ethers } from "hardhat";
import {
  RECOMMENDED_ROYALTY,
  SEAPORT_1_6_ADDRESS,
  TESTNETS,
} from "../src/chains";
import { ARTWORK_HASH, LEGAL_HASH, deployViaFactory } from "./helpers";

describe("CollectionFactory", function () {
  it("makes the caller the artist and only minter of their collection", async function () {
    const { collection, splitter, artist, platform } = await deployViaFactory();
    expect(await collection.artist()).to.equal(artist.address);
    expect(await splitter.artist()).to.equal(artist.address);
    expect(await splitter.platform()).to.equal(platform.address);
    expect(await splitter.artistWeight()).to.equal(6n);
    expect(await splitter.platformWeight()).to.equal(1n);
    expect(await collection.royaltySplitter()).to.equal(
      await splitter.getAddress()
    );
  });

  it("gives the factory deployer zero privileges over artist collections", async function () {
    const { collection, splitter, factoryDeployer, artist, collector } =
      await deployViaFactory();
    // Cannot mint.
    await expect(
      collection
        .connect(factoryDeployer)
        .mint(factoryDeployer.address, "ipfs://x", ARTWORK_HASH, LEGAL_HASH, "v1.0", 1)
    ).to.be.revertedWithCustomError(collection, "OnlyArtist");
    // Cannot take royalties.
    await collector.sendTransaction({
      to: await splitter.getAddress(),
      value: ethers.parseEther("7"),
    });
    await expect(
      splitter.releaseNative(factoryDeployer.address)
    ).to.be.revertedWithCustomError(splitter, "NotAPayee");
    expect(artist.address).to.not.equal(factoryDeployer.address);
  });

  it("keeps an append-only registry of collections", async function () {
    const { factory, collection, artist, stranger, platform } =
      await deployViaFactory();
    expect(await factory.totalCollections()).to.equal(1n);
    expect(await factory.collectionsOf(artist.address)).to.deep.equal([
      await collection.getAddress(),
    ]);
    expect(await factory.collectionAt(0)).to.equal(await collection.getAddress());

    // A second artist creates their own collection independently.
    await factory
      .connect(stranger)
      .deployCollection("Other Room", "OTHER", platform.address, 6, 1, 700, "");
    expect(await factory.totalCollections()).to.equal(2n);
    expect((await factory.collectionsOf(stranger.address)).length).to.equal(1);
    expect((await factory.collectionsOf(artist.address)).length).to.equal(1);
  });

  it("propagates parameter validation (royalty cap, zero platform)", async function () {
    const { factory, artist, platform } = await deployViaFactory();
    const Collection = await ethers.getContractFactory("ArtistCollection");
    await expect(
      factory.connect(artist).deployCollection("X", "X", platform.address, 6, 1, 5000, "")
    ).to.be.revertedWithCustomError(Collection, "RoyaltyTooHigh");
    await expect(
      factory
        .connect(artist)
        .deployCollection("X", "X", ethers.ZeroAddress, 6, 1, 700, "")
    ).to.be.reverted;
  });

  it("lets an artist choose different parameters (nothing is forced)", async function () {
    const { factory, stranger, platform } = await deployViaFactory();
    // e.g. 10% royalty, split 9:1, or even 0% platform weight.
    const tx = await factory
      .connect(stranger)
      .deployCollection("Custom", "CUST", platform.address, 9, 1, 1000, "");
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
    const collection = await ethers.getContractAt(
      "ArtistCollection",
      event!.args.collection as string
    );
    expect(await collection.royaltyBps()).to.equal(1000n);
    expect(await collection.artist()).to.equal(stranger.address);
  });
});

describe("Chain adapters & recommended parameters", function () {
  it("pins Base Sepolia (84532) and Avalanche Fuji (43113)", function () {
    expect(TESTNETS.baseSepolia.chainId).to.equal(84532);
    expect(TESTNETS.baseSepolia.rpcUrl).to.equal("https://sepolia.base.org");
    expect(TESTNETS.baseSepolia.explorerUrl).to.equal(
      "https://sepolia.basescan.org"
    );
    expect(TESTNETS.avalancheFuji.chainId).to.equal(43113);
    expect(TESTNETS.avalancheFuji.rpcUrl).to.equal(
      "https://api.avax-test.network/ext/bc/C/rpc"
    );
    expect(TESTNETS.avalancheFuji.explorerUrl).to.equal(
      "https://explorer-test.avax.network/c-chain"
    );
  });

  it("uses the canonical Seaport 1.6 address on both testnets", function () {
    expect(SEAPORT_1_6_ADDRESS).to.equal(
      "0x0000000000000068F116a894984e2DB1123eB395"
    );
    expect(TESTNETS.baseSepolia.marketplace.seaport16).to.equal(SEAPORT_1_6_ADDRESS);
    expect(TESTNETS.avalancheFuji.marketplace.seaport16).to.equal(SEAPORT_1_6_ADDRESS);
  });

  it("marks Reservoir Fuji as an unverified placeholder (null)", function () {
    expect(TESTNETS.baseSepolia.marketplace.reservoirApiBaseUrl).to.equal(
      "https://api-base-sepolia.reservoir.tools"
    );
    // Not listed in Reservoir's supported-chains docs: placeholder, not invented.
    expect(TESTNETS.avalancheFuji.marketplace.reservoirApiBaseUrl).to.equal(null);
  });

  it("uses the confirmed 6% + 1% Vanguardiart royalty", function () {
    expect(RECOMMENDED_ROYALTY.status).to.equal("confirmed");
    expect(RECOMMENDED_ROYALTY.royaltyBps).to.equal(700);
    expect(RECOMMENDED_ROYALTY.artistWeight).to.equal(6);
    expect(RECOMMENDED_ROYALTY.platformWeight).to.equal(1);
  });
});

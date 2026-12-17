import { expect } from "chai";
import { ethers } from "hardhat";
import { ARTWORK_HASH, LEGAL_HASH, ZERO_HASH, deployViaFactory, mintOne } from "./helpers";

describe("ArtistCollection", function () {
  it("lets the artist mint into their own collection", async function () {
    const { collection, artist } = await deployViaFactory();
    await expect(mintOne(collection, artist, artist.address))
      .to.emit(collection, "ArtworkMinted")
      .withArgs(1n, artist.address, ARTWORK_HASH, LEGAL_HASH, "v1.0", 1n);
    expect(await collection.ownerOf(1)).to.equal(artist.address);
    expect(await collection.totalMinted()).to.equal(1n);
    expect(await collection.balanceOf(artist.address)).to.equal(1n);
  });

  it("assigns sequential token ids starting at 1", async function () {
    const { collection, artist, collector } = await deployViaFactory();
    await mintOne(collection, artist, artist.address);
    await mintOne(collection, artist, collector.address);
    expect(await collection.ownerOf(2)).to.equal(collector.address);
    expect(await collection.totalMinted()).to.equal(2n);
  });

  it("rejects minting by anyone who is not the artist", async function () {
    const { collection, artist, platform, factoryDeployer, stranger } =
      await deployViaFactory();
    for (const caller of [platform, factoryDeployer, stranger]) {
      await expect(
        collection
          .connect(caller)
          .mint(caller.address, "ipfs://x", ARTWORK_HASH, LEGAL_HASH, "v1.0", 1)
      )
        .to.be.revertedWithCustomError(collection, "OnlyArtist")
        .withArgs(caller.address);
    }
    expect(await collection.totalMinted()).to.equal(0n);
    expect(artist.address).to.not.equal(platform.address);
  });

  it("stores the verifiable artwork record (hashes, legal version, model)", async function () {
    const { collection, artist } = await deployViaFactory();
    await mintOne(collection, artist, artist.address, 0); // PhysicalCertificate
    const record = await collection.artworkRecord(1);
    expect(record.artworkHash).to.equal(ARTWORK_HASH);
    expect(record.legalTermsHash).to.equal(LEGAL_HASH);
    expect(record.legalVersion).to.equal("v1.0");
    expect(record.model).to.equal(0n);
    expect(record.mintedAt).to.be.greaterThan(0n);
    expect(await collection.tokenURI(1)).to.equal("ipfs://token-1");
    expect(await collection.contractURI()).to.equal("ipfs://contract-metadata");
  });

  it("rejects mints with missing hash / URI / legal version / recipient", async function () {
    const { collection, artist } = await deployViaFactory();
    const c = collection.connect(artist);
    await expect(
      c.mint(artist.address, "ipfs://x", ZERO_HASH, LEGAL_HASH, "v1.0", 1)
    ).to.be.revertedWithCustomError(collection, "EmptyArtworkHash");
    await expect(
      c.mint(artist.address, "ipfs://x", ARTWORK_HASH, ZERO_HASH, "v1.0", 1)
    ).to.be.revertedWithCustomError(collection, "EmptyLegalTermsHash");
    await expect(
      c.mint(artist.address, "", ARTWORK_HASH, LEGAL_HASH, "v1.0", 1)
    ).to.be.revertedWithCustomError(collection, "EmptyTokenURI");
    await expect(
      c.mint(artist.address, "ipfs://x", ARTWORK_HASH, LEGAL_HASH, "", 1)
    ).to.be.revertedWithCustomError(collection, "EmptyLegalVersion");
    await expect(
      c.mint(ethers.ZeroAddress, "ipfs://x", ARTWORK_HASH, LEGAL_HASH, "v1.0", 1)
    ).to.be.revertedWithCustomError(collection, "ZeroAddress");
  });

  it("reverts artworkRecord/tokenURI for nonexistent tokens", async function () {
    const { collection } = await deployViaFactory();
    await expect(collection.artworkRecord(99)).to.be.reverted;
    await expect(collection.tokenURI(99)).to.be.reverted;
  });

  it("reports ERC-2981 royaltyInfo: 7% of sale price to the splitter", async function () {
    const { collection, artist, splitter } = await deployViaFactory();
    await mintOne(collection, artist, artist.address);
    const [receiver, amount] = await collection.royaltyInfo(
      1,
      ethers.parseEther("10")
    );
    expect(receiver).to.equal(await splitter.getAddress());
    expect(amount).to.equal(ethers.parseEther("0.7"));
    // Rounding: floor division, e.g. 999 wei * 700 / 10000 = 69 wei.
    const [, small] = await collection.royaltyInfo(1, 999n);
    expect(small).to.equal(69n);
    const [, zero] = await collection.royaltyInfo(1, 0n);
    expect(zero).to.equal(0n);
  });

  it("supports ERC-721, ERC-2981 and ERC-165 interfaces", async function () {
    const { collection } = await deployViaFactory();
    expect(await collection.supportsInterface("0x80ac58cd")).to.equal(true); // ERC-721
    expect(await collection.supportsInterface("0x2a55205a")).to.equal(true); // ERC-2981
    expect(await collection.supportsInterface("0x01ffc9a7")).to.equal(true); // ERC-165
    expect(await collection.supportsInterface("0xffffffff")).to.equal(false);
  });

  it("allows owner transfer and approved-operator transfer", async function () {
    const { collection, artist, collector, stranger } = await deployViaFactory();
    await mintOne(collection, artist, artist.address);
    await collection
      .connect(artist)
      .transferFrom(artist.address, collector.address, 1);
    expect(await collection.ownerOf(1)).to.equal(collector.address);

    await collection.connect(collector).approve(stranger.address, 1);
    await collection
      .connect(stranger)
      .transferFrom(collector.address, artist.address, 1);
    expect(await collection.ownerOf(1)).to.equal(artist.address);
  });

  it("rejects transfers by non-owners without approval", async function () {
    const { collection, artist, platform, stranger } = await deployViaFactory();
    await mintOne(collection, artist, artist.address);
    // Not even the platform can move the artist's token.
    await expect(
      collection
        .connect(platform)
        .transferFrom(artist.address, platform.address, 1)
    ).to.be.reverted;
    await expect(
      collection.connect(stranger).transferFrom(artist.address, stranger.address, 1)
    ).to.be.reverted;
    expect(await collection.ownerOf(1)).to.equal(artist.address);
  });

  it("keeps artist/splitter/royalty immutable across mints and transfers", async function () {
    const { collection, artist, collector, splitter } = await deployViaFactory();
    const before = {
      artist: await collection.artist(),
      splitter: await collection.royaltySplitter(),
      bps: await collection.royaltyBps(),
    };
    expect(before.artist).to.equal(artist.address);
    expect(before.splitter).to.equal(await splitter.getAddress());
    expect(before.bps).to.equal(700n);

    await mintOne(collection, artist, artist.address);
    await collection
      .connect(artist)
      .transferFrom(artist.address, collector.address, 1);

    expect(await collection.artist()).to.equal(before.artist);
    expect(await collection.royaltySplitter()).to.equal(before.splitter);
    expect(await collection.royaltyBps()).to.equal(before.bps);
    const [receiver] = await collection.royaltyInfo(1, ethers.parseEther("1"));
    expect(receiver).to.equal(before.splitter);
  });

  it("exposes no admin surface in its ABI (no owner/pause/upgrade/setters)", async function () {
    const { collection, splitter, factory } = await deployViaFactory();
    const forbidden = [
      "owner",
      "transferOwnership",
      "renounceOwnership",
      "pause",
      "unpause",
      "upgradeTo",
      "upgradeToAndCall",
      "setDefaultRoyalty",
      "setTokenRoyalty",
      "deleteDefaultRoyalty",
      "setTokenURI",
      "setContractURI",
      "setArtist",
      "setRoyalty",
      "burn",
      "withdraw",
    ];
    for (const contract of [collection, splitter, factory]) {
      const names = contract.interface.fragments
        .filter((f) => f.type === "function")
        .map((f) => (f as unknown as { name: string }).name);
      for (const name of forbidden) {
        expect(names, `${name} must not exist`).to.not.include(name);
      }
      // No setter-like functions, except ERC-721's standard
      // setApprovalForAll (token-owner approval, not an admin control).
      expect(
        names.filter((n) => /^set[A-Z]/.test(n) && n !== "setApprovalForAll")
      ).to.deep.equal([]);
    }
  });

  it("caps the royalty at deployment (max 20%) and rejects zero addresses", async function () {
    const [, artist, platform] = await ethers.getSigners();
    const Splitter = await ethers.getContractFactory("RoyaltySplitter");
    const splitter = await Splitter.deploy(artist.address, platform.address, 6, 1);
    const Collection = await ethers.getContractFactory("ArtistCollection");

    await expect(
      Collection.deploy("X", "X", artist.address, await splitter.getAddress(), 2001, "")
    )
      .to.be.revertedWithCustomError(Collection, "RoyaltyTooHigh")
      .withArgs(2001n, 2000n);
    await expect(
      Collection.deploy("X", "X", ethers.ZeroAddress, await splitter.getAddress(), 700, "")
    ).to.be.revertedWithCustomError(Collection, "ZeroAddress");
    await expect(
      Collection.deploy("X", "X", artist.address, ethers.ZeroAddress, 700, "")
    ).to.be.revertedWithCustomError(Collection, "ZeroAddress");

    // Boundary: exactly 20% is allowed; 0% is allowed (artist's choice).
    const maxed = await Collection.deploy(
      "X", "X", artist.address, await splitter.getAddress(), 2000, ""
    );
    expect(await maxed.royaltyBps()).to.equal(2000n);
    const free = await Collection.deploy(
      "X", "X", artist.address, await splitter.getAddress(), 0, ""
    );
    const [, amount] = await free.royaltyInfo(1, ethers.parseEther("10"));
    expect(amount).to.equal(0n);
  });
});

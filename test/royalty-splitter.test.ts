import { expect } from "chai";
import { ethers } from "hardhat";
import { deployViaFactory, mintOne } from "./helpers";

describe("RoyaltySplitter", function () {
  it("splits a 7 ETH royalty exactly 6 ETH artist / 1 ETH platform", async function () {
    const { splitter, artist, platform, collector } = await deployViaFactory();
    const splitterAddress = await splitter.getAddress();

    // Simulate a marketplace paying the ERC-2981 royalty for a 100 ETH sale.
    await collector.sendTransaction({
      to: splitterAddress,
      value: ethers.parseEther("7"),
    });

    expect(await splitter.releasableNative(artist.address)).to.equal(
      ethers.parseEther("6")
    );
    expect(await splitter.releasableNative(platform.address)).to.equal(
      ethers.parseEther("1")
    );

    await expect(splitter.releaseNative(artist.address)).to.changeEtherBalances(
      [artist, splitter],
      [ethers.parseEther("6"), ethers.parseEther("-6")]
    );
    await expect(splitter.releaseNative(platform.address)).to.changeEtherBalances(
      [platform, splitter],
      [ethers.parseEther("1"), ethers.parseEther("-1")]
    );
    expect(await ethers.provider.getBalance(splitterAddress)).to.equal(0n);
  });

  it("assigns rounding remainder to the artist; nothing is stranded", async function () {
    const { splitter, artist, platform, collector } = await deployViaFactory();
    // 100 wei at 6:1 -> platform floor(100/7)=14, artist 86.
    await collector.sendTransaction({ to: await splitter.getAddress(), value: 100n });
    expect(await splitter.releasableNative(platform.address)).to.equal(14n);
    expect(await splitter.releasableNative(artist.address)).to.equal(86n);

    await splitter.releaseNative(artist.address);
    await splitter.releaseNative(platform.address);
    expect(
      await ethers.provider.getBalance(await splitter.getAddress())
    ).to.equal(0n);
  });

  it("handles a 1-wei royalty (all remainder to the artist)", async function () {
    const { splitter, artist, platform, collector } = await deployViaFactory();
    await collector.sendTransaction({ to: await splitter.getAddress(), value: 1n });
    expect(await splitter.releasableNative(artist.address)).to.equal(1n);
    expect(await splitter.releasableNative(platform.address)).to.equal(0n);
    await expect(
      splitter.releaseNative(platform.address)
    ).to.be.revertedWithCustomError(splitter, "NothingToRelease");
    await splitter.releaseNative(artist.address);
    expect(
      await ethers.provider.getBalance(await splitter.getAddress())
    ).to.equal(0n);
  });

  it("accumulates across multiple royalty payments and partial releases", async function () {
    const { splitter, artist, platform, collector } = await deployViaFactory();
    const to = await splitter.getAddress();
    await collector.sendTransaction({ to, value: ethers.parseEther("7") });
    await splitter.releaseNative(artist.address); // artist takes 6
    await collector.sendTransaction({ to, value: ethers.parseEther("3.5") });

    // Totals: 10.5 received -> artist 9 (6 taken, 3 left), platform 1.5.
    expect(await splitter.totalReceivedNative()).to.equal(ethers.parseEther("10.5"));
    expect(await splitter.releasableNative(artist.address)).to.equal(
      ethers.parseEther("3")
    );
    expect(await splitter.releasableNative(platform.address)).to.equal(
      ethers.parseEther("1.5")
    );
    await splitter.releaseNative(artist.address);
    await splitter.releaseNative(platform.address);
    expect(await ethers.provider.getBalance(to)).to.equal(0n);
  });

  it("lets anyone trigger a release, but only ever pays the payee", async function () {
    const { splitter, artist, platform, stranger, collector } =
      await deployViaFactory();
    await collector.sendTransaction({
      to: await splitter.getAddress(),
      value: ethers.parseEther("7"),
    });
    // A stranger triggers both releases; funds still go to the payees.
    await expect(
      splitter.connect(stranger).releaseNative(artist.address)
    ).to.changeEtherBalances(
      [artist, stranger],
      [ethers.parseEther("6"), 0n]
    );
    await expect(
      splitter.connect(stranger).releaseNative(platform.address)
    ).to.changeEtherBalances(
      [platform, stranger],
      [ethers.parseEther("1"), 0n]
    );
  });

  it("rejects releases to non-payees and double releases", async function () {
    const { splitter, artist, stranger, collector } = await deployViaFactory();
    await collector.sendTransaction({
      to: await splitter.getAddress(),
      value: ethers.parseEther("7"),
    });
    await expect(splitter.releasableNative(stranger.address))
      .to.be.revertedWithCustomError(splitter, "NotAPayee")
      .withArgs(stranger.address);
    await expect(splitter.releaseNative(stranger.address))
      .to.be.revertedWithCustomError(splitter, "NotAPayee")
      .withArgs(stranger.address);

    await splitter.releaseNative(artist.address);
    await expect(
      splitter.releaseNative(artist.address)
    ).to.be.revertedWithCustomError(splitter, "NothingToRelease");
  });

  it("splits ERC-20 royalties with the same ratio and rounding", async function () {
    const { splitter, artist, platform, collector } = await deployViaFactory();
    const Mock = await ethers.getContractFactory("MockERC20");
    const token = await Mock.deploy();
    const splitterAddress = await splitter.getAddress();

    // 1,000,001 units: platform floor(/7)=142,857; artist 857,144.
    await token.mint(splitterAddress, 1_000_001n);
    expect(await splitter.releasableERC20(await token.getAddress(), platform.address))
      .to.equal(142_857n);
    expect(await splitter.releasableERC20(await token.getAddress(), artist.address))
      .to.equal(857_144n);

    await splitter.releaseERC20(await token.getAddress(), artist.address);
    await splitter.connect(collector).releaseERC20(
      await token.getAddress(),
      platform.address
    );
    expect(await token.balanceOf(artist.address)).to.equal(857_144n);
    expect(await token.balanceOf(platform.address)).to.equal(142_857n);
    expect(await token.balanceOf(splitterAddress)).to.equal(0n);
  });

  it("validates constructor parameters", async function () {
    const [, artist, platform] = await ethers.getSigners();
    const Splitter = await ethers.getContractFactory("RoyaltySplitter");
    await expect(
      Splitter.deploy(ethers.ZeroAddress, platform.address, 6, 1)
    ).to.be.revertedWithCustomError(Splitter, "ZeroAddress");
    await expect(
      Splitter.deploy(artist.address, ethers.ZeroAddress, 6, 1)
    ).to.be.revertedWithCustomError(Splitter, "ZeroAddress");
    await expect(
      Splitter.deploy(artist.address, artist.address, 6, 1)
    ).to.be.revertedWithCustomError(Splitter, "PayeesMustDiffer");
    await expect(
      Splitter.deploy(artist.address, platform.address, 0, 1)
    ).to.be.revertedWithCustomError(Splitter, "InvalidWeights");

    // Platform weight 0 is allowed: artist receives 100%.
    const solo = await Splitter.deploy(artist.address, platform.address, 1, 0);
    const [, , , , collector] = await ethers.getSigners();
    await collector.sendTransaction({
      to: await solo.getAddress(),
      value: ethers.parseEther("2"),
    });
    expect(await solo.releasableNative(artist.address)).to.equal(
      ethers.parseEther("2")
    );
    expect(await solo.releasableNative(platform.address)).to.equal(0n);
  });

  it("end-to-end: sale royalty flows collection -> splitter -> payees", async function () {
    const { collection, splitter, artist, platform, collector } =
      await deployViaFactory();
    await mintOne(collection, artist, artist.address);
    await collection
      .connect(artist)
      .transferFrom(artist.address, collector.address, 1);

    // Secondary sale at 10 ETH on a marketplace honoring ERC-2981.
    const [receiver, royalty] = await collection.royaltyInfo(
      1,
      ethers.parseEther("10")
    );
    expect(receiver).to.equal(await splitter.getAddress());
    await collector.sendTransaction({ to: receiver, value: royalty });

    // 0.7 ETH split 6:1 = 0.6 artist (6% of sale) + 0.1 platform (1%).
    expect(await splitter.releasableNative(artist.address)).to.equal(
      ethers.parseEther("0.6")
    );
    expect(await splitter.releasableNative(platform.address)).to.equal(
      ethers.parseEther("0.1")
    );
  });
});

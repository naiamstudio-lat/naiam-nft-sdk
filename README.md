# Vanguardiart NFT SDK

Non-custodial ERC-721 collections for artists exhibiting in
[Vanguardiart](https://vanguardiart.com), Naiam Studio's 3D virtual art
museum. Each artist deploys their own collection from their own wallet,
mints their own artworks, and receives marketplace creator earnings
(ERC-2981) through an immutable royalty splitter — with no admin key,
pause switch, upgrade path, or custody anywhere in the system.

> **Status: testnet stage.** This repository has not been deployed to any
> mainnet. Contracts are unaudited. The ownerless factory is live and
> source-verified on Avalanche Fuji and Base Sepolia (see Testnet
> deployments below).

## Why this design

Marketplaces that honor creator earnings (e.g. OpenSea via Seaport) read
the royalty from the collection contract via ERC-2981. The conventional
setup points that royalty at a single wallet controlled by a platform.
Here it points at a per-artist **immutable splitter**, and the collection
itself is deployed **by the artist**, so the platform cannot mint in an
artist's room, move their tokens, redirect their royalties, or change
the rules after the fact — not as a policy promise, but because no such
function exists in the code.

## Architecture

```
Artist wallet ──deployCollection()──▶ CollectionFactory (ownerless, permissionless)
                                          │ deploys atomically
                                          ├─▶ RoyaltySplitter (immutable payees + weights)
                                          └─▶ ArtistCollection (ERC-721 + ERC-2981)
                                                artist = msg.sender, only minter, forever
                                                royaltyInfo() ──▶ RoyaltySplitter

Secondary sale on a marketplace honoring ERC-2981
        └─ creator earnings ──▶ RoyaltySplitter ──release()──▶ artist / platform
```

### Contracts

| Contract | Role |
| --- | --- |
| `contracts/ArtistCollection.sol` | One ERC-721 collection per artist/room. Only the immutable `artist` can mint. Each token records an artwork hash, a legal-terms hash + version, and a model (`PhysicalCertificate` or `DigitalLicense`). ERC-2981 royalty is a deployment parameter (bps, capped at 20%). No owner, pause, burn, setters, or upgrade path. |
| `contracts/RoyaltySplitter.sol` | Immutable split of native-currency and ERC-20 royalties between artist and platform by weight (6:1 for Vanguardiart). Pull-pattern releases; anyone may trigger, funds only ever go to the payees. Rounding remainder goes to the artist, so nothing is ever stranded. |
| `contracts/CollectionFactory.sol` | Permissionless, ownerless factory. The caller becomes the artist of the new collection; nobody can create a collection "for" someone else. Append-only registry for discovery. A convenience, not a gatekeeper: direct deployment gives identical guarantees. |

### Royalty parameters

Vanguardiart's configuration is a **7% total creator earning**
(700 bps) paid to the splitter, split **6:1** — i.e. 6% of the sale
price to the artist and 1% to the platform
(`RECOMMENDED_ROYALTY` in `src/chains.ts`). The contracts accept
deployment parameters, and once a collection is deployed its parameters
are immutable for that collection.

### What the platform cannot do

- Mint, burn, or transfer tokens in an artist's collection.
- Change the royalty percentage, splitter, payees, or split weights.
- Pause trading, freeze a collection, or upgrade any contract.
- Take custody of tokens or royalty funds at any point.
- Create a collection in an artist's name (artist is always `msg.sender`).

## Repository structure

```
contracts/            Solidity sources (ArtistCollection, RoyaltySplitter,
                      CollectionFactory, test-only MockERC20)
src/chains.ts         Base Sepolia / Avalanche Fuji adapters + recommended
                      royalty parameters (6% artist + 1% platform)
scripts/              deploy-local.ts (simulation), deploy-testnet.ts (guarded),
                      testnet-smoke.ts (create + mint + royalty check)
test/                 Hardhat test suite
docs/                 ARCHITECTURE.md, CHAINS.md, METADATA.md
examples/             Example token metadata JSON
```

## Run the tests

Requirements: Node.js 18+.

```bash
npm install
npm test            # full Hardhat suite on the in-process network
npm run deploy:local  # local end-to-end simulation, no real network
```

The suite covers authorized/unauthorized minting, `royaltyInfo` amounts
and rounding, exact splitter payouts (native + ERC-20, including 1-wei
and remainder cases), immutability (ABI surface has no
owner/pause/upgrade/setter functions; parameters unchanged across mints
and transfers), metadata/hash records, transfers and approvals, factory
privilege separation, and the chain-adapter constants.

## Testnet deployments

### Avalanche Fuji C-Chain (43113) — live, source-verified

Deployed 2026-12-17. All three contracts are source-verified on
Snowtrace:

| Contract | Address |
| --- | --- |
| CollectionFactory | [`0xc0a619F595D0F7b45AE66e208Af18DAE6790Ea1B`](https://testnet.snowtrace.io/address/0xc0a619F595D0F7b45AE66e208Af18DAE6790Ea1B#code) |
| ArtistCollection (throwaway smoke test) | [`0xCA2b1E9463742A161A8086BFb52B3773be9dA0e9`](https://testnet.snowtrace.io/address/0xCA2b1E9463742A161A8086BFb52B3773be9dA0e9#code) |
| RoyaltySplitter (6:1) | [`0x12Ce5701294240926d8aAe9D751f80cc5F25DC84`](https://testnet.snowtrace.io/address/0x12Ce5701294240926d8aAe9D751f80cc5F25DC84#code) |

Smoke test (`scripts/testnet-smoke.ts`): collection created via the
factory at 700 bps with 6:1 weights
([tx](https://testnet.snowtrace.io/tx/0x38e52980ed42fb5bcdd940b6b5c6cee19268e2741c9375a31ab21f829f2bac10)),
one test artwork minted
([tx](https://testnet.snowtrace.io/tx/0x40e94ede9b5bdeb8650df81e3230bd8fd06e575c94d7c418664d75b75b5c824b)),
and `royaltyInfo(1, 1 AVAX)` returned the splitter with exactly
0.07 AVAX. The smoke collection's platform recipient is a throwaway
test address; it holds no value and no sale was made against it.

### Base Sepolia (84532) — live, source-verified

Deployed 2026-12-17. All three contracts are source-verified on
Blockscout (same addresses as Fuji: same deployer, same nonces):

| Contract | Address |
| --- | --- |
| CollectionFactory | [`0xc0a619F595D0F7b45AE66e208Af18DAE6790Ea1B`](https://base-sepolia.blockscout.com/address/0xc0a619F595D0F7b45AE66e208Af18DAE6790Ea1B?tab=contract) |
| ArtistCollection (throwaway smoke test) | [`0xCA2b1E9463742A161A8086BFb52B3773be9dA0e9`](https://base-sepolia.blockscout.com/address/0xCA2b1E9463742A161A8086BFb52B3773be9dA0e9?tab=contract) |
| RoyaltySplitter (6:1) | [`0x12Ce5701294240926d8aAe9D751f80cc5F25DC84`](https://base-sepolia.blockscout.com/address/0x12Ce5701294240926d8aAe9D751f80cc5F25DC84?tab=contract) |

Smoke test (`scripts/testnet-smoke.ts`): collection created via the
factory at 700 bps with 6:1 weights
([tx](https://base-sepolia.blockscout.com/tx/0x5303353dd98639ae76a82073b9247065d5464c5552818976cd21d6d3ad7eec88)),
one test artwork minted
([tx](https://base-sepolia.blockscout.com/tx/0xaea5a70f8da36b06bc840d0cfb2ca65be70d477ed13af792ab4941cd11045dde)),
and `royaltyInfo(1, 1 ETH)` returned the splitter with exactly
0.07 ETH. The smoke collection's platform recipient is a throwaway
test address; it holds no value and no sale was made against it.

`scripts/deploy-testnet.ts` deploys only the ownerless factory and
refuses to run unless the network is Base Sepolia (84532) or Avalanche
Fuji (43113), `CONFIRM_TESTNET_DEPLOY=YES` is set, and a testnet-only
deployer key is provided via `TESTNET_DEPLOYER_PRIVATE_KEY`. There is no
mainnet network configured in this repository. Artists then deploy their
own collections from their own wallets via `deployCollection(...)`.

See `docs/CHAINS.md` for RPC endpoints, explorers, Seaport 1.6 addresses,
and Reservoir API availability, with sources.

## Honest limits

- **ERC-2981 is signalling, not enforcement.** It tells marketplaces what
  royalty to pay; a marketplace may pay less or nothing, and private
  wallet-to-wallet transfers pay no royalty. This SDK makes the royalty
  transparent and non-custodial where it is honored; it cannot force
  payment everywhere.
- **Royalty info is collection-wide**, not per-token, and
  `royaltyInfo` answers for any token id (standard ERC-2981 default
  behavior).
- **Metadata availability** depends on where token URIs point (e.g.
  IPFS pinning). The on-chain artwork/legal hashes let anyone verify
  that off-chain documents match what was minted, but do not store the
  documents themselves.
- **Legal effect** of a token (physical certificate vs. digital license)
  comes from the legal terms whose hash/version are recorded on-chain,
  not from the token alone.
- **ERC-20 splitter** assumes standard, non-fee-on-transfer,
  non-rebasing settlement tokens.
- **Unaudited, testnet stage.** No mainnet deployment, no audit, and no
  production integration exists yet. Key loss by an artist means loss of
  minting ability for that collection (by design: nobody can recover it
  for them).

## License

MIT. See `LICENSE`.

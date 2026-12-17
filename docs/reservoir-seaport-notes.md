# Reservoir / OpenSea / Seaport — Evidence Notes

Checked 2026-12-17 against official Reservoir and OpenSea documentation.
"Verified" = stated on the cited official page. "Not verified" = not found in
official docs during this check; do not promise it to artists or buyers.

## Verified

### Reservoir order creation and fees

- `POST /execute/list/v5` "Generate listings and submit them to multiple
  marketplaces"; use `/cross-posting-orders/v1` to check status on cross-posted
  bids; Reservoir SDK recommended to iterate execution steps.
  <https://nft.reservoir.tools/reference/postexecutelistv5>
- Per-order params include `orderKind` (example `seaport-v1.5`), `orderbook`
  (example `Reservoir`), `automatedRoyalties` (royalty recipient/amount set
  automatically; OpenSea does not support automated-royalty values below
  50 bps), `marketplaceFees` and `customRoyalties` as `"<recipient>:<bps>"`
  lists bundled within the order (1 bps = 0.01%), listing start/expiry
  timestamps, and optional private-order taker. Same page as above; bid
  equivalent: <https://nft.reservoir.tools/reference/postexecutebidv5>
  (note: token-set bids "Cannot be used with cross-posting to OpenSea").
- Trading API flow: call the Router endpoint, then iterate steps; a step is a
  signature (EIP-191 message or EIP-712 typed data — Seaport example shows
  domain `Seaport`, `OrderComponents` with offer/consideration) followed by
  posting the signature, or an on-chain transaction (e.g. approvals, wrapping
  WETH). SDK actions: `buyToken`, `listToken`, `placeBid`, `acceptOffer`,
  `cancelOrder`.
  <https://nft.reservoir.tools/reference/creating-and-filling-orders>
  <https://nft.reservoir.tools/reference/reservoir-sdk-jstsnode>
- Distribution vs aggregation: building with Reservoir "automatically
  distribute[s] your orders" to listed native venues (OpenSea Pro — Ethereum
  only — Magic Eden, Coinbase NFT, etc.); separately, Reservoir aggregates
  orders *from* OpenSea on Ethereum, Polygon, Optimism, Arbitrum, Avalanche,
  Zora, Base (protocol: Seaport). OpenSea (main site) is not in the native
  distribution table, so Reservoir-orderbook distribution alone should not be
  sold as "listed on OpenSea" — cross-posting/direct submission is the path.
  <https://nft.reservoir.tools/reference/supported-marketplaces>

### Chains and testnets (Reservoir)

- Mainnet hosted APIs include Base (`https://api-base.reservoir.tools`) and
  Avalanche (`https://api-avalanche.reservoir.tools`).
- Testnet hosted APIs list includes Base Sepolia
  (`https://api-base-sepolia.reservoir.tools`), Sepolia, Amoy, and others.
  **Avalanche Fuji is not in the list.**
  <https://nft.reservoir.tools/reference/supported-chains>
  <https://nft.reservoir.tools/reference/supported-testnets>
- Testnet page: "All Reservoir tools including APIs, SDKs & ReservoirKit have
  full Testnet support"; on testnet you can execute orders, and "Create orders
  with custom fees and royalties that will get distributed across the
  Reservoir ecosystem. Or cross-post orders to major marketplaces **that have
  Testnet support**." Same supported-testnets URL above.
- Both Reservoir pages carry an "Updated: 2025-11-06" stamp; re-check before
  relying on chain coverage at build time.

### OpenSea / Seaport

- Seaport powers OpenSea; an order is `offer` vs `consideration`; the maker
  signs the order and it is submitted/stored for fulfillment.
  <https://docs.opensea.io/docs/seaport>
- New OpenSea orders use Seaport 1.6; older orders may be on 1.5; pass the
  order's own `protocol_address` when cancelling/identifying orders.
  <https://docs.opensea.io/docs/collection-offers-and-advanced-trading>
- Creator earnings: required (every listing/offer must pay the set %) or
  optional (creator sets a preferred %; seller decides, adjustable, no
  enforced minimum). Buyer pays the item price; included/required earnings are
  a portion of that price. Private listings: no OpenSea fee; required creator
  earnings and gas still apply. Listing/offer creation is gasless except a
  one-time approval. Fees are subject to change at any time. (The current
  OpenSea sale-fee percentage table did not render in the fetched page —
  re-check the live page before quoting a number.)
  <https://support.opensea.io/en/articles/8867091-what-fees-do-i-pay-on-opensea>
- Creator-fee *enforcement* via Seaport requires ERC721-C/ERC1155-C tokens
  with a transfer validator, `FULL_RESTRICTED`/`PARTIAL_RESTRICTED` order type,
  the SignedZone as zone, and SIP-7 `extraData` with a server signature from
  OpenSea's Fulfill Listing/Offer endpoints.
  <https://docs.opensea.io/docs/creator-fee-enforcement>
- **OpenSea testnets are discontinued**: "With OS2 launch, we have
  discontinued dedicated environment for testnets." The old
  `testnets.opensea.io` host now serves this "Farewell, Testnets" notice
  (any path, e.g. the URL below).
  <https://testnets.opensea.io/assets/goerli/0x861d1b36ddecf2c68e9591e89d02ff46c8c4ad5b/3075801086>

### ERC-2981

- `royaltyInfo(tokenId, salePrice)` signals receiver + amount; it does not
  move money or force payment — marketplace compliance is voluntary, and
  plain transfers cannot be distinguished from sales. (Standard behaviour;
  corroborated in secondary sources during this check, e.g.
  <https://goldrush.dev/guides/eip-2981-implementing-nft-royalties-on-chain/> —
  cite the EIP itself in artist-facing legal copy.)

## Not verified (do not promise)

- **Avalanche Fuji on Reservoir**: no Fuji base URL, orderbook, or cross-posting
  in official lists. Assume unavailable until Reservoir lists it or confirms
  in writing. Contract-only Fuji testing is our own choice, not a Reservoir
  feature.
- **OpenSea display on any testnet** (Base Sepolia included): no OpenSea
  testnet environment exists to display, index, or fill against. Any
  "cross-post to OpenSea" test on testnet cannot prove mainnet OpenSea
  behaviour.
- **Reservoir `orderKind` for Seaport 1.6**: official examples found show
  `seaport-v1.5`; the allowed-values enum did not render in the fetched API
  page. Confirm the current enum (and whether 1.6 is required for OpenSea
  cross-posting on Base/Avalanche) against the live API/SDK before building.
- **Exact `orderbook` enum values** for OpenSea cross-posting (page fetch
  truncated the allowed list) and whether an OpenSea API key must be supplied
  per order (`orderbookApiKey`-style field exists). Confirm at integration.
- **Current OpenSea sale-fee percentage** and any chain-specific fee
  differences: the fee table did not render; fees "subject to change".
- **Cross-posting acceptance** for a brand-new collection with a 700 bps
  custom royalty to a splitter: submission mechanics are documented, but
  acceptance/indexing for our contract can only be proven with a mainnet
  pilot.
- Reservoir pricing/rate limits for production volume, and webhook delivery
  guarantees: not checked here; confirm plan limits before launch.

## Practical reading

1. Base Sepolia + Reservoir orderbook = full integration testbed for our own
   UX and the 93/6/1 split.
2. Avalanche = mainnet-only for marketplace features today; Fuji only for
   contract tests.
3. OpenSea presence, creator-earnings behaviour, and cross-posting acceptance
   are **mainnet-pilot-only** facts. Budget a low-value pilot sale on each
   target chain before any public claim.

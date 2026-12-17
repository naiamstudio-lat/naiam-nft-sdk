# Architecture & mint model

## Chosen model: one collection per artist, deployed by the artist

Each Vanguardiart room maps to one `ArtistCollection` contract. The
artist creates it themselves by calling
`CollectionFactory.deployCollection(...)` from their own wallet; the
factory sets `artist = msg.sender`, deploys a dedicated
`RoyaltySplitter` with the parameters the artist chose (platform
recipient, split weights, royalty bps), and wires the collection's
ERC-2981 royalty to that splitter — atomically, in one transaction.

Alternatives considered:

- **Single shared collection, platform mints for artists.** Rejected:
  the platform would hold mint authority over every artist's work and
  could dilute or impersonate a room. Custodial in effect.
- **Single shared collection, per-artist mint roles managed by an
  admin.** Rejected: whoever manages roles can grant/revoke minting,
  which is exactly the admin key this design removes.
- **Artist deploys contracts directly (no factory).** Supported and
  equivalent: the factory is only a convenience that deploys the pair
  atomically and keeps a discovery registry. It has no owner and the
  artist can bypass it entirely.

## Why Naiam cannot mint, move funds, or change rules

1. **Minting:** `ArtistCollection.mint` checks `msg.sender == artist`,
   where `artist` is an `immutable` set at deployment to the wallet
   that created the collection. No role system, no delegation function.
2. **Funds:** royalties are paid by marketplaces to the splitter, whose
   payees and weights are `immutable`. `releaseNative`/`releaseERC20`
   are permissionless to *trigger* but can only pay the two immutable
   payees in the immutable ratio. There is no withdrawal function.
3. **Rules:** there is no owner, pause, upgrade proxy, or setter in any
   contract (enforced by an ABI-surface test). Changing terms means the
   artist deploying a *new* collection; existing tokens keep the terms
   they were minted under.
4. **Factory:** ownerless and permissionless; its registry is
   append-only and purely informational. Deploying the factory grants
   zero privileges over collections created through it (covered by
   tests).

## Token model

Each mint records, immutably, on-chain:

- `artworkHash` — hash of the artwork (master file for digital works;
  canonical documentation for physical works), so the token can be
  matched to exactly one artwork.
- `legalTermsHash` + `legalVersion` — hash and version label of the
  legal terms in force for that token.
- `model` — `PhysicalCertificate` (token certifies a physical artwork)
  or `DigitalLicense` (token carries a license over a digital artwork,
  as defined by those legal terms).
- `tokenURI` — metadata location (see METADATA.md); `mintedAt`.

The legal effect comes from the terms document itself; the chain
provides tamper-evident proof of which artwork and which terms version
each token was issued under.

## Royalty flow

1. Collection deployed with `royaltyBps` (700 = 7% for Vanguardiart).
2. On a secondary sale, a marketplace honoring ERC-2981 reads
   `royaltyInfo(tokenId, salePrice)` → `(splitter, 7% of price)` and
   pays the splitter (OpenSea does this via Seaport "creator earnings").
3. Splitter weights 6:1 turn that into 6% of sale price to the artist
   and 1% to the platform. Releases are pull-based; rounding remainder
   goes to the artist.

ERC-2981 cannot force a marketplace to pay (see README, "Honest
limits"). What this design guarantees is that *when* a royalty is paid,
it is split exactly as deployed, with no intermediary able to skim,
delay, or redirect it.

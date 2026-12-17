# Vanguardiart NFT Integration — Technical Design

Status: design only. Nothing in this document authorizes a mainnet deployment,
a production change, or charging users. Companion evidence notes:
[`reservoir-seaport-notes.md`](./reservoir-seaport-notes.md).

## 1. Product model

- NFT is **optional, per artwork**. A room/artwork works exactly as today with
  no NFT; enabling NFT adds minting, a license/certificate agreement, and an
  optional marketplace listing for that single work.
- Two sale models, chosen per artwork:
  1. **Physical-work certificate** — the token certifies authenticity/provenance
     of a physical piece. Token transfer alone does not transfer the physical
     work or copyright unless the signed agreement says so.
  2. **Digital license** — the token carries a defined digital-use license
     (scope, territory, term, commercial use, sublicensing: all explicit in the
     agreement template).
- Target chains: Base and Avalanche (EVM). One adapter, chain config only —
  no per-chain business logic.
- Economics (secondary sale): **7% total creator-side fee = 6% artist + 1%
  Vanguardiart/Naiam**, routed through a splitter (Section 4).

## 2. What each party signs, and what order is created

Trading uses Seaport orders created/filled through Reservoir's Trading API or
SDK (`listToken` / `buyToken` / `placeBid` / `acceptOffer` / `cancelOrder`).
Reservoir returns ordered execution steps; each step is either a signature or
an on-chain transaction, and the UI must walk the user through them in order.

### Artist / seller (listing)

1. **Mint** (once, on-chain tx, artist pays gas): token minted to the artist
   wallet, metadata pointing to public metadata only (Section 6).
2. **Approval** (once per collection/exchange, on-chain tx): approve the
   Seaport conduit/exchange to transfer the token when a sale fills. Listing
   itself is gasless after this one-time approval.
3. **Listing signature** (off-chain, no gas): artist signs the Seaport order
   as EIP-712 typed data (`OrderComponents`: offer = the NFT; consideration =
   payment split across seller, splitter, and any marketplace fee; plus
   start/end time, salt, conduit key, counter). This signature *is* the
   listing — a signed, fillable offer to sell at that price until expiry or
   cancellation.
4. The signed order is posted to the chosen orderbook(s) (Section 3).

### Buyer

- **Buying a listing:** buyer submits one on-chain fulfillment transaction
  paying the listing price plus gas. Seaport atomically moves the NFT to the
  buyer and splits the payment to every consideration recipient. No separate
  "accept" signature is needed.
- **Making an offer:** buyer signs a Seaport order off-chain (offer =
  WETH/ERC-20 amount; consideration = the NFT), after a one-time token
  approval/wrap step if required. The seller fills it with an on-chain
  transaction and pays gas for that fill.
- **Cancellation:** off-chain cancellation where the orderbook supports it,
  otherwise an on-chain cancel transaction (gas). UI must say which.

The UI must show, before any signature: price, currency, expiry, every fee
line and recipient, net to seller, and that a signed listing can be filled by
anyone until it expires or is cancelled.

## 3. Distribution to OpenSea

Three distinct things must not be conflated:

1. **Reservoir orderbook** (`orderbook: reservoir`): the signed Seaport order
   is distributed to Reservoir ecosystem partners that aggregate that
   orderbook. This does **not** by itself put the listing on opensea.io.
   Reservoir's own supported-marketplaces page lists native distribution
   venues (e.g. OpenSea Pro on Ethereum) separately from venues it aggregates
   orders *from* (OpenSea on Ethereum, Polygon, Optimism, Arbitrum, Avalanche,
   Zora, Base, via Seaport).
2. **Cross-posting to OpenSea**: Reservoir's create-listing/bid endpoints can
   submit orders to multiple marketplaces/orderbooks in one flow (one signed
   order per target orderbook, because fees/zone differ per venue).
   Cross-posted order status is checked via Reservoir's
   `/cross-posting-orders/v1` endpoint (documented at least for bids).
   Appearing on OpenSea additionally depends on OpenSea indexing the
   collection/contract and on its collection settings — cross-posting is
   submission, not a guarantee of display.
3. **Direct OpenSea API** (fallback): build/sign/post a Seaport order through
   OpenSea's API/SDK. Keep this as the escape hatch if Reservoir cross-posting
   is unavailable for a chain or fee configuration.

Design rule: create the Reservoir-orderbook listing always; cross-post to
OpenSea where supported; surface per-venue status (`submitted`, `live`,
`rejected`, `expired`, `filled`, `cancelled`) in the artist panel instead of
claiming "listed on OpenSea" on submission alone.

## 4. Fees: `marketplaceFees`, `customRoyalties`, creator earnings, splitter

Reservoir order creation accepts, per order:

- `marketplaceFees`: `["<recipient>:<bps>"]` — marketplace/platform fee bundled
  into the order consideration.
- `customRoyalties`: `["<recipient>:<bps>"]` — royalty lines bundled into the
  order consideration.
- `automatedRoyalties`: if true, Reservoir sets royalty recipient/amount
  automatically (from collection/registry data). **Do not use this for
  Vanguardiart orders** — fee lines must be explicit and auditable.
  Note: OpenSea does not support automated-royalty values below 50 bps.

OpenSea separately has **creator earnings** configured per collection with a
single payout address and percentage. Earnings are either **required** (every
listing/offer must pay them) or **optional** (seller decides; default is the
creator's preferred percentage, adjustable, no enforced minimum). Required
enforcement on OpenSea/Seaport needs an ERC721-C/ERC1155-C style contract with
a transfer validator, a restricted order type, the SignedZone, and
server-signed `extraData` from OpenSea's fulfillment endpoints. A plain
ERC-721 + ERC-2981 contract gets *optional* earnings on OpenSea.

### Recommended configuration (avoid double-charging)

Use **one** 700 bps line to a **splitter contract**, everywhere:

- Reservoir orders: `customRoyalties: ["<splitter>:700"]`,
  `marketplaceFees: []` for Vanguardiart's own orders (the 1% is inside the
  splitter; adding `marketplaceFees: ["<naiam>:100"]` on top would charge 8%).
- OpenSea collection creator earnings: 7% to the same splitter address.
- ERC-2981 `royaltyInfo(tokenId, salePrice)` returns `(splitter, 7%)`.
- Splitter distributes each receipt **6/7 to the artist, 1/7 to Naiam**
  (i.e. 6% and 1% of sale price), pull-based withdrawals, per-artist splitter
  or one splitter with per-token artist mapping — decide in contract design;
  per-artist splitter is simpler to audit and to explain to artists.

Resulting economics, before any venue fee (e.g. OpenSea's own sale fee, which
is additional, taken from seller proceeds, and subject to change — re-check
the current percentage at launch; private listings carry no OpenSea fee):

| Sale | Seller | Artist | Naiam |
| --- | --- | --- | --- |
| Primary (artist is seller) | 93% | +6% via splitter = **99% total** | 1% |
| Secondary | 93% | 6% | 1% |

If a venue cannot carry the 700 bps line (fee caps, unsupported recipient),
the listing must not silently drop it: block cross-posting to that venue and
show the artist why.

## 5. Testnet support and limits (verified 2026-12-17)

Full evidence table in `reservoir-seaport-notes.md`. Summary:

| Capability | Base Sepolia | Avalanche Fuji |
| --- | --- | --- |
| Reservoir hosted API / orderbook | **Yes** — `https://api-base-sepolia.reservoir.tools`; Reservoir states APIs, SDKs and ReservoirKit have full testnet support, incl. creating orders with custom fees/royalties distributed across the Reservoir ecosystem | **No** — Fuji is absent from Reservoir's official supported-chains/testnets lists (Avalanche *mainnet* is supported: `api-avalanche.reservoir.tools`) |
| Reservoir cross-posting | Only to marketplaces that themselves support that testnet (Reservoir's own wording) | Not applicable via Reservoir |
| OpenSea testnet environment | **No** — OpenSea discontinued its dedicated testnet environment with the OS2 launch; `testnets.opensea.io` now serves the "Farewell, Testnets" notice | **No** — same |

Consequences — what **cannot** be proven until mainnet (or a mainnet-value
pilot):

- A listing actually appearing and filling on opensea.io, OpenSea collection
  indexing, creator-earnings enforcement behaviour, and OpenSea's current fee
  being applied as expected.
- Reservoir cross-posting acceptance for Base/Avalanche mainnet orders with
  our exact fee lines, and OpenSea-side rejection reasons.
- Real buyer wallet flows with real funds, fiat on-ramps, and marketplace
  search/discovery.

What **can** be proven on Base Sepolia: mint, approval, EIP-712 listing
signature, Reservoir-orderbook distribution, fill with the 93/6/1 split,
offer/accept, cancel, expiry, and the full panel UX. Fuji remains useful for
contract-only tests (mint, splitter, ERC-2981) with direct Seaport-style
fulfillment if deployed there, but **no Reservoir orderbook and no OpenSea
presence should be promised on Fuji**. Recommendation: Base Sepolia is the
integration testnet; treat Avalanche as mainnet-only for marketplace features
until Reservoir lists a Fuji endpoint.

## 6. Agreement generator (certificate / license)

### Templates

- Versioned, immutable templates per model:
  `physical-certificate/v1`, `digital-license/v1` (semver; a published version
  is never edited — changes create a new version). Each template has a
  canonical text, a variable schema, and a public summary.
- Variables (validated, typed): artist legal/display name, artwork title,
  year, medium, dimensions, edition, chain, contract address, token ID,
  price/currency, royalty bps, license scope/term/territory/commercial-use
  flags (digital model), physical delivery/insurance terms (physical model),
  governing law/jurisdiction, effective date.
- Rendering is deterministic: same template version + same variables ⇒ same
  canonical document bytes ⇒ same hash. No timestamps or random IDs inside the
  hashed content; those live in the acceptance record.

### Acceptance: clickwrap + wallet signature

1. **Clickwrap first**: full text shown in-app (scrollable, downloadable),
   explicit unchecked checkbox ("I have read and accept…"), accept button.
   Record: account ID, timestamp, IP/user-agent (minimized), template version,
   document hash.
2. **Wallet signature second — EIP-712 recommended** over `personal_sign`:
   typed, domain-bound (`name: Vanguardiart`, `version`, `chainId`,
   `verifyingContract` where applicable), human-readable fields in the wallet
   prompt, and replay-resistant via nonce + expiry. Signed payload:
   `AgreementAcceptance { templateId, templateVersion, documentHash, artworkId,
   chainId, contractAddress, tokenId, signer, nonce, expiresAt }`.
   `personal_sign` is only a fallback for wallets without typed-data support,
   signing a canonical text that embeds the same hash and fields.
3. Both parties accept: artist at mint/listing time; buyer at purchase time
   (before fulfillment). A secondary buyer accepts the same template version
   bound to the token; if terms must change, that is a new agreement, not an
   edit.

### Hash anchoring and metadata

- `documentHash = keccak256(canonical document bytes)`.
- Public token metadata may include: template ID/version, document hash, and a
  public summary/terms URL. It must **never** include personal data.
- If the full document contains personal data, the public hash must be of the
  redacted/public version, or a salted commitment whose salt stays private —
  an unsalted hash of a low-entropy personal document is brute-forceable.
- Metadata and images on IPFS (or equivalent) contain public data only.

### PDF and storage

- Generate the PDF server-side from the same canonical rendering (single
  source of truth; PDF embeds template version + document hash + signature
  references). Buyer and artist can download their copy from the panel.
- Store signed PDFs and acceptance records in **private** object storage
  (e.g. R2 private bucket), encrypted at rest, short-lived signed URLs,
  access limited to the parties and admin, audit-logged.
- Personal data (legal name, tax ID, address, email) stays in the private DB /
  private storage only — **never on-chain, never in public IPFS metadata**.
  Collect the minimum needed; define retention and deletion rules before
  launch; treat wallet address + agreement as personal data for privacy-law
  purposes.

## 7. Optional per-artwork NFT: states and minimal future DB

No production schema change is made by this design. Future tables/fields
(isolated DB first, Section 8):

`artwork_nft` (one row per artwork that opts in; absence = no NFT):

- `artwork_id`, `room_id`, `artist_id`
- `status`: `disabled | draft | agreement_pending | ready_to_mint | minted |
  listed | sold | delisted | burned` (transitions only forward except
  `listed ⇄ delisted`; `sold` can return to `listed` on resale by new owner)
- `model`: `physical_certificate | digital_license`
- `chain_id`, `contract_address`, `token_id`, `owner_wallet`
- `template_id`, `template_version`, `document_hash`
- `royalty_bps` (default 700), `splitter_address`
- `price_amount`, `price_currency`, `listing_expires_at`
- `created_at`, `updated_at`

`nft_order`: `artwork_nft_id`, `venue` (`reservoir | opensea`), `order_hash`,
`status` (`submitted | live | rejected | filled | cancelled | expired`),
`price_amount`, `price_currency`, `maker_wallet`, `expires_at`, `tx_hash`,
`raw_order_ref` (pointer to stored signed order), timestamps.

`agreement_acceptance`: `artwork_nft_id`, `party_role` (`artist | buyer`),
`account_id`, `wallet_address`, `template_id`, `template_version`,
`document_hash`, `signature`, `signed_payload_hash`, `accepted_at`,
`pdf_storage_key`.

Rules: production artwork/room reads must not depend on these tables; a
missing row renders exactly today's UI. Order/ownership state is reconciled
from chain events + Reservoir webhooks/polling, never trusted from the client.

## 8. Isolated deployment plan (later; not executed here)

1. Branch `feat/nft-preview` in the Vanguardiart repo; no direct commits to
   the production branch.
2. Separate Cloudflare Pages project for the preview, custom domain
   `nft.vanguardiart.com`, `noindex` (meta + `robots.txt` + `X-Robots-Tag`),
   not linked from production navigation, announcement bars, or sitemap.
3. Isolated data: separate D1 database and KV namespace for preview; no writes
   to production D1/KV; separate secrets (Reservoir API key scoped to testnet
   first); testnet chain config only (Base Sepolia) in preview.
4. Preview acceptance checklist: mint → agreement clickwrap + EIP-712 →
   approval → listing signature → Reservoir testnet order visible → fill from
   a second wallet → 93/6/1 split verified on-chain → offer/accept → cancel →
   expiry; hidden-room and no-NFT artworks unchanged; mobile wallet flow
   checked on a real phone.
5. Promotion criteria to production/main: preview checklist green; legal
   review signed off (Section 9); mainnet contract addresses and splitter
   verified on explorers; OpenSea collection settings (creator earnings 7% to
   splitter) configured and screenshot-verified; a low-value mainnet pilot
   sale completed end-to-end (including OpenSea display) before announcing;
   rollback = hide NFT UI by feature flag without touching rooms/artworks.

## 9. Risks and gates

- **ERC-2981 does not enforce royalties.** It only signals
  `(receiver, amount)`; payment is voluntary for marketplaces, and plain
  wallet-to-wallet transfers pay nothing. Our 6+1 is guaranteed only where the
  order itself carries the fee lines (Reservoir-created orders) or where
  creator-earnings enforcement is active (ERC721-C-style + SignedZone on
  OpenSea). Artist-facing copy must say exactly this — never "royalties
  guaranteed on every resale".
- **Reservoir dependency**: orderbook, indexing, cross-posting and API keys
  are a third-party service with rate limits, pricing, and chain coverage that
  can change (Fuji gap above). Mitigations: keep signed orders and chain state
  as source of truth, direct OpenSea API fallback, no custody of user assets
  or keys at any point.
- **PSAV / regulatory validation before mainnet or charging**: obtain written
  legal advice on whether the planned activity (marketplace fees, splitter
  receipts, any fiat handling) triggers PSAV registration or other obligations
  in Argentina (CNV) and in buyers'/artists' jurisdictions, plus tax treatment
  of the 1% and artist payouts. No mainnet sale, fee collection, or public
  announcement before this gate clears. This document is not legal advice.
- **Disclosure**: clear pre-purchase disclosure of what the token is and is
  not (certificate vs license, no copyright transfer unless stated), all fees
  including venue fees and gas, royalty-enforcement limits, irreversibility of
  on-chain transfers, and that marketplace display (OpenSea) is third-party
  controlled.
- **Contract risk**: splitter and NFT contracts need tests, explorer
  verification, and a review pass before mainnet; admin keys and upgrade
  powers (if any) disclosed to artists.
- **Privacy**: Section 6 rules are hard requirements, not preferences.

## Sources

See `reservoir-seaport-notes.md` for the dated, URL-level evidence behind
Sections 2–5, including what was verified vs. not verified.

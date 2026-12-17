# Token metadata

`tokenURI` should point to a JSON document (preferably `ipfs://`) using
the common ERC-721 metadata schema, extended with Vanguardiart fields
that mirror the on-chain record. Marketplaces render the standard
fields; the extension fields let anyone cross-check the metadata
against the contract.

```json
{
  "name": "Artwork title",
  "description": "…",
  "image": "ipfs://…",
  "external_url": "https://vanguardiart.com/room/<room-slug>",
  "attributes": [
    { "trait_type": "Model", "value": "Digital License" },
    { "trait_type": "Legal terms version", "value": "v1.0" }
  ],
  "vanguardiart": {
    "model": "digital-license",
    "artwork_hash": "0x…",
    "legal_terms_hash": "0x…",
    "legal_version": "v1.0",
    "legal_terms_uri": "ipfs://…",
    "room_slug": "<room-slug>"
  }
}
```

Rules:

- `vanguardiart.artwork_hash` and `legal_terms_hash` must equal the
  on-chain `artworkRecord(tokenId)` values; a mismatch means the
  metadata does not describe the minted token.
- `model` is `physical-certificate` or `digital-license`, matching the
  on-chain enum.
- Metadata is immutable per token (the URI is written once at mint), so
  publish final metadata before minting. Corrections require a new
  token, by design.
- Hash algorithm: SHA-256 over the exact bytes of the artwork master
  file (digital) or canonical documentation bundle (physical), and over
  the exact legal-terms document. Record the algorithm alongside the
  terms so verification stays reproducible.

See `examples/metadata.example.json`.

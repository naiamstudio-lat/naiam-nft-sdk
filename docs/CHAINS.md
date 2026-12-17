# Chain adapters (testnets)

Configuration lives in `src/chains.ts`. Values below were checked
against official documentation on 2026-12-17.

## Base Sepolia

| Field | Value |
| --- | --- |
| Chain ID | `84532` |
| Public RPC | `https://sepolia.base.org` (rate-limited, best-effort; not for production) |
| Explorer | `https://sepolia.basescan.org` |
| Native currency | ETH (testnet) |
| Seaport 1.6 | `0x0000000000000068F116a894984e2DB1123eB395` |
| Reservoir API | `https://api-base-sepolia.reservoir.tools` |

Sources: Base docs, "Connect to Base"
(https://docs.base.org/get-started/connect-to-base) for chain ID, RPC
and explorer; Seaport repo `docs/Deployments.md`
(https://github.com/ProjectOpenSea/seaport/blob/main/docs/Deployments.md)
for the canonical Seaport 1.6 address and its presence on Base Sepolia;
Reservoir docs, "Supported Chains"
(https://nft.reservoir.tools/reference/supported-chains) for the API
base URL.

## Avalanche Fuji (C-Chain)

| Field | Value |
| --- | --- |
| Chain ID | `43113` |
| Public RPC | `https://api.avax-test.network/ext/bc/C/rpc` |
| Explorer | `https://explorer-test.avax.network/c-chain` |
| Native currency | AVAX (testnet) |
| Seaport 1.6 | `0x0000000000000068F116a894984e2DB1123eB395` |
| Reservoir API | **PLACEHOLDER (`null`)** — not listed |

Sources: Avalanche docs, "Primary Network"
(https://docs.avax.network/docs/primary-network) for chain ID, RPC and
explorer; Seaport `docs/Deployments.md` (above) for Seaport 1.6 on
Avalanche Fuji.

Reservoir note: Reservoir is an API/router layer over marketplace
protocols (including Seaport), not a single settlement contract, so
there is no "Reservoir contract address" to configure. Its
supported-chains page lists a Base Sepolia API and an Avalanche
*mainnet* API (`https://api-avalanche.reservoir.tools`), but no
Avalanche Fuji API. The Fuji entry is therefore an explicit `null`
placeholder in `src/chains.ts` rather than an invented URL; on Fuji,
integrate against Seaport directly or re-check Reservoir's docs before
use.

## Deployment status

Nothing in this repo has been deployed to either testnet yet.
`scripts/deploy-testnet.ts` deploys only the ownerless
`CollectionFactory` and refuses to run without an allowlisted testnet,
`CONFIRM_TESTNET_DEPLOY=YES`, and a testnet-only key from the
environment. No mainnet network is configured.

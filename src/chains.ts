/**
 * Chain adapters for the two target testnets.
 *
 * Sources (checked 2026-12-17; see docs/CHAINS.md for citations):
 * - Base Sepolia network params: official Base docs
 *   (https://docs.base.org/get-started/connect-to-base)
 * - Avalanche Fuji network params: official Avalanche docs
 *   (https://docs.avax.network/docs/primary-network)
 * - Seaport 1.6 canonical address + presence on both testnets: official
 *   Seaport repo (https://github.com/ProjectOpenSea/seaport/blob/main/docs/Deployments.md)
 * - Reservoir API base URLs: Reservoir docs "Supported Chains"
 *   (https://nft.reservoir.tools/reference/supported-chains). Reservoir is
 *   an API/router layer over marketplace protocols (incl. Seaport), not a
 *   single settlement contract, so there is no "Reservoir contract
 *   address" to configure. Its supported-chains page lists a Base Sepolia
 *   API but no Avalanche Fuji API, so Fuji is a marked placeholder.
 */

export interface ChainAdapter {
  key: "baseSepolia" | "avalancheFuji";
  name: string;
  chainId: number;
  /** Public RPC. Rate-limited / best-effort; use a provider RPC in prod. */
  rpcUrl: string;
  explorerUrl: string;
  nativeCurrency: { name: string; symbol: string; decimals: 18 };
  /** Deployed ownerless CollectionFactory on this testnet, or null. */
  factoryAddress: `0x${string}` | null;
  marketplace: {
    /** Seaport 1.6 canonical cross-chain address (verified, see above). */
    seaport16: `0x${string}`;
    /**
     * Reservoir hosted API base URL, or null when Reservoir does not list
     * this chain (placeholder — do not invent a URL).
     */
    reservoirApiBaseUrl: string | null;
  };
}

export const SEAPORT_1_6_ADDRESS =
  "0x0000000000000068F116a894984e2DB1123eB395" as const;

export const baseSepolia: ChainAdapter = {
  key: "baseSepolia",
  name: "Base Sepolia",
  chainId: 84532,
  rpcUrl: "https://sepolia.base.org",
  explorerUrl: "https://sepolia.basescan.org",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  // Deployed 2026-12-17, source-verified on Blockscout (same address as
  // Fuji: same deployer, same nonce).
  factoryAddress: "0xc0a619F595D0F7b45AE66e208Af18DAE6790Ea1B",
  marketplace: {
    seaport16: SEAPORT_1_6_ADDRESS,
    reservoirApiBaseUrl: "https://api-base-sepolia.reservoir.tools",
  },
};

export const avalancheFuji: ChainAdapter = {
  key: "avalancheFuji",
  name: "Avalanche Fuji C-Chain",
  chainId: 43113,
  rpcUrl: "https://api.avax-test.network/ext/bc/C/rpc",
  explorerUrl: "https://explorer-test.avax.network/c-chain",
  nativeCurrency: { name: "Avalanche", symbol: "AVAX", decimals: 18 },
  // Deployed 2026-12-17, source-verified on Snowtrace.
  factoryAddress: "0xc0a619F595D0F7b45AE66e208Af18DAE6790Ea1B",
  marketplace: {
    seaport16: SEAPORT_1_6_ADDRESS,
    // PLACEHOLDER: Reservoir's supported-chains docs list Avalanche
    // mainnet (api-avalanche.reservoir.tools) but no Fuji testnet API.
    reservoirApiBaseUrl: null,
  },
};

export const TESTNETS: Record<ChainAdapter["key"], ChainAdapter> = {
  baseSepolia,
  avalancheFuji,
};

/**
 * Vanguardiart royalty configuration.
 *
 * 700 bps (7%) total creator earnings to the splitter, split 6:1, i.e.
 * 6% of the sale price to the artist + 1% to the platform. Once a
 * collection is deployed, these values are immutable for that collection.
 */
export const RECOMMENDED_ROYALTY = {
  status: "confirmed" as const,
  royaltyBps: 700,
  artistWeight: 6,
  platformWeight: 1,
};

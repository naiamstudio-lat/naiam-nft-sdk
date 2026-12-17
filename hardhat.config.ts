import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import { TESTNETS } from "./src/chains";

// Testnet deployer key is read from the environment only, never committed.
// Local tests/simulations need no key and touch no network.
const deployerKey = process.env.TESTNET_DEPLOYER_PRIVATE_KEY;

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.26",
    settings: {
      optimizer: { enabled: true, runs: 200 },
      evmVersion: "cancun",
    },
  },
  networks: {
    hardhat: {},
    baseSepolia: {
      url: process.env.BASE_SEPOLIA_RPC_URL ?? TESTNETS.baseSepolia.rpcUrl,
      chainId: TESTNETS.baseSepolia.chainId,
      accounts: deployerKey ? [deployerKey] : [],
    },
    avalancheFuji: {
      url: process.env.AVALANCHE_FUJI_RPC_URL ?? TESTNETS.avalancheFuji.rpcUrl,
      chainId: TESTNETS.avalancheFuji.chainId,
      accounts: deployerKey ? [deployerKey] : [],
    },
  },
  etherscan: {
    // Snowtrace (Routescan) needs no API key for verification; a
    // placeholder satisfies the plugin. Base Sepolia uses Basescan and
    // requires a real key via BASESCAN_API_KEY when verifying there.
    apiKey: {
      avalancheFuji: "snowtrace-no-key-required",
      baseSepolia: process.env.BASESCAN_API_KEY ?? "",
    },
    customChains: [
      {
        network: "avalancheFuji",
        chainId: TESTNETS.avalancheFuji.chainId,
        urls: {
          apiURL: "https://api-testnet.snowtrace.io/api",
          browserURL: "https://testnet.snowtrace.io",
        },
      },
    ],
  },
};

export default config;

require("dotenv").config();
require("@nomicfoundation/hardhat-ethers");
require("@nomicfoundation/hardhat-chai-matchers");

const ganache = {
  url: process.env.GANACHE_RPC_URL || "http://127.0.0.1:7545",
  // Ganache Desktop unlocks accounts via JSON-RPC; private keys are not needed in code.
  ...(process.env.GANACHE_CHAIN_ID
    ? { chainId: Number(process.env.GANACHE_CHAIN_ID) }
    : {}),
  ...(process.env.GANACHE_PRIVATE_KEY
    ? { accounts: [process.env.GANACHE_PRIVATE_KEY] }
    : {})
};

module.exports = {
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: { enabled: true, runs: 200 },
      // Ganache Desktop often runs the MERGE fork, so avoid newer opcodes.
      evmVersion: "paris"
    }
  },
  networks: { ganache },
  mocha: { timeout: 40000 }
};

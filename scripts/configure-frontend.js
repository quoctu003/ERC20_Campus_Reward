const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  if (hre.network.name !== "ganache") throw new Error("Use the ganache network.");
  const { ethers } = hre;
  if (!process.env.CAMPUS_TOKEN_ADDRESS || !process.env.REWARD_STORE_ADDRESS) {
    throw new Error("Set CAMPUS_TOKEN_ADDRESS and REWARD_STORE_ADDRESS before exporting the frontend configuration.");
  }
  const tokenAddress = ethers.getAddress(process.env.CAMPUS_TOKEN_ADDRESS || "");
  const storeAddress = ethers.getAddress(process.env.REWARD_STORE_ADDRESS || "");
  const [tokenCode, storeCode] = await Promise.all([
    ethers.provider.getCode(tokenAddress), ethers.provider.getCode(storeAddress)
  ]);
  if (tokenCode === "0x" || storeCode === "0x") throw new Error("Contract code is missing on the selected network.");
  const token = await ethers.getContractAt("CampusToken", tokenAddress);
  const store = await ethers.getContractAt("RewardStore", storeAddress);
  if ((await store.token()).toLowerCase() !== tokenAddress.toLowerCase()) {
    throw new Error("RewardStore is linked to a different token.");
  }
  if ((await token.symbol()) !== "CRT" || (await token.decimals()) !== 18n ||
      (await token.cap()) !== ethers.parseEther("1000000")) {
    throw new Error("The token does not match the Campus Rewards configuration.");
  }
  // This read-only export needs no private keys or unlocked accounts.
  const admin = ethers.getAddress(process.env.CAMPUS_ADMIN_ADDRESS ||
    (await ethers.provider.send("eth_accounts", []))[0] || "");
  if (!(await token.hasRole(await token.DEFAULT_ADMIN_ROLE(), admin)) ||
      !(await store.hasRole(await store.DEFAULT_ADMIN_ROLE(), admin))) {
    throw new Error("Set CAMPUS_ADMIN_ADDRESS to an account with the admin role on both contracts.");
  }
  const deployBlock = Number(process.env.CAMPUS_DEPLOY_BLOCK || 0);
  const latest = await ethers.provider.getBlockNumber();
  if (!Number.isSafeInteger(deployBlock) || deployBlock < 0 || deployBlock > latest) {
    throw new Error("CAMPUS_DEPLOY_BLOCK must be a valid existing block number (or 0).");
  }
  const deployment = {
    chainId: Number((await ethers.provider.getNetwork()).chainId),
    tokenAddress, storeAddress, admin, deployBlock,
    rpcUrl: hre.network.config.url, createdAt: new Date().toISOString()
  };
  const folder = path.resolve(__dirname, "../frontend");
  fs.mkdirSync(path.join(folder, "abi"), { recursive: true });
  const configFile = path.join(folder, "deployment.json");
  if (fs.existsSync(configFile)) fs.copyFileSync(configFile, path.join(folder, "deployment.previous.json"));
  for (const name of ["CampusToken", "RewardStore"]) {
    const artifact = await hre.artifacts.readArtifact(name);
    fs.writeFileSync(path.join(folder, "abi", `${name}.json`), JSON.stringify(artifact.abi, null, 2) + "\n");
  }
  fs.writeFileSync(configFile, JSON.stringify(deployment, null, 2) + "\n");
  console.log("Validated contracts and updated frontend/deployment.json. Reload the website.");
}
main().catch(error => { console.error(error); process.exitCode = 1; });

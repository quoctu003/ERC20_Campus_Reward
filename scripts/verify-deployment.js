const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  if (hre.network.name !== "ganache") throw new Error("Use the ganache network.");
  const d = require("../frontend/deployment.json");
  const { ethers } = hre;
  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  if (chainId !== d.chainId) throw new Error("Frontend chain ID does not match Ganache.");
  for (const address of [d.tokenAddress, d.storeAddress]) {
    if ((await ethers.provider.getCode(address)) === "0x") {
      throw new Error("Deployment not found on this Ganache workspace. Open the original workspace, or run npm run deploy:ganache to create a new demo and refresh the frontend addresses.");
    }
  }
  const token = await ethers.getContractAt("CampusToken", d.tokenAddress);
  const store = await ethers.getContractAt("RewardStore", d.storeAddress);
  if ((await store.token()).toLowerCase() !== d.tokenAddress.toLowerCase()) throw new Error("Token/store mismatch.");
  if ((await token.cap()) !== ethers.parseEther("1000000")) throw new Error("Incorrect supply cap.");
  if (!(await token.hasRole(await token.REWARDER_ROLE(), d.admin)) ||
      !(await store.hasRole(await store.STORE_MANAGER_ROLE(), d.admin))) throw new Error("Admin roles missing.");
  const items = [];
  for (let id = 1; id < Number(await store.nextItemId()); id++) {
    const item = await store.items(id);
    items.push({ id, name: item.name, priceCRT: ethers.formatEther(item.price), stock: item.stock.toString(), active: item.active });
  }
  const transactions = [];
  // Find the two creation receipts in the deployment's first two blocks.
  for (let block = d.deployBlock; block <= d.deployBlock + 1; block++) {
    const data = await ethers.provider.getBlock(block);
    for (const hash of data?.transactions || []) {
      const receipt = await ethers.provider.getTransactionReceipt(hash);
      if ([d.tokenAddress.toLowerCase(), d.storeAddress.toLowerCase()].includes(receipt.contractAddress?.toLowerCase())) {
        transactions.push({ hash, contractAddress: receipt.contractAddress, blockNumber: block, gasUsed: receipt.gasUsed.toString(), status: receipt.status });
      }
    }
  }
  const accounts = [];
  for (const [index, signer] of (await ethers.getSigners()).slice(0, 3).entries()) {
    accounts.push({
      ganacheIndex: index,
      address: signer.address,
      balanceCRT: ethers.formatEther(await token.balanceOf(signer.address)),
      isRewarder: await token.hasRole(await token.REWARDER_ROLE(), signer.address)
    });
  }
  const result = {
    verifiedAt: new Date().toISOString(), network: hre.network.name, chainId,
    client: await ethers.provider.send("web3_clientVersion", []),
    ...d, tokenName: await token.name(), symbol: await token.symbol(),
    capCRT: ethers.formatEther(await token.cap()), totalSupplyCRT: ethers.formatEther(await token.totalSupply()),
    tokenPaused: await token.paused(), storePaused: await store.paused(),
    accounts, storeBalanceCRT: ethers.formatEther(await token.balanceOf(d.storeAddress)),
    items, deploymentTransactions: transactions
  };
  const file = path.resolve(__dirname, "../results/deployment-verification.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(result, null, 2) + "\n");
  console.log(`Verified ${result.tokenName}, both admin roles and ${items.length} catalog items on Ganache chain ${chainId}.`);
  console.log("Evidence:", file);
  console.table(accounts);
  console.log(`Total supply: ${result.totalSupplyCRT} CRT; token paused: ${result.tokenPaused}; store paused: ${result.storePaused}.`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });

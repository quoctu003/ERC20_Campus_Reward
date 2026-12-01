const hre = require("hardhat");
const fs = require("fs");
const path = require("path");
const { ethers, artifacts, network } = hre;

async function main() {
  if (network.name !== "ganache") {
    throw new Error("Use --network ganache (required by the course).");
  }
  const [admin] = await ethers.getSigners();
  if (!admin) throw new Error("No unlocked Ganache accounts. Start Ganache Desktop.");
  const net = await ethers.provider.getNetwork();
  const chainId = Number(net.chainId);
  const balance = await ethers.provider.getBalance(admin.address);
  console.log(
    `Ganache Chain ID: ${chainId}; Admin: ${admin.address}; ETH: ${ethers.formatEther(balance)}`,
  );

  const token = await ethers.deployContract("CampusToken", [admin.address]);
  await token.waitForDeployment();
  const tokenAddress = await token.getAddress();
  const tokenReceipt = await ethers.provider.getTransactionReceipt(
    token.deploymentTransaction().hash,
  );
  console.log("CampusToken:", tokenAddress);

  const store = await ethers.deployContract("RewardStore", [tokenAddress, admin.address]);
  await store.waitForDeployment();
  const storeAddress = await store.getAddress();
  const storeReceipt = await ethers.provider.getTransactionReceipt(
    store.deploymentTransaction().hash,
  );
  console.log("RewardStore:", storeAddress);

  const catalog = [
    ["Notebook", "10", 30],
    ["Canteen Voucher", "25", 20],
    ["Campus Mug", "45", 12],
    ["University T-shirt", "100", 8],
  ];
  for (const [name, price, stock] of catalog) {
    const receipt = await (await store.addItem(name, ethers.parseUnits(price, 18), stock)).wait();
    console.log(`Catalog: ${name} = ${price} CRT; stock=${stock}; gas=${receipt.gasUsed}`);
  }

  const dir = path.join(__dirname, "..", "frontend");
  fs.mkdirSync(path.join(dir, "abi"), { recursive: true });
  for (const contractName of ["CampusToken", "RewardStore"]) {
    const artifact = await artifacts.readArtifact(contractName);
    fs.writeFileSync(
      path.join(dir, "abi", `${contractName}.json`),
      JSON.stringify(artifact.abi, null, 2) + "\n",
    );
  }

  const deployment = {
    chainId,
    tokenAddress,
    storeAddress,
    admin: admin.address,
    deployBlock: Math.min(tokenReceipt.blockNumber, storeReceipt.blockNumber),
    rpcUrl: process.env.GANACHE_RPC_URL || "http://127.0.0.1:7545",
    createdAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(dir, "deployment.json"), JSON.stringify(deployment, null, 2) + "\n");
  console.log("Frontend configuration written to frontend/deployment.json and frontend/abi/*.json");
  console.log(
    "Token gas:",
    tokenReceipt.gasUsed.toString(),
    "/ Store gas:",
    storeReceipt.gasUsed.toString(),
  );
  console.log("NEXT: npm run verify:ganache, then npm start");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

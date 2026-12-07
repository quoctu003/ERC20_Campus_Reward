const hre = require("hardhat");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { ethers, artifacts } = hre;
const root = path.resolve(__dirname, "..");
const sha256 = (file) =>
  crypto
    .createHash("sha256")
    .update(fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n"), "utf8")
    .digest("hex");

async function matchRuntime(name, address, block) {
  const fq = `contracts/${name}.sol:${name}`;
  const build = await artifacts.getBuildInfo(fq);
  if (!build) throw new Error("Compile the contracts before verification.");
  const compiled = build.output.contracts[`contracts/${name}.sol`][name].evm.deployedBytecode;
  const actual = await ethers.provider.getCode(address, block);
  if (actual === "0x")
    throw new Error(
      `${name} is missing. Open the original saved Ganache workspace before considering a new deployment.`,
    );
  const mask = (hex) => {
    const bytes = Buffer.from(hex.replace(/^0x/, ""), "hex");
    for (const refs of Object.values(compiled.immutableReferences || {}))
      for (const { start, length } of refs) bytes.fill(0, start, start + length);
    return bytes.toString("hex");
  };
  if (mask(actual) !== mask(compiled.object))
    throw new Error(`${name} runtime differs from the current compiled source.`);
  return {
    contract: name,
    address,
    matchesCompiledRuntime: true,
    codeHash: ethers.keccak256(actual),
    immutableValuesCheckedThroughGettersAndConstructor: true,
  };
}

async function creationReceipt(name, address, args, latest) {
  // Locate the first block containing code; deployment blocks need not be consecutive.
  let low = 0,
    high = latest;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if ((await ethers.provider.getCode(address, mid)) === "0x") low = mid + 1;
    else high = mid;
  }
  const block = await ethers.provider.getBlock(low);
  const factory = await ethers.getContractFactory(name);
  const expected = (await factory.getDeployTransaction(...args)).data.toLowerCase();
  for (const hash of block.transactions) {
    const receipt = await ethers.provider.getTransactionReceipt(hash);
    if (receipt.contractAddress?.toLowerCase() !== address.toLowerCase()) continue;
    const tx = await ethers.provider.getTransaction(hash);
    if (receipt.status !== 1 || tx.data.toLowerCase() !== expected)
      throw new Error(
        `${name} constructor or creation bytecode does not match the recorded deployment.`,
      );
    return {
      contract: name,
      hash,
      contractAddress: receipt.contractAddress,
      blockNumber: low,
      gasUsed: receipt.gasUsed.toString(),
      status: receipt.status,
      constructorMatches: true,
    };
  }
  throw new Error(
    `Creation receipt not found for ${name}. This verifier expects a direct Hardhat or Remix deployment.`,
  );
}

async function main() {
  if (hre.network.name !== "ganache") throw new Error("Use the ganache network.");
  const d = JSON.parse(fs.readFileSync(path.join(root, "frontend/deployment.json"), "utf8"));
  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  if (chainId !== d.chainId) throw new Error("Frontend Chain ID does not match Ganache.");
  const client = await ethers.provider.send("web3_clientVersion", []);
  if (!/ganache/i.test(client)) throw new Error("This evidence must be collected from Ganache.");
  const blockNumber = await ethers.provider.getBlockNumber();
  const opts = { blockTag: blockNumber };
  const token = await ethers.getContractAt("CampusToken", d.tokenAddress);
  const store = await ethers.getContractAt("RewardStore", d.storeAddress);
  const runtimeChecks = await Promise.all([
    matchRuntime("CampusToken", d.tokenAddress, blockNumber),
    matchRuntime("RewardStore", d.storeAddress, blockNumber),
  ]);
  if ((await store.token(opts)).toLowerCase() !== d.tokenAddress.toLowerCase())
    throw new Error("Token/store linkage mismatch.");
  if (
    (await token.name(opts)) !== "Campus Reward Token" ||
    (await token.symbol(opts)) !== "CRT" ||
    (await token.decimals(opts)) !== 18n ||
    (await token.cap(opts)) !== ethers.parseEther("1000000")
  )
    throw new Error("Incorrect ERC-20 configuration.");
  const roleChecks = [];
  for (const [name, contract, roles] of [
    ["CampusToken", token, ["DEFAULT_ADMIN_ROLE", "REWARDER_ROLE", "PAUSER_ROLE"]],
    ["RewardStore", store, ["DEFAULT_ADMIN_ROLE", "STORE_MANAGER_ROLE", "PAUSER_ROLE"]],
  ]) {
    for (const role of roles) {
      const granted = await contract.hasRole(await contract[role](), d.admin, opts);
      if (!granted) throw new Error(`Recorded admin is missing ${name}.${role}.`);
      roleChecks.push({ contract: name, role, account: d.admin, granted });
    }
  }
  const items = [];
  for (let id = 1; id < Number(await store.nextItemId(opts)); id++) {
    const item = await store.items(id, opts);
    items.push({
      id,
      name: item.name,
      priceCRT: ethers.formatEther(item.price),
      stock: item.stock.toString(),
      active: item.active,
    });
  }
  const deploymentTransactions = await Promise.all([
    creationReceipt("CampusToken", d.tokenAddress, [d.admin], blockNumber),
    creationReceipt("RewardStore", d.storeAddress, [d.tokenAddress, d.admin], blockNumber),
  ]);
  if (d.deployBlock > Math.min(...deploymentTransactions.map((tx) => tx.blockNumber)))
    throw new Error("The frontend event start block skips a deployment transaction.");
  const accounts = [];
  for (const [index, address] of (await ethers.provider.send("eth_accounts", []))
    .slice(0, 3)
    .entries())
    accounts.push({
      ganacheIndex: index,
      address: ethers.getAddress(address),
      balanceCRT: ethers.formatEther(await token.balanceOf(address, opts)),
      isRewarder: await token.hasRole(await token.REWARDER_ROLE(), address, opts),
    });
  const result = {
    ...d,
    verifiedAt: new Date().toISOString(),
    network: hre.network.name,
    chainId,
    client,
    verifiedBlock: blockNumber,
    tokenName: await token.name(opts),
    symbol: await token.symbol(opts),
    decimals: 18,
    capCRT: ethers.formatEther(await token.cap(opts)),
    totalSupplyCRT: ethers.formatEther(await token.totalSupply(opts)),
    tokenPaused: await token.paused(opts),
    storePaused: await store.paused(opts),
    accounts,
    storeBalanceCRT: ethers.formatEther(await token.balanceOf(d.storeAddress, opts)),
    items,
    nextOrderId: (await store.nextOrderId(opts)).toString(),
    deploymentTransactions,
    runtimeChecks,
    roleChecks,
    sourceSHA256: {
      "contracts/CampusToken.sol": sha256("contracts/CampusToken.sol"),
      "contracts/RewardStore.sol": sha256("contracts/RewardStore.sol"),
    },
    note: "State fields are read at verifiedBlock. Read-only verification; no transactions submitted. Ganache resets invalidate this historical evidence.",
  };
  fs.writeFileSync(
    path.join(root, "results/deployment-verification.json"),
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(
    `Verified matching runtime, constructor receipts, six admin roles and ${items.length} items on Ganache chain ${chainId}, block ${blockNumber}.`,
  );
  console.table(accounts);
  console.log(
    `Supply ${result.totalSupplyCRT} CRT; treasury ${result.storeBalanceCRT} CRT; token paused ${result.tokenPaused}; store paused ${result.storePaused}.`,
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

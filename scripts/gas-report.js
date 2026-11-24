// For reproducible gas figures, run on a clean Hardhat local chain:
// npm run gas:local
// To measure on Ganache Desktop (creates new contracts there): npm run gas:ganache
const hre = require("hardhat");
const { ethers, network } = hre;
const fs = require("fs");
const path = require("path");
const CRT = (x) => ethers.parseUnits(String(x), 18);

async function main() {
  const [admin, studentA, studentB] = await ethers.getSigners();
  if (!studentB) throw new Error("Need at least three unlocked test accounts.");
  const rows = [];
  const measure = async (label, txPromise) => {
    const tx = await txPromise;
    const receipt = await tx.wait();
    if (receipt.status !== 1) throw new Error(`Failed: ${label}`);
    rows.push({ operation: label, gasUsed: receipt.gasUsed.toString(), txHash: tx.hash });
  };

  const token = await ethers.deployContract("CampusToken", [admin.address]);
  await token.waitForDeployment();
  const tokenReceipt = await ethers.provider.getTransactionReceipt(token.deploymentTransaction().hash);
  rows.push({ operation: "Deploy CampusToken", gasUsed: tokenReceipt.gasUsed.toString(), txHash: token.deploymentTransaction().hash });
  const store = await ethers.deployContract("RewardStore", [await token.getAddress(), admin.address]);
  await store.waitForDeployment();
  const storeReceipt = await ethers.provider.getTransactionReceipt(store.deploymentTransaction().hash);
  rows.push({ operation: "Deploy RewardStore", gasUsed: storeReceipt.gasUsed.toString(), txHash: store.deploymentTransaction().hash });
  await measure("Add item", store.addItem("Notebook", CRT(20), 10));
  await measure("Issue reward (100 CRT)", token.issueReward(studentA.address, CRT(100), "Attendance"));
  await measure("Transfer (10 CRT)", token.connect(studentA).transfer(studentB.address, CRT(10)));
  await measure("Approve store (20 CRT)", token.connect(studentA).approve(await store.getAddress(), CRT(20)));
  await measure("Redeem 1 item", store.connect(studentA).redeem(1, 1));
  await measure("Restock item", store.restockItem(1, 5));
  await measure("Update item price", store.updateItemPrice(1, CRT(25)));
  await measure("Hide item", store.setItemActive(1, false));
  await measure("Activate item", store.setItemActive(1, true));
  await measure("Withdraw revenue (20 CRT)", store.withdrawRevenue(admin.address, CRT(20)));
  await measure("Pause token", token.pause());
  await measure("Unpause token", token.unpause());
  await measure("Pause store", store.pauseStore());
  await measure("Unpause store", store.unpauseStore());

  // Two independent fixtures start with identical balances, allowance and stock.
  // Never reset or revert the user's Ganache chain to measure this comparison.
  async function fixture() {
    const t = await ethers.deployContract("CampusToken", [admin.address]);
    await t.waitForDeployment();
    const s = await ethers.deployContract("RewardStore", [await t.getAddress(), admin.address]);
    await s.waitForDeployment();
    await (await s.addItem("Notebook", CRT(20), 10)).wait();
    await (await t.issueReward(studentA.address, CRT(100), "Gas comparison")).wait();
    await (await t.connect(studentA).approve(await s.getAddress(), CRT(100))).wait();
    return { token: t, store: s };
  }
  const batch = await fixture();
  const single = await fixture();
  const batchReceipt = await (await batch.store.connect(studentA).redeem(1, 2)).wait();
  const singleReceipts = [
    await (await single.store.connect(studentA).redeem(1, 1)).wait(),
    await (await single.store.connect(studentA).redeem(1, 1)).wait()
  ];
  const separateGas = singleReceipts.reduce((sum, r) => sum + r.gasUsed, 0n);
  for (const f of [batch, single]) {
    if ((await f.store.items(1)).stock !== 8n ||
        (await f.token.balanceOf(studentA.address)) !== CRT(60) ||
        (await f.token.balanceOf(await f.store.getAddress())) !== CRT(40)) {
      throw new Error("Optimization comparison ended with incorrect balances or stock.");
    }
  }
  const optimization = {
    description: "Redeem two units of one item in one call versus two single-unit calls",
    initialState: "Each fixture: 100 CRT student balance, 100 CRT allowance, 10 units in stock, 20 CRT unit price",
    batchGas: batchReceipt.gasUsed.toString(),
    separateGas: separateGas.toString(),
    savedGas: (separateGas - batchReceipt.gasUsed).toString(),
    savedPercent: Number((Number(separateGas - batchReceipt.gasUsed) * 100 / Number(separateGas)).toFixed(2)),
    batchTransaction: batchReceipt.hash,
    separateTransactions: singleReceipts.map(r => r.hash),
    note: "Excludes deployment, reward issuance and allowance setup. Same final token balances and stock; batch emits one order, separate calls emit two."
  };

  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  const data = {
    network: network.name, chainId,
    compiler: "0.8.24", evmVersion: "paris", optimizerRuns: 200,
    collectedAt: new Date().toISOString(),
    tokenAddress: await token.getAddress(), storeAddress: await store.getAddress(),
    measurements: rows, optimization
  };
  const folder = path.resolve(__dirname, "../results");
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, "gas-report.json"), JSON.stringify(data, null, 2) + "\n");
  const markdown = [
    `# Actual transaction gas – ${network.name} (chain ${chainId})`,
    `Compiler 0.8.24, EVM paris, optimizer enabled (200 runs).`,
    `Run generated: ${data.collectedAt}`,
    "", "| Operation | gasUsed |", "|---|---:|",
    ...rows.map((r) => `| ${r.operation} | ${r.gasUsed} |`),
    "", "Gas values are collected from actual transaction receipts, not estimates.",
    "Values change with storage state, compiler and network conditions.",
    "", "## Measured Optimization", "", optimization.description, "", optimization.initialState, "",
    `- One redeem(1, 2): ${optimization.batchGas} gas.`,
    `- Two redeem(1, 1) calls: ${optimization.separateGas} gas in total.`,
    `- Saved: ${optimization.savedGas} gas (${optimization.savedPercent}%).`,
    "", optimization.note, "",
    "Transaction hashes and measurement contract addresses are preserved in gas-report.json.",
    "These are independent measurement contracts; frontend/deployment.json is unchanged."
  ].join("\n") + "\n";
  fs.writeFileSync(path.join(folder, "gas-report.md"), markdown);
  console.table(rows.map(({ operation, gasUsed }) => ({ operation, gasUsed })));
  console.log("Saved:", path.join(folder, "gas-report.json"));
  console.log("Include measured values in the report only after running this script.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });

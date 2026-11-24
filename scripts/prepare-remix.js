const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const source = await hre.run("flatten:get-flattened-sources", {
    files: ["contracts/CampusToken.sol", "contracts/RewardStore.sol"]
  });
  const folder = path.resolve(__dirname, "../remix");
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, "CampusRewards.sol"), source, "utf8");
  for (const name of ["CampusToken", "RewardStore"]) {
    const artifact = await hre.artifacts.readArtifact(name);
    fs.writeFileSync(path.join(folder, `${name}.abi`), JSON.stringify(artifact.abi, null, 2) + "\n");
  }
  console.log("Prepared remix/CampusRewards.sol and both .abi files.");
  console.log("Compiler: 0.8.24; optimizer: enabled, 200 runs; EVM: paris.");
}
main().catch(error => { console.error(error); process.exitCode = 1; });

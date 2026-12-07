# ERC-20 Campus Rewards

**DS441 · Project 2 · Team 9**

| Team Member | Student ID |
|---|---|
| Đỗ Quốc Tú | 30219034289 |
| Nguyễn Văn Phi | 30211427959 |

An ERC-20 campus reward token and merchandise redemption DApp built on Solidity 0.8.24, OpenZeppelin 5.0.2, Hardhat, Ethers.js v6, and MetaMask on a local Ganache blockchain. Authorized university accounts issue Campus Reward Tokens (`CRT`, capped at **1,000,000 CRT**) for attendance and academic achievements, students transfer points between wallets, and `RewardStore` settles catalog purchases on-chain.

**Project Artifacts:** [Technical Report (Word)](report/Team9_ERC20_Report.docx) · [Presentation Slides (PPTX)](report/Team9_ERC20_Presentation.pptx) · [Contract Test Results](results/test-results.json) · [Gas Benchmarks](results/gas-report.json)

![Campus Rewards](results/screenshots/overview-desktop.png)

---

## Project Structure

| Path | Description |
|---|---|
| `contracts/CampusToken.sol` | Capped (`1,000,000 CRT`), pausable ERC-20 token with `AccessControl` roles and `issueReward()` |
| `contracts/RewardStore.sol` | Store catalog CRUD, atomic `redeem(itemId, quantity)`, treasury custody, and independent store pause |
| `frontend/` | Static web client (`Overview`, `Reward Store`, `Activity`, `Administration`) powered by Ethers.js v6 and MetaMask |
| `test/CampusRewards.test.js` | 30 Hardhat/Chai contract tests covering core workflows, access control, cap, pauses, and revert cases |
| `scripts/` | Deployment, read-only Ganache verification, local HTTP server, unit tests, browser checks, and gas benchmarks |
| `results/` | Recorded JSON test outputs, Ganache deployment verification, and receipt-level gas measurements |
| `report/` | 6-page technical report (`.docx`) and 10-slide presentation deck (`.pptx`) |

---

## Prerequisites & Initial Setup

- **Node.js** >= 20 (tested on Node.js 24.16.0) and **npm**
- **Ganache Desktop** (tested on v7.7.3)
- **Google Chrome** (or Chromium-based browser) with **MetaMask**

### 1. Install and compile

```powershell
git clone https://github.com/quoctu003/ERC20_Campus_Reward.git
cd ERC20_Campus_Reward
npm ci
npm run compile
```

### 2. Configure Ganache Desktop

Create and save a Ganache workspace named **`Team9_CampusReward`** with:
- **RPC Server:** `http://127.0.0.1:7545`
- **Chain ID:** `1337`
- **Automine:** Enabled

For a brand-new Ganache workspace, deploy and verify the contracts:

```powershell
npm run deploy:ganache
npm run verify:ganache
```

`deploy:ganache` deploys `CampusToken` and `RewardStore` using Ganache Account 0 as initial administrator, seeds four store items (`Notebook`, `Canteen Voucher`, `Campus Mug`, `University T-shirt`), and writes the contract addresses and ABIs into `frontend/`.

### 3. Connect MetaMask and launch the web client

1. Add a custom network in MetaMask (`http://127.0.0.1:7545`, Chain ID `1337`, currency symbol `ETH`).
2. Import Ganache **Account 0** (Administrator) and **Accounts 1 & 2** (Student wallets).
3. Start the local frontend server:

```powershell
npm start
```

Open **http://127.0.0.1:5500** and click **Connect wallet**. Local test `ETH` pays transaction gas fees, while `CRT` (18 decimals) is used for campus rewards and store redemptions.

---

## Reopening the Saved Ganache Workspace

When reopening an existing **`Team9_CampusReward`** workspace in Ganache, do **not** redeploy. Verify the existing contracts and start the web server:

```powershell
npm run verify:ganache
npm start
```

---

## Automated Tests & Gas Analysis

Run all commands from the repository root:

| Command | Description |
|---|---|
| `npm run test:report` | Runs 30 Solidity smart contract tests on Hardhat and updates `results/test-results.json` |
| `npm run test:ui` | Runs 7 exact-precision `BigInt` and purchase validation unit tests (`scripts/frontend.test.cjs`) |
| `npm run test:browser` | Runs 15 headless Chromium end-to-end UI checks on an isolated local chain |
| `npm run verify:ganache` | Verifies runtime bytecode, creation receipts, roles, and ledger state on Ganache (`results/deployment-verification.json`) |
| `npm run gas:ganache` | Measures actual `receipt.gasUsed` on isolated Ganache contract fixtures (`results/gas-report.json`) |

In our recorded Ganache benchmark, batching two units in a single `redeem(1, 2)` call consumed **87,741 gas** compared with **158,382 gas** across two separate `redeem(1, 1)` transactions, saving **70,641 gas (44.6%)** while reaching identical final balances and stock.

---

## Troubleshooting

| Symptom | Resolution |
|---|---|
| `Ganache unavailable` or missing contract code | Open the saved `Team9_CampusReward` workspace in Ganache Desktop and confirm RPC `127.0.0.1:7545` (Chain ID `1337`). |
| Admin forms are disabled | Switch MetaMask to Ganache Account 0 (which holds `REWARDER_ROLE`, `STORE_MANAGER_ROLE`, and `PAUSER_ROLE`). |
| `CRT balance is too low` on Transfer | `Transfer CRT` spends the connected wallet's own balance. Use **Administration → Issue a reward** as Admin to mint new CRT, or switch MetaMask to a funded student account. |
| Approval succeeded without creating an order | Complete the second MetaMask confirmation (`Redeem`), or clear leftover allowance via **Revoke allowance** in Overview. |
| Port `5500` is already in use | Reuse the running server tab, or run `$env:PORT = '5501'; npm start` in PowerShell. |

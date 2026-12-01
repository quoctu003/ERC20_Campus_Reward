# ERC-20 Campus Rewards

DS441 · Project 2 · Team 9

| Member | Student ID |
|---|---|
| Đỗ Quốc Tú | 30219034289 |
| Nguyễn Văn Phi | 30211427959 |

A campus points system on Ganache. University administrators issue Campus Reward Tokens (CRT) for attendance and achievements. Students transfer points and spend them on listed items. Supply is capped at **1,000,000 CRT**.

[Report (PDF, 5 pages)](report/Team9_ERC20_Report.pdf) · [Word report](report/Team9_ERC20_Report.docx) · [Test results](results/test-results.json) · [Gas measurements](results/gas-report.json)

![Campus Rewards](results/screenshots/overview-desktop.png)

*Browser test screenshot; accounts and balances belong to an isolated test network.*

## Setup

Requirements: Node.js **24**, npm, Ganache Desktop, Chrome and MetaMask. Tested with Node.js 24.16.0 and Ganache 7.7.3. Python is only needed to rebuild the report.

```powershell
git clone https://github.com/quoctu003/ERC20_Campus_Reward.git
cd ERC20_Campus_Reward
npm ci
npm run compile
```

Skip cloning if you already have the project. The first installation and compiler download require internet access; frontend dependencies are served locally.

1. Create and save a Ganache workspace named **Team9_CampusReward**. Set RPC to `http://127.0.0.1:7545`, chain ID to **1337** and enable automatic mining. Chain ID and Network ID are separate settings.
2. **On a new blockchain**, deploy the contracts:

   ```powershell
   npm run deploy:ganache
   npm run verify:ganache
   ```

   Deployment uses Ganache Account 0 as administrator, lists four items and writes the addresses and ABIs to `frontend/`. Reuse the existing contracts when reopening a saved workspace.

3. Add the network to MetaMask using the RPC and chain ID above, currency **ETH**, with no block explorer. Import Ganache Accounts 0, 1 and 2: Account 0 is Admin; Accounts 1 and 2 are students. Keep private keys out of the repository.
4. Run `npm start`, open **http://127.0.0.1:5500** and select **Connect wallet**. Allow MetaMask to connect the accounts you need. The network indicator shows the RPC, chain ID and contract addresses.

CRT uses 18 decimals. Importing it into MetaMask is optional; the website reads balances directly. **ETH pays gas; CRT pays for rewards.**

## Returning to the project

Open the saved Ganache workspace, unlock the same MetaMask profile and select Ganache Local. In the project folder:

```powershell
npm run verify:ganache
npm start
```

Keep Ganache and the terminal open while using the website. If the website is already running, reuse it. Accounts remain imported in MetaMask; balances and orders remain in the saved Ganache workspace. There is no need to import keys or deploy again.

To stop, wait for pending transactions, press `Ctrl+C` in the website terminal and close Ganache normally. Resetting the workspace removes its blockchain state; Git only stores the source files.

## Contracts and application

| Component | Responsibilities |
|---|---|
| `contracts/CampusToken.sol` | ERC-20 balances, role-restricted rewards, supply cap and token pause |
| `contracts/RewardStore.sol` | Catalog, stock, redemption, treasury and store pause |
| `frontend/` | Overview, Reward store, Activity and Administration; ethers.js and MetaMask |
| `test/` and `scripts/` | Contract tests, frontend checks, deployment and local tooling |
| `results/` | Test results, deployment verification and measured gas |
| `report/` | Technical report in PDF and Word, with its build script |

The contracts use Solidity **0.8.24**, OpenZeppelin **5.0.2** and Hardhat **2.28.0**, targeting the Paris EVM. The frontend uses ethers.js **6.14.0**. Administrative changes emit events and require contract roles.

Admin issues new points through **Administration → Issue reward**. **Transfer** spends the connected wallet's existing CRT. A purchase requests approval for the current total if needed, then redeems the item. Redemption transfers CRT to the store treasury; it does not burn tokens. Unused allowance can be revoked in Overview.

Token pause blocks minting and transfers, including store payments and withdrawals; approvals remain available. Store pause blocks redemption only. Failed payments revert stock, balances and order changes together.

Attendance validation and physical collection are handled off-chain. The interface rechecks prices, but the contract has no maximum-price or deadline parameter. A price change before mining can affect payment if the remaining allowance covers it. See the report for security considerations.

## Tests and gas

Run commands from the project root:

| Command | Result |
|---|---|
| `npm run test:report` | 30 contract tests, including authorization, cap, balance, allowance, stock and pause failures |
| `npm run test:ui` | 7 tests for exact amounts, addresses, quantities and purchase validation |
| `npm run test:browser` | 15 Chromium checks for complete workflows, wallet changes, cached assets and mobile layout |
| `npm run verify:ganache` | Read-only checks of deployed code, constructor receipts, roles and current state |
| `npm run gas:ganache` | Actual receipt gas from separate measurement contracts |

Contract and browser tests use isolated Hardhat networks. Browser checks require Chrome/Chromium (or `CHROME_PATH`), a free port **18546** and an injected test wallet; they do not automate the MetaMask extension. Gas measurements use the saved Ganache network and spend test ETH without changing the application contracts.

In the recorded comparison, one `redeem(1, 2)` used **87,741 gas**, while two `redeem(1, 1)` calls used **158,382 gas**: **44.6% saved**. Both produce the same balances and stock; the batch creates one order instead of two. Setup costs are excluded. Gas varies with inputs and storage state.

The report covers design, the contract diagram, security, tests and gas analysis. To rebuild it from the results:

```powershell
python -m pip install -r report/requirements.txt
npm run report:build
```

The course also requires a **10-minute live demonstration on Ganache**.

## Troubleshooting

| Problem | Check |
|---|---|
| Network unavailable or missing contracts | Open the saved Ganache workspace and check RPC/chain ID. Deploy again only after an intentional reset. |
| Wrong account or disabled admin controls | Check the public address and MetaMask's connected-site permissions. Wallet labels do not grant roles. |
| Insufficient CRT | Select a funded student wallet, or issue a reward as Admin. ETH and total supply are not the wallet's CRT balance. |
| Approval confirmed but no order | Confirm the Redeem request, or revoke the unused allowance in Overview. |
| Old layout | Restart with `npm start` and reload. With another static server, run `npm run frontend:prepare`. |
| Port 5500 in use | Reuse the running project, or set `$env:PORT = '5501'` before `npm start`. |

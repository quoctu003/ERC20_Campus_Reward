# ERC-20 Campus Token and Reward Program

**DS441 · Project 2 · Team 9**

| Member | Student ID |
|---|---|
| Đỗ Quốc Tú | 30219034289 |
| Nguyễn Văn Phi | 30211427959 |

Administrators issue **Campus Reward Tokens (CRT)** for attendance and achievements. Students transfer CRT and redeem listed items. The token has a **1,000,000 CRT cap**, with separate token and store pause controls.

**Submission:** [Five-page report (PDF)](report/Team9_ERC20_Report.pdf) · [Editable Word report](report/Team9_ERC20_Report.docx) · [Contract test results](results/test-results.json) · [Gas measurements](results/gas-report.json)

![Campus Rewards overview](results/screenshots/overview-desktop.png)

*Screenshot from the isolated browser test fixture; its accounts and balances differ from the saved Ganache workspace.*

## Assignment coverage

| Requirement | Implementation |
|---|---|
| Solidity 0.8.x and Ganache deployment | Solidity 0.8.24, Hardhat 2.28.0, [deployment script](scripts/deploy.js) |
| ERC-20 reward issuance and transfers | [CampusToken.sol](contracts/CampusToken.sol), OpenZeppelin 5.0.2 |
| Listed items and redemption | [RewardStore.sol](contracts/RewardStore.sol), ERC-20 allowance and payment |
| Supply cap, pause, access control and events | ERC20Capped, ERC20Pausable, AccessControl; reward, inventory, order and treasury events |
| Main tests and at least three failure cases | **30 passing contract tests**, including authorization, cap overflow, insufficient funds/allowance, stock, pause and rollback |
| Web frontend and MetaMask | HTML/CSS/JavaScript, ethers.js 6.14.0, wallet-signed writes to Ganache |
| Gas analysis and optimization | Actual transaction receipts; quantity batching saves **44.6%** in the recorded comparison |
| Source, setup and 4–6-page report | This repository, instructions below and the five-page report |

The course also requires a **10-minute live demonstration on Ganache**. The application provides all required operations; no presentation guide is embedded in the website.

## First-time setup

The verified environment uses Node.js **24.16.0**, npm, Ganache Desktop **7.7.3**, Chrome and MetaMask. Python is only needed to rebuild the report.

If you already have this project, open its folder. Otherwise:

```powershell
git clone https://github.com/quoctu003/ERC20_Campus_Reward.git
cd ERC20_Campus_Reward
```

Install dependencies and compile:

```powershell
npm ci
npm run compile
```

Initial package installation and compiler download require internet access. The website serves its ethers.js bundle locally. Asset versions prevent old cached CSS or JavaScript from being mixed with a newer page; `npm start` refreshes these versions automatically.

1. In Ganache, create and save workspace **Team9_CampusReward**. Use RPC `http://127.0.0.1:7545`, chain ID **1337** and automatic mining. Chain ID can differ from Ganache's Network ID.
2. **For a new blockchain only**, deploy and verify:

   ```powershell
   npm run deploy:ganache
   npm run verify:ganache
   ```

   Deployment uses unlocked Ganache Account 0, creates both contracts and four items, then writes `frontend/deployment.json` and the ABIs. For an existing workspace, run verification and reuse the contracts; redeployment creates new addresses.

3. Add **Ganache Local** to MetaMask: RPC above, actual chain ID, currency **ETH**, no explorer URL. Import Ganache Accounts 0, 1 and 2 once. A0 is the initial administrator; A1/A2 are students. Match their public addresses with Ganache. Keep test keys and recovery phrases out of the repository and screenshots.
4. Start the website:

   ```powershell
   npm start
   ```

5. Open **http://127.0.0.1:5500** and click **Connect wallet**. Permit the desired accounts in MetaMask. The app refreshes roles and balances when the selected account changes. Click the network indicator to inspect chain ID, RPC, contract addresses and initial administrator.

Optionally import CRT into MetaMask with the **CampusToken** address, symbol `CRT` and decimals `18`. The website shows balances without this import. Test ETH pays gas; CRT pays for items.

| Initial item | Price | Stock |
|---|---:|---:|
| Notebook | 10 CRT | 30 |
| Canteen Voucher | 25 CRT | 20 |
| Campus Mug | 45 CRT | 12 |
| University T-shirt | 100 CRT | 8 |

## Reopen an existing workspace

Open **Team9_CampusReward** in Ganache, unlock the same MetaMask browser profile and select Ganache Local. From the project folder:

```powershell
npm run verify:ganache
npm start
```

Open `http://127.0.0.1:5500`. Keep Ganache and the website terminal running. If port 5500 already serves this project, reuse it. Imported accounts persist in the same MetaMask profile; do not reimport keys or redeploy just to resume. Account balances, stock and orders continue from the saved blockchain.

To stop, wait for confirmations, press `Ctrl+C` in the website terminal and close Ganache normally. Do not reset or delete the saved workspace. Cloning the source repository does not copy the Ganache blockchain.

## Application

| Screen | Functions |
|---|---|
| Overview | Balance, supply/cap, test ETH, transfers and allowance revocation |
| Reward store | Search, availability filter, quantities, order review, approval and redemption |
| Activity | Events, transaction receipts, actual gas, JSON export and older history |
| Administration | Issue rewards, manage inventory and prices, withdraw treasury, pause/resume |

When allowance is insufficient, a purchase asks for **Approve** of the exact current total, then **Redeem**. Existing sufficient allowance is reused. Cancelling after approval leaves that allowance until spent or revoked. Redemption moves CRT to the store treasury; it does not burn tokens.

Token pause blocks minting and transfers, including redemption payment and treasury withdrawals; approvals remain available. Store pause blocks redemption only. Solidity enforces roles independently of the interface. Failed payments revert stock, order IDs and balances together.

Rewarders are trusted to validate attendance and avoid duplicate rewards; physical collection is off-chain. The interface rechecks prices, but `redeem` has no maximum-price or deadline argument, so an execution price can change before mining, subject to balance and allowance. Full design, events and security considerations are in the report.

## Tests and measured evidence

```powershell
npm run test:report
npm run test:ui
npm run test:browser
npm run gas:ganache
npm run verify:ganache
```

| Command | Evidence and scope |
|---|---|
| `test:report` | [30 contract tests](results/test-results.json) on an isolated Hardhat chain |
| `test:ui` | [7 exact-value and input tests](results/frontend-tests.json) |
| `test:browser` | [15 Chromium checks](results/frontend-tests.json), including stale browser cache, wallet changes and mobile layout; isolated chain on port 18546 |
| `gas:ganache` | [Receipt gas and transaction hashes](results/gas-report.json) from independent measurement contracts |
| `verify:ganache` | [Read-only verification](results/deployment-verification.json): runtime, constructor receipts, token linkage, initial roles and block-consistent state |

Browser checks require Chrome/Chromium (or `CHROME_PATH`) and use a separate profile with an injected EIP-1193 test wallet. They do not automate the MetaMask extension or use your wallet profile. Measurements advance Ganache blocks and spend test ETH without changing the application’s contract addresses or state.

The controlled optimization compares `redeem(1, 2)` (**87,741 gas**) with two `redeem(1, 1)` calls (**158,382 gas**): **70,641 gas saved (44.6%)**. Setup costs are excluded. Final balances and stock match; one batch creates one order rather than two. Gas depends on inputs and storage state.

## Report

PDF and Word share the same source and measured data. To rebuild after refreshing evidence:

```powershell
python -m pip install -r report/requirements.txt
npm run report:build
```

The generator uses Arial (Windows) or DejaVu Sans (Linux), checks source hashes and enforces the planned five-page PDF within the assignment's 4–6-page limit. Close the Word file before replacing it if Windows has locked it. Using the committed report does not require Python.

## Troubleshooting

| Symptom | Action |
|---|---|
| Huge icons or old layout | Open `http://127.0.0.1:5500/?refresh=1`. With another static server, run `npm run frontend:prepare` after changing frontend files. |
| Ganache unavailable / wrong chain | Open the saved workspace; verify RPC and Chain ID; select Ganache Local in MetaMask. |
| Contract code missing | Check the workspace first. Only after a deliberate chain reset, deploy again and update MetaMask's CRT address. |
| Admin controls disabled | Select the authorized Ganache account. A wallet name does not grant a role. |
| Account does not switch | Permit the account in MetaMask's connected-site settings and reconnect. |
| Port 5500 occupied | Reuse this project's running server, or set `$env:PORT = '5501'` before `npm start` and use that port. |
| Approval succeeded but no order | Confirm Redeem, or revoke the unused allowance in Overview. |
| Browser tests cannot launch | Set `CHROME_PATH`, allow the isolated browser process and ensure port 18546 is free. |

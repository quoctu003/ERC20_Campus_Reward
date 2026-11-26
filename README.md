# ERC-20 Campus Token and Reward Program

**DS441 — Project 2 — Team 9**

- Đỗ Quốc Tú — Student ID 30219034289
- Nguyễn Văn Phi — Student ID 30211427959

**Source repository:** [quoctu003/ERC20_Campus_Reward](https://github.com/quoctu003/ERC20_Campus_Reward)

**Submission files:** [Five-page report (PDF)](report/Team9_ERC20_Report.pdf) · [Editable report (Word)](report/Team9_ERC20_Report.docx) · [Test results](results/test-results.md) · [Gas analysis](results/gas-report.md) · [10-minute demo guide](DEMO_10_MINUTES.md)

Administrators award Campus Reward Tokens (CRT) for attendance or achievements. Students transfer CRT and redeem listed items through a reward store. This project uses Solidity 0.8.24, OpenZeppelin 5.0.2, Hardhat 2.28.0, ethers.js 6.14.0, MetaMask, and local Ganache.

## Setup and Run

Prerequisites: Node.js (22 is the project baseline), npm, Python, Ganache Desktop, and a browser with MetaMask. Internet access is needed to install packages, download the Solidity compiler, and load ethers.js from the frontend CDN.

Clone the source repository first:

```powershell
git clone https://github.com/quoctu003/ERC20_Campus_Reward.git
cd ERC20_Campus_Reward
```

1. Start Ganache at `http://127.0.0.1:7545`. Verify its **Chain ID**, which can differ from its Network ID. The current deployment uses `1337`.
2. From the project root, run:

```powershell
npm ci
npm run compile
npm run test:report
npm run deploy:ganache
npm run verify:ganache
```

The deployment script uses Ganache Account 0 as admin, deploys both contracts, creates four sample items, and writes `frontend/deployment.json` and `frontend/abi/*.json`. It uses unlocked test accounts; private keys are not required in source code.

Run deployment only when creating a new demo or after resetting Ganache. Each deployment creates new addresses and starts with zero CRT supply. The committed deployment configuration records a previous local run; it is valid only while that Ganache instance retains the contracts.

Keep the same Ganache workspace open during the demonstration. A new or reset Quickstart chain can change both accounts and contract state. Import the current Ganache accounts into MetaMask; renaming an unrelated wallet to "Admin" does not grant it permissions. `npm run verify:ganache` prints the first three current account addresses, their CRT balances, rewarder permissions, and pause status. Its saved evidence contains public addresses only.

3. In a second terminal, start the website:

```powershell
cd frontend
python -m http.server 5500
```

Open **http://127.0.0.1:5500**. On Windows, use `py` if `python` is unavailable. Use port `5501` if `5500` is occupied. Serve the page over HTTP, rather than opening the HTML file directly.

4. Add Ganache to MetaMask using the RPC URL and verified Chain ID. Import Ganache Account 0 for admin actions and Accounts 1/2 for student actions on your own computer. Click **Select Ganache**, then **Connect MetaMask**. Reconnect after switching accounts.

To customize the RPC endpoint, copy `.env.example` to `.env` and change `GANACHE_RPC_URL`. Solidity targets EVM **paris** with the optimizer enabled for **200 runs**.

Only local test ETH is used. Keep private keys and recovery phrases out of source control and screenshots.

## Requirements and Project Files

| Requirement | Implementation / evidence |
|---|---|
| ERC-20 rewards and student transfers | `contracts/CampusToken.sol`: `issueReward`, standard `transfer`, 18 decimals |
| Supply cap and pause | 1,000,000 CRT cap; authorized token and store pause/unpause |
| Listed items and redemption | `contracts/RewardStore.sol`: catalog, price, stock, allowance and `redeem(itemId, quantity)` |
| Access control | `AccessControl`: admin, rewarder, pauser, and store manager roles |
| Events for important changes | Transfer, Approval, RewardIssued, catalog/inventory events, RewardRedeemed, TreasuryWithdrawal, Paused/Unpaused, role events |
| Hardhat deployment to Ganache | `scripts/deploy.js`; `results/deployment-verification.json` |
| Main-function and failure tests | `test/CampusRewards.test.js`; `results/test-results.md`: 16 passed, zero failed |
| HTML/JS + ethers.js + MetaMask | `frontend/index.html`, `app.js`, `styles.css`, ABI and deployment configuration |
| Measured gas and optimization | `scripts/gas-report.js`; `results/gas-report.md` and `.json` |
| 4–6 page report | `report/Team9_ERC20_Report.pdf`: five pages, with design, embedded diagram, security, gas and deployed addresses; editable `.docx` included |
| Ten-minute Ganache demonstration | [DEMO_10_MINUTES.md](DEMO_10_MINUTES.md) |
| Remix support | [REMIX_GANACHE_GUIDE.md](REMIX_GANACHE_GUIDE.md); optional bundle generated with `npm run remix:prepare` |

`package-lock.json` pins dependencies for reproducible installation. `node_modules/`, `artifacts/`, `cache/`, the optional `remix/` bundle, logs, and distribution ZIPs are generated locally and are excluded from the source repository.

## Architecture and Security

```mermaid
flowchart LR
    Users[Admin / Students] --> UI[HTML + ethers.js]
    UI --> Wallet[MetaMask]
    Wallet --> RPC[Ganache RPC]
    RPC --> Token[CampusToken]
    RPC --> Store[RewardStore]
    Store -->|transferFrom after approval| Token
```

One CRT equals `10^18` base units. The website accepts normal CRT amounts, while direct contract calls use base units. Students approve the required spending allowance before redemption; the website requests approval when necessary.

Permissions are enforced in Solidity with `onlyRole`. The token uses `ERC20Capped` and `ERC20Pausable`; the store uses `SafeERC20` and `ReentrancyGuard`. Stock is updated before the external token transfer, and failed transfers revert the complete transaction. Administrators retain powerful mint, pause, inventory, and treasury permissions. Physical reward delivery is handled off-chain. This educational implementation has not been audited for production.

## Tests and Gas Evidence

```powershell
npm run test:report
npm run gas:ganache
```

`test:report` runs on an isolated Hardhat network and saves the result in `results/test-results.md`. `npm test` runs the same suite without writing a report. Failure cases include unauthorized reward issuance, cap overflow, missing allowance, invalid inputs/items, insufficient stock, paused operations, and unauthorized treasury withdrawals.

`gas:ganache` deploys independent measurement contracts and records confirmed `receipt.gasUsed` values. It does not change the frontend deployment. `gas:local` is available for in-memory measurements; both commands overwrite the gas reports, so confirm the recorded network before using the results.

The included Ganache comparison measured **87,741 gas** for one `redeem(1, 2)` call versus **158,382 gas** for two `redeem(1, 1)` calls: **44.6% saved**. Each fixture starts with identical balances, allowance, price, and stock. The batch uses one stock update and token transfer; it produces one order instead of two. Setup costs are excluded. Exact savings vary with storage state and inputs.

The Markdown gas report is the readable summary; its JSON companion preserves transaction hashes and benchmark details. Deployment evidence is in `results/deployment-verification.json`. Ganache resets erase the on-chain transactions, while the saved files remain historical evidence. Update the report after changing contracts, addresses, or measurement settings.

Before publication on November 26, 2026, all 16 automated tests were rerun successfully. The saved Ganache deployment and gas receipts describe the earlier run recorded in those files. Ganache was offline during the publication check, so those transactions could not be verified again against the local chain. Start the original Ganache workspace and run `npm run verify:ganache`, or deploy again and regenerate the evidence for a new workspace.

## Demo and Submission

Follow [DEMO_10_MINUTES.md](DEMO_10_MINUTES.md): issue 200 CRT to A1, transfer 20 CRT to A2, approve and redeem one Notebook, then show a rejection and pause/unpause. Use Remix to operate the same contracts if desired; the required deployment evidence remains from Hardhat on Ganache.

Submit this repository URL with its README, saved test and gas results, and the five-page PDF. The Word file is the editable report source. Complete the live MetaMask demo. Capture screenshots from your actual run using the checklist in the demo guide; create `screenshots/` when adding evidence.

To publish later updates to this repository:

```powershell
git add .
git commit -m "Prepare campus rewards submission"
git push -u origin main
```

The repository remote is `https://github.com/quoctu003/ERC20_Campus_Reward.git`.

## References

- [OpenZeppelin ERC-20](https://docs.openzeppelin.com/contracts/5.x/api/token/erc20)
- [OpenZeppelin Access Control](https://docs.openzeppelin.com/contracts/5.x/access-control)
- [Hardhat v2 Configuration](https://v2.hardhat.org/hardhat-runner/docs/config)
- [ethers.js v6](https://docs.ethers.org/v6/)

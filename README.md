# DS441 — Project 2: ERC-20 Campus Token and Reward Program

**Team 9** | An independent project, separate from the Room Access Permissions mini project.

**Team members**

- Đỗ Quốc Tú — 30219034289
- Nguyễn Văn Phi — 30211427959

> Educational use: run on **local Ganache** with test ETH. This project has not been audited for production. Do not deploy it to mainnet or use real wallet keys.

**Verified locally:** all 16 automated tests passed and both contracts were deployed successfully to Ganache with chain ID `1337`. The frontend runs at `http://127.0.0.1:5500`. Actual test and gas evidence is saved in `results/`, and the five-page report includes measured results. Complete the MetaMask live demonstration and publish your repository URL before submission.

For Remix IDE, follow [REMIX_GANACHE_GUIDE.md](REMIX_GANACHE_GUIDE.md). Load the existing Hardhat deployment into Remix to satisfy the assignment’s Hardhat/Truffle requirement. A complete requirement-to-evidence map is in [REQUIREMENTS_CHECKLIST.md](REQUIREMENTS_CHECKLIST.md).

## 1. Implemented Features

| Requirement | Implementation |
|---|---|
| ERC-20 token | `contracts/CampusToken.sol` — OpenZeppelin ERC20 |
| Admin reward issuance | `issueReward(student, amount, reason)` and `RewardIssued` |
| Student token transfers | Standard ERC-20 `transfer` |
| Reward redemption | `contracts/RewardStore.sol` — `redeem(itemId, quantity)` |
| Supply limit | `ERC20Capped`, `MAX_SUPPLY = 1,000,000 CRT` |
| Pause controls | `CampusToken.pause/unpause`, `RewardStore.pauseStore/unpauseStore` |
| Events | `Transfer`, `RewardIssued`, `ItemListed`, `RewardRedeemed`, and others |
| Access control | `AccessControl` roles for administration, reward issuance, and store management |
| Automated tests | `test/CampusRewards.test.js`, including multiple revert cases |
| Ganache deployment | `scripts/deploy.js`, executed through Hardhat |
| Web interface | HTML/JavaScript, ethers.js, and MetaMask in `frontend/` |
| Gas measurement | `scripts/gas-report.js`, which generates actual results in `results/` |
| Project report | `report/Team9_ERC20_Report.docx` and `.pdf`, intended for 4–6 pages |
| Ten-minute demonstration | `DEMO_10_MINUTES.md` |

## 2. Architecture

```mermaid
flowchart TD
    A[Administrator / Campus Staff] --> UI[HTML Frontend + ethers.js]
    B[Student] --> UI
    UI --> MM[MetaMask Transaction Signing]
    MM --> RPC[Local Ganache RPC]
    RPC --> TK[CampusToken ERC-20]
    RPC --> ST[RewardStore]
    ST -->|transferFrom after approval| TK
    TK -->|RewardIssued / Transfer| EV[Events]
    ST -->|RewardRedeemed| EV
```

`CampusToken` uses OpenZeppelin `ERC20`, `ERC20Capped`, `ERC20Pausable`, and `AccessControl`. `RewardStore` uses `SafeERC20`, `AccessControl`, `Pausable`, and `ReentrancyGuard`.

**Token units:** 1 CRT equals `10^18` base units. The application uses `ethers.parseUnits(amount, 18)`. Product prices are also stored in base units.

## 3. Prerequisites and Installation

- Node.js 20 or 22, npm, VS Code, Chrome, MetaMask, Ganache Desktop, and Python for the frontend server.
- Internet access on the first run to install dependencies, download the Solidity compiler, and load ethers.js from the CDN.
- Ganache RPC at `http://127.0.0.1:7545` by default. Set a different endpoint in `.env` if needed.
- Keep Ganache running after deployment. If the blockchain is reset, deploy the contracts again.

Open the project directory in VS Code, then run:

```powershell
node --version
npm --version
npm install
```

Node.js 22 is the documented baseline. The project pins Hardhat **2.28.0** and compatible ethers plugins. Deployment uses accounts unlocked by Ganache RPC, so private keys are not needed in the frontend.

### Ganache Configuration

Check Ganache's **RPC SERVER** and actual **Chain ID**. Its Network ID may differ from its Chain ID. The verified local network uses chain ID `1337`.

The default endpoint needs no `.env` file. To customize it, copy `.env.example` to `.env` and set:

```dotenv
GANACHE_RPC_URL=http://127.0.0.1:7545
```

Only set the optional `GANACHE_CHAIN_ID` after verifying it through RPC. The compiler targets EVM `paris` for compatibility with Ganache's MERGE hardfork.

## 4. Compile, Test, Deploy, and Run

Run from the repository root:

```powershell
npm run compile
npm run test:report
npm run deploy:ganache
npm run verify:ganache
```

The tests cover rewards, transfers, the supply cap, pause controls, roles, product management, allowance, redemption, inventory, and treasury withdrawals, including failure cases.

Deployment uses **Ganache Account 0** as admin. It deploys both contracts, creates **Notebook**, **Canteen Voucher**, **Campus Mug**, and **University T-shirt** items, and writes:

- `frontend/deployment.json`
- `frontend/abi/CampusToken.json`
- `frontend/abi/RewardStore.json`

Record both contract addresses and the actual chain ID for the report. Use this project's contract addresses, separate from any RoomAccess deployment.

Start the website in a second terminal:

```powershell
cd frontend
python -m http.server 5500
```

If Windows does not recognize `python`, use `py -m http.server 5500`. Open `http://127.0.0.1:5500`. If that port is occupied, use port `5501` and open the corresponding URL.

### MetaMask Setup

1. Add or select Ganache Local using the RPC URL and actual chain ID in `frontend/deployment.json`.
2. Import the local Ganache Account 0 key privately into MetaMask for admin actions. Never share keys in chat or commit them to GitHub.
3. Click **Connect MetaMask**. If the network is incorrect, click **Select Ganache**.
4. As admin, use **Issue Rewards**, **Add Item**, and the pause controls. Import Account 1 to try the student role; Account 2 can receive transfers.
5. Students use **Transfer Tokens** and **Redeem**. When the spending allowance is insufficient, approve the required CRT amount before confirming redemption.

## 5. Browser Verification Scenarios

| Step | Account | Action | Expected result |
|---|---|---|---|
| 1 | Admin A0 | Issue 200 CRT to A1 with reason “Attendance” | A1 gains 200 CRT; `RewardIssued` is emitted |
| 2 | Student A1 | Transfer 20 CRT to A2 | A1 loses 20 CRT; A2 gains 20 CRT |
| 3 | Student A1 | Redeem one Notebook | Approve if needed, then redeem; stock decreases by one |
| 4 | Admin A0 | Pause the token | Token transfers are rejected |
| 5 | Admin A0 | Resume the token | Transfers are available again |
| 6 | Student A1 | Attempt reward issuance | Rejected because the account lacks `REWARDER_ROLE` |
| 7 | Admin A0 | Attempt issuance above the 1,000,000 CRT cap | Rejected by the supply cap |
| 8 | Student A1 | Redeem without allowance or sufficient balance | Rejected |

The frontend automatically requests approval when required, so use the automated tests or a direct contract call to test insufficient allowance. Record actual browser results and screenshots in `screenshots/`.

## 6. Gas Measurement and Optimization

Measure on a fresh in-memory Hardhat network:

```powershell
npm run gas:local
```

Or measure on Ganache:

```powershell
npm run gas:ganache
```

The scripts deploy independent contracts and execute real transactions for measurement. They leave the frontend contract configuration unchanged. Run `npm run deploy:ganache` again only if a fresh demo deployment is desired.

Generated outputs:

- `results/gas-report.json` — actual transaction receipt `gasUsed` values.
- `results/gas-report.md` — the measurement table.

The current DOCX/PDF report includes actual Ganache measurements. In the recorded comparison, one two-unit redemption used 87,741 gas versus 158,382 gas for two separate calls: a saving of 44.6%. See the JSON report for setup, receipts, and limits. Update report values after rerunning measurements.

**Implemented optimization:** `redeem(itemId, quantity)` purchases multiple units of one product with a single stock update and a single `safeTransferFrom` call. This avoids a transfer and storage update for each unit. The compiler optimizer is enabled with 200 runs. Exact gas usage depends on inputs, compiler settings, and storage state.

## 7. Security and Limitations

- Contracts enforce permissions using `onlyRole`; interface visibility is not the security boundary.
- Validate balances, allowances, stock, availability, and addresses. The token enforces a supply cap.
- `SafeERC20` handles token calls, and `ReentrancyGuard` protects redemption and treasury withdrawals.
- Inventory changes occur before `transferFrom`. A failed transfer reverts the entire transaction.
- Admin and store roles have substantial authority to mint, pause, and withdraw tokens. This is a centralization risk.
- Redemption events record on-chain activity. Physical reward fulfillment and order confirmation occur off-chain.
- This is a local educational demonstration. Exclude private keys, recovery phrases, secret `.env` files, and `node_modules/` from submissions.

## 8. Deliverables and Submission

- `report/Team9_ERC20_Report.docx` — editable project report.
- `report/Team9_ERC20_Report.pdf` — PDF report.
- `report/Contract_Diagram.png` — system architecture diagram.
- `DEMO_10_MINUTES.md` — demonstration schedule and common questions.
- `screenshots/` — evidence from this ERC-20 project.
- `results/` — actual gas measurements, automated test results, deployment checks, and Remix bundle validation.
- `remix/` — a flattened Solidity bundle and ABI files. Regenerate with `npm run remix:prepare`.
- `REMIX_GANACHE_GUIDE.md` — complete Remix and MetaMask instructions.
- `REQUIREMENTS_CHECKLIST.md` — requirement coverage and remaining presentation tasks.

Measured gas, deployed addresses, and test results are included. Before submission, add the GitHub URL and screenshots or a video of your actual MetaMask demonstration.

### Publish to a New GitHub Repository

Create a new empty repository for this independent project, then run from the project root:

```powershell
git init
git add .
git commit -m "Initial ERC20 Campus Rewards project Team 9"
git branch -M main
git remote add origin https://github.com/USERNAME/ERC20-Campus-Reward-Team9.git
git push -u origin main
```

Replace `USERNAME` with your account name. Review staged files before committing.

**Submission checklist:** two Solidity contracts, scripts, test output, actual gas results, MetaMask frontend, a 4–6 page report, GitHub README, and a ten-minute demonstration.

## 9. References

- [OpenZeppelin ERC20 Contracts 5.x](https://docs.openzeppelin.com/contracts/5.x/api/token/erc20)
- [OpenZeppelin Role-Based Access Control](https://docs.openzeppelin.com/contracts/5.x/access-control)
- [Hardhat v2 Configuration](https://v2.hardhat.org/hardhat-runner/docs/config)
- [ethers.js v6 Documentation](https://docs.ethers.org/v6/)
- [Solidity Compiler EVM Target](https://docs.soliditylang.org/en/latest/using-the-compiler.html)

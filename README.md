# ERC-20 Campus Token and Reward Program

**DS441 · Project 2 · Team 9**

| Member | Student ID |
|---|---|
| Đỗ Quốc Tú | 30219034289 |
| Nguyễn Văn Phi | 30211427959 |

University administrators issue **Campus Reward Tokens (CRT)** for attendance and achievements. Students transfer their points and redeem campus items through a store with on-chain inventory. Supply is capped at **1,000,000 CRT**. Independent token and store pause controls support emergency operation.

**Submission:** [Six-page report (PDF)](report/Team9_ERC20_Report.pdf) · [Editable report (Word)](report/Team9_ERC20_Report.docx) · [10-minute demo](#9-live-demo) · [Contract tests](results/test-results.json) · [Gas analysis](results/gas-report.json)

![Campus Rewards overview](results/screenshots/overview-desktop.png)

*Screenshot from the isolated browser test fixture. Its accounts, inventory and balances differ from the saved Ganache demo.*

## 1. Requirements and implementation

| Assignment requirement | Implementation and evidence |
|---|---|
| Solidity 0.8.x; Ganache with Hardhat | Solidity 0.8.24; [configuration](hardhat.config.js); [deployment](scripts/deploy.js) |
| ERC-20 rewards, minting and transfers | [CampusToken.sol](contracts/CampusToken.sol), OpenZeppelin 5.0.2 |
| Listed items and redemption | [RewardStore.sol](contracts/RewardStore.sol), allowance followed by payment |
| Cap and pause | ERC20Capped, ERC20Pausable, store Pausable |
| Events and access control | Reward, catalog, order and treasury events; AccessControl roles |
| Main tests and at least three failure cases | **30 passing Solidity tests**; [JSON results](results/test-results.json) |
| Web frontend and MetaMask | [frontend/](frontend/), ethers.js 6.14.0, local RPC, wallet-signed writes |
| Gas and optimization | [Actual Ganache receipts](results/gas-report.json), quantity batching saves **44.6%** in the recorded comparison |
| Report and live demonstration | Six-page report and [10-minute runbook](#9-live-demo) |

Additional validation: [7 input tests](results/frontend-tests.json) and [15 Chromium integration checks](results/frontend-tests.json). Browser automation uses an injected EIP-1193 test wallet on a separate Hardhat chain. It does **not** automate the MetaMask extension or its confirmation screens.

## 2. First-time setup

Use PowerShell in the project folder. The recorded run used **Node.js 24.16.0**, npm, Ganache Desktop 7.7.3 and Chrome. Install MetaMask in the browser used for the live demo. Python is needed only to rebuild the report, not to run the website.

### Get and install the project

If you already have this project folder, open it and skip cloning. Otherwise:

```powershell
git clone https://github.com/quoctu003/ERC20_Campus_Reward.git
cd ERC20_Campus_Reward
```

Install the locked dependencies and compile:

```powershell
npm ci
npm run compile
npm run test:report
npm run test:ui
```

The first installation and Solidity compiler download need internet access. `npm ci` copies the pinned ethers.js browser build and its license into `frontend/vendor/`. The prepared application uses local scripts and fonts; no CDN is required during the demo.

Asset URLs include content versions so a browser cannot mix an older cached stylesheet or script with a newer page. `npm start` refreshes these versions automatically; when using another static server after editing frontend files, run `npm run frontend:prepare` first.

### Create and save Ganache

1. Open Ganache Desktop. Create a new Ethereum workspace, or save your existing Quickstart workspace.
2. Name it **Team9_CampusReward**.
3. Use RPC host `127.0.0.1` and port `7545`. Keep automatic mining enabled.
4. Verify the **Chain ID**, which is distinct from Ganache's Network ID. This saved deployment uses chain ID **1337**. A Network ID such as `5777` is not necessarily the value MetaMask needs.
5. Save the workspace and keep it open during the demo.

To query the actual chain ID:

```powershell
node -e "const {ethers}=require('ethers'); new ethers.JsonRpcProvider('http://127.0.0.1:7545').getNetwork().then(n=>console.log(n.chainId.toString()))"
```

Ganache Account 0 is the initial administrator. Accounts 1 and 2 are student wallets. Deployment uses Ganache's locally unlocked accounts, so it needs no private key in the repository.

### Deploy once for a new chain

```powershell
npm run deploy:ganache
npm run verify:ganache
```

Deployment creates the token, store and four products. It writes the addresses, chain ID and RPC URL to `frontend/deployment.json`, plus the ABIs to `frontend/abi/`.

| Initial item | Price | Stock |
|---|---:|---:|
| Notebook | 10 CRT | 30 |
| Canteen Voucher | 25 CRT | 20 |
| Campus Mug | 45 CRT | 12 |
| University T-shirt | 100 CRT | 8 |

**For an existing saved demo, run `verify:ganache` first and reuse the deployment if verification succeeds.** Deploying again creates new contracts and changes the frontend configuration. Addresses committed to GitHub belong to a particular local workspace; cloning the repository does not clone the blockchain.

### Connect MetaMask once

1. Add a custom network: **Ganache Local**, RPC `http://127.0.0.1:7545`, actual chain ID (normally `1337`), currency **ETH**. Leave the explorer URL empty.
2. Open Ganache Account 0's details. Import its private key using MetaMask's account import option. Repeat for Accounts 1 and 2. Use only Ganache test accounts; keep keys and mnemonic phrases out of screenshots, source files and GitHub.
3. Name the wallets **Admin A0**, **Student A1**, **Student A2**. Compare the complete public addresses with Ganache. Renaming another wallet does not give it a contract role.
4. Start the website:

```powershell
npm start
```

5. Open **http://127.0.0.1:5500**. Keep the terminal running. Click **Connect wallet**, then allow the selected account in MetaMask. If another imported account is not available to the site, enable it in MetaMask's connected-account permissions.
6. Select **Demo guide** to compare deployment and account addresses. The app refreshes roles and balances when MetaMask changes accounts.
7. Optionally import CRT as a custom token in MetaMask using the **CampusToken address** shown in Demo guide, symbol `CRT`, decimals `18`. The website shows balances without this optional import.

Every write opens an application review dialog before MetaMask confirmation. Ganache test ETH pays gas; CRT pays for campus rewards.

## 3. Close, save and reopen the demo

**You do not need to import private keys every time.** MetaMask keeps imported accounts in the same browser profile. Unlock it with its password when needed.

At the end of a session:

1. Wait for pending transactions to finish.
2. Confirm Ganache is saved as **Team9_CampusReward**.
3. Press `Ctrl+C` in the website terminal.
4. Close Ganache normally. Do not reset or delete the workspace.

Next time:

1. Open Ganache → the same saved **Team9_CampusReward** workspace.
2. Open the same browser profile, unlock MetaMask and select **Ganache Local**.
3. Open PowerShell in this project folder:

```powershell
npm run verify:ganache
npm start
```

4. Open **http://127.0.0.1:5500**. Use `Ctrl+F5` after frontend updates. Connect the account if asked, then select the role needed for the demonstration.

Balances, orders and stock continue from the saved blockchain. Importing keys does not save blockchain state. Reinstalling/resetting MetaMask, using another browser profile or changing Ganache accounts may require importing the relevant test accounts again.

## 4. Use the application

| Screen | Actions |
|---|---|
| Overview | Balance, supply/cap, test ETH and allowance; transfer CRT; revoke allowance |
| Reward store | Search loaded items, filter availability, set quantity, review, approve if required, redeem |
| Activity | Filter events, inspect receipt gas, export loaded events as JSON, load older blocks |
| Administration | Issue rewards; list/restock/reprice/hide/reactivate items; withdraw treasury; pause/resume |
| Demo guide | Deployment/accounts, presentation sequence and failure cases |

An insufficient allowance triggers **Approve** for the exact order total, followed by **Redeem**. Confirm both. Existing sufficient allowance is reused. Cancelling after approval leaves that allowance until spent or revoked. Redemption sends CRT to the store; it does not burn tokens.

Token pause blocks minting and transfers, including redemption payment and treasury withdrawal; approvals remain possible. Store pause blocks redemption only. Catalog management and other token transfers remain available.

## 5. Design and security boundaries

```mermaid
flowchart LR
    Admin[University admin] -->|issueReward| Token[CampusToken]
    Student[Student wallet] -->|transfer / approve| Token
    Student -->|redeem item and quantity| Store[RewardStore]
    Manager[Store manager] -->|catalog / treasury| Store
    Store -->|SafeERC20 transferFrom| Token
    Web[Web UI and ethers.js] -->|signed writes| Wallet[MetaMask]
    Wallet --> Chain[Local Ganache]
```

CampusToken inherits ERC20, ERC20Capped, ERC20Pausable and AccessControl. RewardStore uses AccessControl, Pausable, ReentrancyGuard and SafeERC20; its token address is immutable. Role grants and revocations are available through inherited AccessControl functions; the UI focuses on daily operations.

The contracts enforce permissions independently of UI controls. Failed payments roll back stock, order IDs and balances. All major changes have events. OpenZeppelin 5.0.2 emits Approval for explicit approvals but not again when transferFrom spends allowance.

The rewarder is trusted to verify attendance and avoid duplicate rewards; there is no student registry. Physical collection and disputes are off-chain. Reasons and transaction data are readable on the local chain. The UI rechecks quotes, but `redeem` has no maximum-price or deadline parameter: the manager can change the execution price before mining, subject to balance and allowance. The report explains these limitations and proposed improvements.

## 6. Reproduce the evidence

```powershell
npm run test:report
npm run test:ui
npm run test:browser
npm run gas:ganache
npm run verify:ganache
```

- `test:report`: 30 tests on an isolated Hardhat chain; JSON results. Covers successful operations, unauthorized calls, cap overflow, funds/allowance, items, stock, pause and rollback.
- `test:ui`: 7 pure validation tests; JSON results.
- `test:browser`: 15 checks in a separate headless Chromium profile and temporary Hardhat node on port `18546`. Requires Chrome/Chromium, or `CHROME_PATH` set to its executable. Does not use your MetaMask profile or change the Ganache demo. Screenshots go to `results/screenshots/`.
- `gas:ganache`: independent measurement contracts and actual receipt data. Advances Ganache blocks and spends test ETH; leaves frontend addresses and demo contract state unchanged.
- `verify:ganache`: read-only checks of runtime, constructor data, metadata, token linkage and initial roles; saves a consistent snapshot and source hashes.

Batching compares `redeem(1, 2)` (**87,741 gas**) with two `redeem(1, 1)` calls (**158,382 gas**) from equivalent starting states: **70,641 gas saved (44.6%)**. Setup costs are excluded. Final balances and stock match; the batch creates one order instead of two. Gas varies with inputs and storage state.

The saved snapshot has **200 CRT supply**, **10 CRT in the store**, and **29 Notebooks**. A0/A1/A2 hold **0/0/190 CRT**. See [deployment verification](results/deployment-verification.json) for its block, timestamp and addresses. These values change during subsequent demos.

## 7. Rebuild the report

The PDF is the six-page submission; Word is editable. Both use the same English content and measured evidence. After refreshing the results:

```powershell
python -m pip install -r report/requirements.txt
npm run report:build
```

The generator needs Arial (Windows) or DejaVu Sans (Linux), validates evidence/source hashes and refuses to publish a PDF outside its six-page layout. Close the report in Word if Windows prevents replacement. Rebuilding is optional when using the committed report.

## 8. Troubleshooting

| Symptom | Action |
|---|---|
| Huge black icons or broken layout after an update | Open `http://127.0.0.1:5500/?refresh=1` to load a fresh page. The versioned CSS/JS then bypass old cached files. No wallet reset is needed. |
| Ganache unavailable | Open the saved workspace; check `127.0.0.1:7545`; reconnect through the network button. |
| Wrong chain | Select Ganache Local; compare its Chain ID with `deployment.json`. |
| Missing code / verification fails | Check the workspace first. After a deliberate chain reset, deploy again, refresh and update MetaMask's CRT address. |
| Admin controls disabled | Compare the selected address with Ganache A0; a wallet name is insufficient. |
| Account does not switch in the site | Permit it in MetaMask's site permissions, then reconnect. |
| Port 5500 occupied | Open the existing server, or set `$env:PORT = '5501'`, run `npm start` and use that port. |
| Approval succeeded, no order | Complete Redeem or revoke unused allowance. Approval alone is not a purchase. |
| Stale nonce after deliberate reset | Use the correct deployment and clear local activity/nonce data for the test account if necessary; do not reset the entire wallet as a routine fix. |
| Browser tests cannot launch | Set `CHROME_PATH` or allow the test process to launch its isolated browser. Port `18546` must be free. |

The project uses one deployment workflow: Hardhat + Ganache.

## 9. Live demo

**Project 2: ERC-20 Campus Token and Reward Program**

Suggested speaking split: Đỗ Quốc Tú (30219034289) introduces the design and administration; Nguyễn Văn Phi (30211427959) presents the student flow, test evidence and gas analysis. Both explain limitations and answer questions.

### Before presenting

1. Open saved Ganache workspace **Team9_CampusReward**, RPC `http://127.0.0.1:7545`, chain ID `1337`.
2. Run `npm run verify:ganache`, then `npm start`. Reuse an existing website server if one is already running.
3. Open `http://127.0.0.1:5500` and press `Ctrl+F5`. Unlock MetaMask, select Ganache Local, and allow A0/A1/A2 for this site.
4. Open **Demo guide**. Compare public addresses with Ganache. A0 is the initial admin; A1/A2 are students. Keep private-key and mnemonic screens closed.
5. Check that token/store are active, Notebook costs 10 CRT and has stock, wallets have test ETH, and the cap permits another 200 CRT reward.
6. Note initial balances, supply, treasury and stock. The checked-in snapshot has A0/A1/A2 = **0/0/190 CRT**, supply **200 CRT**, treasury **10 CRT**, Notebook stock **29**. Rehearsals change this state.
7. Keep the report PDF, `results/test-results.json`, `results/gas-report.json` and GitHub in nearby tabs. Generate evidence before presenting; do not install dependencies during the demo.

### Presentation sequence

| Time | Presenter | Action and explanation |
|---|---|---|
| 0:00–1:00 | Tú | Introduce attendance/achievement rewards and the team. Show Overview and the 1,000,000 CRT cap. |
| 1:00–2:00 | Tú | Show the contract diagram and Demo guide addresses. Explain token ledger, store inventory, roles and events. |
| 2:00–4:00 | Tú | Select A0. Administration → Issue a reward: paste A1, amount **200**, reason **Attendance**. Review and sign in MetaMask. Show `RewardIssued` and the receipt. |
| 4:00–4:50 | Phi | Select A1 and wait for the Student badge. Overview → Transfer CRT: A2, **20**. Review/sign; show `Transfer` in Activity. |
| 4:50–6:00 | Phi | Reward store → Notebook, quantity **1** → Review order. Confirm **Approve** if required, then **Redeem**. Show `RewardRedeemed`, actual gas, reduced stock and treasury. |
| 6:00–7:00 | Tú | As A1, show disabled admin controls. Explain direct contract authorization tests. As A0, Pause token → review/sign. Show paused state and blocked transfer controls; Resume token. |
| 7:00–8:00 | Tú | Explain Close store/Open store: only redemption is paused. Show inventory and treasury features without changing the rehearsed price. |
| 8:00–9:00 | Phi | Present **30 passing contract tests**: unauthorized mint, cap overflow, insufficient allowance and payment rollback. Mention 7 input tests and 15 browser checks, including the test-wallet limitation. |
| 9:00–10:00 | Both | Show gas receipts and batching: 87,741 vs 158,382 gas, saving 44.6%. Explain physical delivery, trusted reward issuance and the price-change limitation. Show the report and repository. |

### Verify changes from the starting state

For this sequence, with a 10 CRT Notebook and no other transactions:

| Field | Change |
|---|---:|
| A1 balance | +170 CRT: +200 reward −20 transfer −10 purchase |
| A2 balance | +20 CRT |
| Store treasury | +10 CRT |
| Total supply | +200 CRT |
| Notebook stock | −1 |
| Completed orders | +1 |

From the checked-in snapshot, the result is A1 **170**, A2 **210**, treasury **20**, supply **400** and stock **28**. After earlier rehearsals, use the new starting values instead. Do not reset the workspace just to match these example numbers.

Click a transaction hash in **Activity** to inspect result, block, sender, recipient, gas and test ETH fee. A reward produces both a mint `Transfer` event and `RewardIssued`; these are two events from one transaction.

### Explain failure cases accurately

- **Unauthorized reward:** a student lacks `REWARDER_ROLE`. Direct calls revert with an authorization error. Disabled buttons are a usability feature, not the security boundary.
- **Cap overflow:** exceeding 1,000,000 CRT reverts without changing supply or the recipient balance.
- **Insufficient allowance or CRT:** redemption reverts; inventory, balances and the next order ID remain unchanged.
- **Paused or unavailable item:** token pause blocks token movement; store pause blocks redemption. Hidden items, zero quantities and insufficient stock are rejected.

Present saved tests as evidence of rejected contract calls. Do not claim a disabled button sent a reverting transaction. Browser automation uses an injected test wallet; this live presentation is the MetaMask demonstration.

### Questions to rehearse

**Why ERC-20?** It provides a standard balance, transfer and allowance interface for wallets.

**Why two transactions for a first purchase?** Approval authorizes a bounded payment; redemption requests the item and collects CRT. A sufficient existing allowance skips approval.

**Are redeemed tokens burned?** No. They move to the store treasury and can be withdrawn by an authorized manager.

**What if redemption is cancelled after approval?** Allowance remains until spent or revoked from Overview.

**How do cap and pause work together?** The token's `_update` override calls `super`, preserving both inherited checks.

**What was optimized?** Redeeming several units in one call avoids repeated transaction work. The controlled experiment saves 44.6%, excludes setup, and creates one order rather than two.

**What is still trusted?** Rewarders validate attendance; managers set prices; staff deliver goods. There is no duplicate-reward registry or maximum-price/deadline argument. UI checks cannot guarantee a pending order's execution price.

### Finish and reopen later

Wait for confirmations, leave both contracts active and press `Ctrl+C` in the website terminal. Close the saved Ganache workspace normally. Next time reopen it, unlock the same MetaMask profile, run `npm run verify:ganache` and `npm start`. There is no need to reimport the same keys or redeploy simply to resume saved state.

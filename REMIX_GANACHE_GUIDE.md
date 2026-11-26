# Remix IDE + Ganache — Team 9

This guide supports the same ERC-20 Campus Token and Reward Program as the Hardhat project. Follow README.md for the main setup. The optional remix/ folder is generated on demand and is not included in the compact source tree; run npm run remix:prepare before using its files.

## 1. Required Submission Workflow

The assignment explicitly requires deployment to Ganache using **Hardhat or Truffle**. This repository uses Hardhat. Use Remix to inspect and operate that deployment during your demo. A fresh deployment through Remix is also possible, but keep the Hardhat deployment and test evidence to satisfy the stated requirement.

From the project root, with Ganache running:

```powershell
npm ci
npm run compile
npm run test:report
npm run deploy:ganache
npm run verify:ganache
npm run gas:ganache
npm run remix:prepare
```

Run `deploy:ganache` once when creating or resetting the demo. Repeating it creates a new pair of contracts and updates the frontend to that new pair.

## 2. Connect Ganache and MetaMask

Keep Ganache Desktop open. The current project uses:

| Setting | Value |
|---|---|
| RPC URL | `http://127.0.0.1:7545` |
| Chain ID | `1337` (verify against your Ganache instance) |
| Currency symbol | `ETH` |
| Administrator | Ganache Account 0 |
| Student A | Ganache Account 1 |
| Student B | Ganache Account 2 |

Add this local network to MetaMask and import the three Ganache development accounts on your own computer. Use their public addresses in forms. Keep private keys and recovery phrases out of screenshots and repository files. Ganache ETH is only test currency.

Open [Remix IDE](https://remix.ethereum.org) in the same browser as MetaMask. In **Deploy & Run**, choose **Browser Extension** and MetaMask; older Remix versions may label this **Injected Provider - MetaMask**. Unlock the wallet and select Ganache. Each write transaction requires wallet confirmation. Remix also supports an **External HTTP Provider** for a local Ethereum RPC endpoint. See the [official environment documentation](https://remix-ide.readthedocs.io/en/latest/run.html).

Use the Ganache chain for the demonstration. Remix VM creates a separate browser blockchain.

## 3. Load the Existing Hardhat Deployment (Recommended)

1. Read `frontend/deployment.json` for the current `tokenAddress` and `storeAddress`.
2. Upload `remix/CampusToken.abi` to Remix and keep it active in the editor.
3. In **Deploy & Run**, use **Add Contract**, paste `tokenAddress`, and add it. Older versions call this **At Address**.
4. Repeat using `remix/RewardStore.abi` and `storeAddress`.
5. Call `name`, `symbol`, `cap`, and `items(1)` to confirm the loaded contracts. The token is Campus Reward Token / CRT, and item 1 is Notebook.

Loading a deployed contract is a read-only operation. Remix supports ABI files for this purpose. See [Loading deployed contracts](https://remix-ide.readthedocs.io/en/latest/run.html#loading-deployed-contracts).

This route keeps Remix, MetaMask, the frontend, and the Hardhat deployment on the same contract addresses.

## 4. Optional: Compile and Deploy New Contracts in Remix

The generated `remix/CampusRewards.sol` bundles both contracts and OpenZeppelin **5.0.2**. Upload that single file. Edit the original files in `contracts/` and run `npm run remix:prepare` again when changing the source; avoid maintaining a separate edited bundle.

In Solidity Compiler, select **0.8.24**, enable the optimizer with **200 runs**, and set the EVM version to **paris** under Advanced Configuration. Compile `CampusRewards.sol`. These controls are documented in [Remix Solidity Compiler](https://remix-ide.readthedocs.io/en/latest/compile.html).

In Deploy & Run, keep Ganache selected and **Value = 0**:

1. Select `CampusToken`, provide the public address of Account 0 as constructor `admin`, and deploy. Save the token address.
2. Select `RewardStore`, provide the new token address and the same admin address, and deploy. Save the store address.
3. As Account 0, call `addItem` for the catalog below. Expand the function to fill its separate fields.

| name | price (base units) | stock |
|---|---:|---:|
| Notebook | `10000000000000000000` | `30` |
| Canteen Voucher | `25000000000000000000` | `20` |
| Campus Mug | `45000000000000000000` | `12` |
| University T-shirt | `100000000000000000000` | `8` |

The constructors do not create products or issue student tokens automatically. The Hardhat deployment script creates the catalog for you; a manual Remix deployment needs the calls above.

## 5. Point the Frontend at a Remix Deployment

Skip this section when using the existing Hardhat addresses. For a new pair deployed in Remix, run these commands in PowerShell from the project root, replacing every placeholder with the corresponding public address:

```powershell
$env:CAMPUS_TOKEN_ADDRESS = '0xYOUR_TOKEN_ADDRESS'
$env:REWARD_STORE_ADDRESS = '0xYOUR_STORE_ADDRESS'
$env:CAMPUS_ADMIN_ADDRESS = '0xYOUR_ADMIN_ADDRESS'
npm run frontend:configure
Remove-Item Env:CAMPUS_TOKEN_ADDRESS, Env:REWARD_STORE_ADDRESS, Env:CAMPUS_ADMIN_ADDRESS
```

This checks contract code, token settings, the token/store relationship, and admin roles, then exports the ABI files and `frontend/deployment.json`. It does not deploy contracts or submit transactions. The old configuration is backed up as `frontend/deployment.previous.json`.

An optional `CAMPUS_DEPLOY_BLOCK` can be set to the earlier creation block from your receipts; the default is `0`. The frontend displays events from the most recent 1,000 blocks.

Start the website in a second terminal:

```powershell
cd frontend
python -m http.server 5500
```

Open `http://127.0.0.1:5500`, press Ctrl+F5, and use **Select Ganache** and **Connect MetaMask**. Website inputs accept normal CRT amounts such as `200`; Remix contract inputs use the integer base units below.

## 6. Exact Live Demo Calls

**1 CRT = 1,000,000,000,000,000,000 base units (18 decimals).** These actions can be performed through Remix or the frontend. Use one interface per action to avoid accidentally repeating a transaction.

| Account | Contract / function | Inputs | Expected result on a fresh demo |
|---|---|---|---|
| Admin A0 | CampusToken `issueReward` | `student=A1`, `amount=200000000000000000000`, `reason=Attendance` | A1 holds 200 CRT; RewardIssued and Transfer emitted |
| Student A1 | CampusToken `transfer` | `to=A2`, `value=20000000000000000000` | A1 holds 180 CRT; A2 holds 20 CRT |
| Student A1 | CampusToken `approve` | `spender=STORE_ADDRESS`, `value=10000000000000000000` | Store allowance becomes 10 CRT |
| Student A1 | RewardStore `redeem` | `itemId=1`, `quantity=1` | A1 holds 170 CRT; Notebook stock becomes 29; store holds 10 CRT |
| Admin A0 | CampusToken `pause` | No arguments | Paused event; transfers and minting are blocked |
| Admin A0 | CampusToken `unpause` | No arguments | Unpaused event; token operations resume |

After switching accounts in MetaMask, reconnect the frontend so its role and address refresh. In Remix, verify the selected sender before every write.

### Failure Cases

- As A1, try `issueReward`: rejected because A1 lacks `REWARDER_ROLE`.
- Before approving, try `redeem(1,1)` with sufficient CRT: rejected for insufficient allowance. The frontend handles approval automatically; use Remix to demonstrate this failure directly.
- Request more units than the item's stock: rejected with `Out of stock`.
- While the token is paused, attempt a transfer: rejected.
- As admin, attempt issuance above the 1,000,000 CRT cap: rejected. Demonstrate this through the automated test rather than filling the live demo supply.

The automated suite also tests invalid addresses, zero amounts, missing reasons, unknown items, inactive items, store pauses, and unauthorized treasury withdrawals. A wallet may reject a transaction during estimation; sending a transaction known to fail is unnecessary.

## 7. Evidence and Troubleshooting

- `results/test-results.md`: automated test outcomes.
- `results/gas-report.md` and `.json`: measured gas, transaction hashes, and the optimization comparison on independent contracts.
- `results/deployment-verification.json`: the current frontend contracts and Ganache state.
- `report/Team9_ERC20_Report.docx` and `.pdf`: the five-page report.
- `DEMO_10_MINUTES.md`: presenter timing and evidence checklist.

If the wallet has the wrong chain ID, select Ganache. If contract code is missing, Ganache may have been reset: redeploy and reload. If a contract was deployed in Remix VM, deploy it on Ganache or load the Hardhat addresses. If compilation or deployment reports an unsupported opcode, check Solidity 0.8.24 and EVM paris. If the catalog is empty after a manual deployment, create the items in section 4. If transfers fail, check test ETH for gas, CRT balance, and the pause state.

You must approve your own MetaMask connections and transactions, rehearse the ten-minute demonstration, and provide the final GitHub repository URL. Automated checks in this repository do not replace presenting the live demo.

# 10-Minute Demo — Team 9 — ERC-20 Campus Rewards

> Preparation: keep Ganache Desktop running; import Ganache accounts A0 (Admin) and A1 (Student) into MetaMask; complete `npm run deploy:ganache`; serve the website locally; prepare screenshots from actual runs.

| Time | Presenter | Explanation and live actions |
|---|---|---|
| 0:00–1:00 | Member 1 | Introduce campus rewards, the problem being solved, and the ERC-20 and Ganache requirements. |
| 1:00–2:20 | Member 1 | Explain `CampusToken.sol`: ERC-20, the 1 million CRT cap, the rewarder role, pause controls, and events. |
| 2:20–3:30 | Member 2 | Explain `RewardStore.sol`: items, inventory, store manager permissions, and allowance followed by redemption. |
| 3:30–4:45 | Member 1 | Select Admin A0 in MetaMask and issue 200 CRT to Student A1 with the reason “Attendance”. |
| 4:45–5:40 | Member 2 | Select A1, verify the balance, transfer 20 CRT to A2, and inspect the `Transfer` event. |
| 5:40–7:10 | Member 2 | Redeem one Notebook as A1. Confirm Approve if the allowance is insufficient, then Redeem, and verify the reduced stock. |
| 7:10–8:10 | Member 1 | Attempt reward issuance as A1 and show the rejection. As Admin, pause the token, show a blocked transfer, then resume it. |
| 8:10–9:10 | Member 2 | Present automated tests, at least three failure cases, and measured gas results from `npm run gas:ganache`. |
| 9:10–10:00 | Both | Discuss security, gas optimization, off-chain delivery, limitations, and the GitHub repository. |

## Evidence to Capture After Running the Project

1. Ganache accounts and chain ID, with recovery phrases and private keys hidden.
2. Terminal output from `npm test`, including the passing test count.
3. Terminal output from `npm run deploy:ganache`, including both contract addresses.
4. The website connected to the admin wallet with the reward catalog visible.
5. A `RewardIssued` event and the updated student balance.
6. A `Transfer` event and the tokens received by A2.
7. Approval, redemption, and the reduced item stock.
8. An unauthorized action being rejected. Do not force a failed transaction if MetaMask blocks it before submission.
9. Actual gas results and the corresponding analysis in the report.

## Common Questions

**Why use ERC-20?** It provides a standard interface for balances, transfers, allowances, and wallet integration.

**Why approve before redeeming?** The store needs the student's explicit spending allowance before it can collect CRT.

**What happens when the token is paused?** `ERC20Pausable` blocks minting and transfers, including `transferFrom` during redemption.

**Where is the supply cap enforced?** `ERC20Capped` and `MAX_SUPPLY` enforce the limit. Every mint passes through `_update`, which checks the cap.

**Who can issue rewards?** Only accounts granted `REWARDER_ROLE`. Solidity enforces this permission.

**Why Ganache?** It provides a local learning environment with test ETH and no real transaction fees.

**How is gas measured?** Execute transactions and read `receipt.gasUsed` from their confirmed receipts.

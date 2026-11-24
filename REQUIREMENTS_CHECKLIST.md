# Assignment Coverage — Team 9

Project 2 — ERC-20 Campus Token and Reward Program. Confirmed members: Đỗ Quốc Tú (30219034289) and Nguyễn Văn Phi (30211427959).

| Requirement | Implementation or evidence | Status |
|---|---|---|
| Solidity 0.8.x, ERC-20 campus points | `contracts/CampusToken.sol`, Solidity 0.8.24, OpenZeppelin 5.0.2 | Implemented and tested |
| Admin rewards for attendance/achievement | `issueReward(student, amount, reason)`, REWARDER_ROLE | Implemented and tested |
| Student token transfers | ERC-20 `transfer` | Implemented and tested |
| Shop with listed items and redemption | `RewardStore.sol`, catalog, prices, stock, `redeem` | Implemented and tested |
| Maximum supply and pause function | 1,000,000 CRT cap; token and store pause controls | Implemented and tested |
| Important state changes emit events | Transfer, Approval, RewardIssued, ItemListed, ItemRestocked, ItemPriceUpdated, ItemStatusChanged, RewardRedeemed, TreasuryWithdrawal, Paused/Unpaused, RoleGranted/Revoked | Implemented |
| Access control | DEFAULT_ADMIN_ROLE, REWARDER_ROLE, PAUSER_ROLE, STORE_MANAGER_ROLE | Implemented and tested |
| Hardhat or Truffle deployment to Ganache | Hardhat 2.28.0; `scripts/deploy.js`; `results/deployment-verification.json` | Verified on chain 1337 |
| Automated main-function tests and at least 3 failure cases | `test/CampusRewards.test.js`; `results/test-results.md` | 16 passed, 0 failed |
| HTML/JS frontend with ethers.js and MetaMask | `frontend/`; account selection, network switching, issuance, transfers, approval, redemption | Implemented; browser checks passed; user confirms MetaMask transactions |
| Gas measurements and one optimization | `results/gas-report.md`; 44.6% saving in the documented two-unit scenario | Measured on Ganache |
| Source repository, README and setup | Source tree, package lockfile, README, START_HERE, Remix guide | Prepared locally; publish remote repository URL |
| 4–6 page report | `report/Team9_ERC20_Report.docx` and `.pdf`: design, diagram, security, gas, deployment | Five-page report |
| 10-minute live Ganache demo | `DEMO_10_MINUTES.md` plus exact Remix inputs in `REMIX_GANACHE_GUIDE.md` | Script ready; team presents live |

## Failure Cases Covered

Unauthorized minting; invalid student address, amount or reason; supply cap overflow; paused transfers; unauthorized inventory management; invalid items; missing allowance; insufficient stock; zero quantity; inactive products; paused store/token; unauthorized treasury withdrawal.

## Final Actions for the Team

1. Keep Ganache running and import its test accounts into MetaMask privately.
2. Rehearse issuing 200 CRT, transferring 20 CRT, and redeeming a Notebook, then demonstrate a rejection and pause/unpause.
3. Capture your MetaMask and Ganache evidence using `screenshots/README.md`.
4. Publish the local repository to your GitHub account and submit its URL with the report.
5. Present the ten-minute live demonstration. A prepared script or automated test does not count as the live presentation.

# Automated Test Results

Generated: 2026-11-24T06:26:40.930Z
Network: hardhat (in-memory, separate from Ganache)
Node: v24.16.0; Hardhat: 2.28.0
Result: 16 passed, 0 failed, 0 pending.

| Test | Result | Duration (ms) |
|---|---|---:|
| Team 9 / CampusToken + RewardStore ERC-20, rewards, and roles starts with capped, zero-supply CRT and explicit admin roles | passed | 44 |
| Team 9 / CampusToken + RewardStore ERC-20, rewards, and roles rewards attendance and emits an audit event | passed | 53 |
| Team 9 / CampusToken + RewardStore ERC-20, rewards, and roles allows students to transfer ERC-20 tokens | passed | 32 |
| Team 9 / CampusToken + RewardStore ERC-20, rewards, and roles rejects minting by users without REWARDER_ROLE | passed | 7 |
| Team 9 / CampusToken + RewardStore ERC-20, rewards, and roles rejects invalid reward arguments | passed | 14 |
| Team 9 / CampusToken + RewardStore ERC-20, rewards, and roles caps the maximum supply | passed | 7 |
| Team 9 / CampusToken + RewardStore ERC-20, rewards, and roles pauses minting and transfers until authorized unpause | passed | 29 |
| Team 9 / CampusToken + RewardStore Reward catalog and redemptions restricts product management to the manager | passed | 14 |
| Team 9 / CampusToken + RewardStore Reward catalog and redemptions rejects invalid products and unknown item IDs | passed | 27 |
| Team 9 / CampusToken + RewardStore Reward catalog and redemptions requires ERC-20 allowance before a redemption | passed | 11 |
| Team 9 / CampusToken + RewardStore Reward catalog and redemptions debits tokens, reduces stock, and emits redemption event | passed | 30 |
| Team 9 / CampusToken + RewardStore Reward catalog and redemptions rejects out-of-stock and zero-quantity redemptions | passed | 23 |
| Team 9 / CampusToken + RewardStore Reward catalog and redemptions rejects inactive items, allows restock and price changes | passed | 26 |
| Team 9 / CampusToken + RewardStore Reward catalog and redemptions pauses only store purchases with authorized manager | passed | 23 |
| Team 9 / CampusToken + RewardStore Reward catalog and redemptions prevents redemption while CRT itself is paused | passed | 10 |
| Team 9 / CampusToken + RewardStore Reward catalog and redemptions allows manager to withdraw spent token treasury | passed | 22 |

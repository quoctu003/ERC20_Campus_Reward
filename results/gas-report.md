# Actual transaction gas – ganache (chain 1337)
Compiler 0.8.24, EVM paris, optimizer enabled (200 runs).
Run generated: 2026-11-26T03:09:32.101Z

| Operation | gasUsed |
|---|---:|
| Deploy CampusToken | 1058333 |
| Deploy RewardStore | 1417251 |
| Add item | 121924 |
| Issue reward (100 CRT) | 76864 |
| Transfer (10 CRT) | 53895 |
| Approve store (20 CRT) | 46435 |
| Redeem 1 item | 82941 |
| Restock item | 33393 |
| Update item price | 33191 |
| Hide item | 28357 |
| Activate item | 50269 |
| Withdraw revenue (20 CRT) | 59731 |
| Pause token | 47072 |
| Unpause token | 25083 |
| Pause store | 47055 |
| Unpause store | 25122 |

Gas values are collected from actual transaction receipts, not estimates.
Values change with storage state, compiler and network conditions.

## Measured Optimization

Redeem two units of one item in one call versus two single-unit calls

Each fixture: 100 CRT student balance, 100 CRT allowance, 10 units in stock, 20 CRT unit price

- One redeem(1, 2): 87741 gas.
- Two redeem(1, 1) calls: 158382 gas in total.
- Saved: 70641 gas (44.6%).

Excludes deployment, reward issuance and allowance setup. Same final token balances and stock; batch emits one order, separate calls emit two.

Transaction hashes and measurement contract addresses are preserved in gas-report.json.
These are independent measurement contracts; frontend/deployment.json is unchanged.

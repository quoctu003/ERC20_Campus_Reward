# Execution Evidence

- `test-results.json` and `.md`: 16 passing automated tests on the isolated Hardhat network. Reproduce with `npm run test:report`.
- `gas-report.json` and `.md`: actual Ganache transaction gas and the two-unit redemption comparison. Reproduce with `npm run gas:ganache`; this deploys independent measurement contracts.
- `deployment-verification.json`: public addresses, roles, catalog, and deployment receipts for the frontend. Refresh with `npm run verify:ganache`.
- `remix-validation.json`: the generated Remix bundle compiled with Solidity 0.8.24; its ABI and runtime bytecode match the original artifacts, excluding metadata.

Files include timestamps and scope. Blockchain evidence belongs to the Ganache instance used for that run; resetting Ganache removes those transactions. Preserve evidence before resetting. The reported gas excludes real-money fees. Wallet screenshots and the live presentation must be captured by the team.

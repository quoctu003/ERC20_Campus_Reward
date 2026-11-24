# Frontend

- `index.html`, `styles.css`, and `app.js` provide the English web interface using ethers.js v6 and MetaMask.
- `deployment.json` and `abi/*.json` are generated automatically by running `npm run deploy:ganache` from the project root.
- Serve the frontend over HTTP. From this directory, run `python -m http.server 5500` and open `http://127.0.0.1:5500`. Do not open the HTML file directly with `file://`.
- Internet access is required to load ethers.js from the jsDelivr CDN on the first visit.
- Click **Select Ganache** and **Connect MetaMask**. Use Ganache Account 0 for admin actions, and Accounts 1 or 2 for student actions.
- If Ganache is reset, deploy the contracts again and reload the page. The old contract addresses will no longer be valid.

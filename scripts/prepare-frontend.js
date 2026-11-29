const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const target = path.join(root, "frontend/vendor");
fs.mkdirSync(target, { recursive: true });
fs.copyFileSync(path.join(root, "node_modules/ethers/dist/ethers.umd.min.js"), path.join(target, "ethers.umd.min.js"));
fs.copyFileSync(path.join(root, "node_modules/ethers/LICENSE.md"), path.join(target, "ethers-LICENSE.md"));
console.log("Local ethers.js browser bundle is ready. The demo does not require a CDN.");

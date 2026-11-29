const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const root = path.resolve(__dirname, "..");
const target = path.join(root, "frontend/vendor");
fs.mkdirSync(target, { recursive: true });
fs.copyFileSync(path.join(root, "node_modules/ethers/dist/ethers.umd.min.js"), path.join(target, "ethers.umd.min.js"));
fs.copyFileSync(path.join(root, "node_modules/ethers/LICENSE.md"), path.join(target, "ethers-LICENSE.md"));
// Content versions prevent old cached CSS/JS from being mixed with a new page,
// including when an existing Python static server is serving this directory.
const page = path.join(root, "frontend/index.html");
const original = fs.readFileSync(page, "utf8");
let html = original;
for (const asset of ["styles.css", "vendor/ethers.umd.min.js", "core.js", "app.js"]) {
  const contents = fs.readFileSync(path.join(root, "frontend", asset), "utf8").replace(/\r\n/g, "\n");
  const version = createHash("sha256").update(contents).digest("hex").slice(0, 12);
  const reference = new RegExp('"' + asset.replaceAll(".", "\\.") + '(?:\\?[^"]*)?"', "g");
  if (!reference.test(html)) throw new Error("Missing frontend asset reference: " + asset);
  reference.lastIndex = 0;
  html = html.replace(reference, '"' + asset + "?v=" + version + '"');
}
if (html !== original) fs.writeFileSync(page, html);
console.log("Local frontend assets are ready with content versions to prevent stale browser caches.");

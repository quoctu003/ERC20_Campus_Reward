/* DS441 Team 9 | Campus Rewards | ethers.js v6 browser application. */
"use strict";

const $ = (id) => document.getElementById(id);
const STATE = {
  provider: null, signer: null, address: null,
  token: null, store: null, abiToken: null, abiStore: null,
  deployment: null, decimals: 18, busy: false
};

const fmt = (amount) => {
  try {
    const number = Number(ethers.formatUnits(amount, STATE.decimals));
    return new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 }).format(number);
  } catch (_) { return "—"; }
};

function log(message) {
  const p = document.createElement("p");
  p.textContent = `[${new Date().toLocaleTimeString("en-US")}] ${message}`;
  $("logs").prepend(p);
  while ($("logs").children.length > 25) $("logs").lastElementChild.remove();
}

function banner(message, kind = "") {
  $("banner").textContent = message;
  $("banner").className = `banner ${kind}`;
  log(message);
}

function readableError(error) {
  const raw = error?.shortMessage || error?.reason || error?.info?.error?.message || error?.message || String(error);
  if (error?.code === 4001 || error?.code === "ACTION_REJECTED") return "Request rejected in MetaMask.";
  if (/insufficient funds/i.test(raw)) return "Insufficient test ETH for gas fees or insufficient CRT.";
  return String(raw).slice(0, 500);
}

function requireConnection() {
  if (!STATE.token || !STATE.store || !STATE.signer) {
    throw new Error("Please connect MetaMask to the correct Ganache network.");
  }
}

function tokenAmount(raw) {
  const value = String(raw).trim();
  if (!/^\d+(\.\d+)?$/.test(value)) throw new Error("Invalid token amount.");
  const parsed = ethers.parseUnits(value, STATE.decimals);
  if (parsed <= 0n) throw new Error("Token amount must be greater than zero.");
  return parsed;
}

function positiveInt(raw) {
  if (!/^[1-9]\d*$/.test(String(raw))) throw new Error("Quantity must be a positive whole number.");
  return BigInt(raw);
}

function requireAddress(raw) {
  const address = String(raw).trim();
  if (!ethers.isAddress(address) || address === ethers.ZeroAddress) {
    throw new Error("Invalid wallet address.");
  }
  return ethers.getAddress(address);
}

async function loadConfig() {
  if (STATE.deployment && STATE.abiToken && STATE.abiStore) return;
  let deployment, abiToken, abiStore;
  try {
    const responses = await Promise.all([
      fetch("deployment.json", { cache: "no-store" }),
      fetch("abi/CampusToken.json", { cache: "no-store" }),
      fetch("abi/RewardStore.json", { cache: "no-store" })
    ]);
    if (!responses.every((r) => r.ok)) throw new Error("Missing configuration file");
    [deployment, abiToken, abiStore] = await Promise.all(responses.map((r) => r.json()));
  } catch (_) {
    throw new Error("Missing deployment.json or ABI files. Run npm run deploy:ganache, then reload the page.");
  }
  if (!deployment?.tokenAddress || !deployment?.storeAddress || !deployment?.chainId) {
    throw new Error("Contract details are missing from deployment.json. Deploy the contracts using Hardhat.");
  }
  STATE.deployment = deployment;
  STATE.abiToken = abiToken;
  STATE.abiStore = abiStore;
}

async function networkIsCorrect() {
  const network = await STATE.provider.getNetwork();
  return Number(network.chainId) === Number(STATE.deployment.chainId);
}

async function switchToGanache() {
  try {
    await loadConfig();
    if (!window.ethereum) throw new Error("MetaMask is not installed in this browser.");
    const d = STATE.deployment;
    const hexChainId = "0x" + Number(d.chainId).toString(16);
    try {
      await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hexChainId }] });
    } catch (error) {
      if (error?.code !== 4902) throw error;
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [{
          chainId: hexChainId,
          chainName: "Ganache Local",
          nativeCurrency: { name: "Ganache ETH", symbol: "ETH", decimals: 18 },
          rpcUrls: [d.rpcUrl || "http://127.0.0.1:7545"]
        }]
      });
    }
    banner("Requested MetaMask to switch to Ganache Local.", "good");
    if (STATE.address) await connectWallet();
  } catch (error) { banner(readableError(error), "bad"); }
}

async function connectWallet() {
  try {
    await loadConfig();
    if (!window.ethereum) throw new Error("Install MetaMask from metamask.io before continuing.");
    await window.ethereum.request({ method: "eth_requestAccounts" });
    STATE.provider = new ethers.BrowserProvider(window.ethereum);
    STATE.signer = await STATE.provider.getSigner();
    STATE.address = await STATE.signer.getAddress();
    const net = await STATE.provider.getNetwork();
    $("walletAddress").textContent = STATE.address;
    $("chainId").textContent = String(net.chainId);
    $("networkState").textContent = Number(net.chainId) === Number(STATE.deployment.chainId) ? "● Ganache Local" : "⚠ Wrong network";
    if (!(await networkIsCorrect())) {
      STATE.token = null; STATE.store = null;
      banner(`Wrong chain ID: your wallet is on ${net.chainId}, but the contracts are on ${STATE.deployment.chainId}. Click “Select Ganache”.`, "bad");
      return;
    }
    const [codeToken, codeStore] = await Promise.all([
      STATE.provider.getCode(STATE.deployment.tokenAddress),
      STATE.provider.getCode(STATE.deployment.storeAddress)
    ]);
    if (codeToken === "0x" || codeStore === "0x") {
      throw new Error("Contracts not found. Ganache may have been reset. Redeploy using npm run deploy:ganache.");
    }
    STATE.token = new ethers.Contract(STATE.deployment.tokenAddress, STATE.abiToken, STATE.signer);
    STATE.store = new ethers.Contract(STATE.deployment.storeAddress, STATE.abiStore, STATE.signer);
    STATE.decimals = Number(await STATE.token.decimals());
    $("tokenAddress").textContent = STATE.deployment.tokenAddress;
    banner("Connected to the ERC-20 token and RewardStore successfully!", "good");
    await refreshAll();
  } catch (error) { banner(readableError(error), "bad"); }
}

async function refreshAll() {
  try {
    requireConnection();
    const [balance, supply, pausedToken, pausedStore, nextItemId, rewardRole, managerRole] = await Promise.all([
      STATE.token.balanceOf(STATE.address), STATE.token.totalSupply(),
      STATE.token.paused(), STATE.store.paused(), STATE.store.nextItemId(),
      STATE.token.hasRole(await STATE.token.REWARDER_ROLE(), STATE.address),
      STATE.store.hasRole(await STATE.store.STORE_MANAGER_ROLE(), STATE.address)
    ]);
    $("myBalance").textContent = fmt(balance);
    $("totalSupply").textContent = fmt(supply);
    $("itemCount").textContent = String(Number(nextItemId) - 1);
    $("tokenStatus").textContent = pausedToken ? "Paused" : "Active";
    $("storeStatus").textContent = `Store: ${pausedStore ? "Closed" : "Open"}`;
    $("roleStatus").textContent = rewardRole && managerRole ? "ADMIN" : "STUDENT / USER";
    $("adminStatus").textContent = rewardRole && managerRole ? "● ADMIN" : "Only admins can perform these actions";
    await Promise.all([renderItems(Number(nextItemId)), renderEvents()]);
  } catch (error) { banner(readableError(error), "bad"); }
}

async function renderItems(nextId) {
  const container = $("catalog");
  container.replaceChildren();
  if (nextId <= 1) {
    const e = document.createElement("div");e.className = "empty";e.textContent = "No items yet. An admin can add rewards to the store.";container.append(e);return;
  }
  const last = Math.min(nextId, 102); // Avoid hundreds of RPC calls on the UI.
  const items = await Promise.all(Array.from({ length: last - 1 }, (_, i) => STATE.store.items(i + 1)));
  const glyphs = ["📓", "🎟️", "☕", "👕", "🎁", "📚"];
  for (let i = 0; i < items.length; i++) {
    const item = items[i], id = i + 1;
    const card = document.createElement("article"); card.className = "item-card";
    const illustration = document.createElement("div");illustration.className = "item-illustration";illustration.textContent = glyphs[i % glyphs.length];
    const heading = document.createElement("div");heading.className = "item-heading";
    const title = document.createElement("h3");title.textContent = `#${id} · ${item.name}`;
    const price = document.createElement("span");price.className = "price";price.textContent = `${fmt(item.price)} CRT`;
    heading.append(title, price);
    const info = document.createElement("p");info.className = "item-meta";info.textContent = `${item.stock} in stock · ${item.active ? "Available" : "Hidden"}`;
    const actions = document.createElement("div");actions.className = "item-action";
    const qty = document.createElement("input");qty.type = "number";qty.min = "1";qty.step = "1";qty.value = "1";qty.setAttribute("aria-label", `Quantity for item ${id}`);
    const button = document.createElement("button");button.type = "button";button.className = "btn primary";button.textContent = "Redeem";
    button.disabled = !item.active || item.stock === 0n;
    button.addEventListener("click", () => runAction(() => redeemItem(id, positiveInt(qty.value))));
    actions.append(qty, button);card.append(illustration, heading, info, actions);container.append(card);
  }
}

async function renderEvents() {
  const container = $("events"); container.replaceChildren();
  try {
    const latest = await STATE.provider.getBlockNumber();
    const fromBlock = Math.max(Number(STATE.deployment.deployBlock || 0), latest - 1000);
    const queries = await Promise.all([
      STATE.token.queryFilter(STATE.token.filters.RewardIssued(), fromBlock, latest),
      STATE.token.queryFilter(STATE.token.filters.Transfer(), fromBlock, latest),
      STATE.token.queryFilter(STATE.token.filters.Approval(), fromBlock, latest),
      STATE.store.queryFilter(STATE.store.filters.RewardRedeemed(), fromBlock, latest),
      STATE.store.queryFilter(STATE.store.filters.ItemListed(), fromBlock, latest)
    ]);
    const events = queries.flat().sort((a, b) => b.blockNumber - a.blockNumber || b.index - a.index).slice(0, 16);
    if (!events.length) { const p = document.createElement("p");p.textContent = "No events found in the latest 1,000 blocks.";container.append(p);return; }
    events.forEach((event) => {
      const p = document.createElement("p");
      const label = event.fragment?.name || "Event";
      p.textContent = `Block ${event.blockNumber} · ${label} · ${event.transactionHash.slice(0, 13)}...`;
      container.append(p);
    });
  } catch (error) {
    const p = document.createElement("p");
    p.textContent = "Unable to load event history from the current RPC endpoint. Transactions are still available.";
    container.append(p);
  }
}

async function sendTransaction(label, txPromise) {
  banner(`Waiting for MetaMask to sign the transaction: ${label}...`);
  const tx = await txPromise;
  log(`Submitted: ${tx.hash}`);
  const receipt = await tx.wait();
  if (receipt.status !== 1) throw new Error(`Transaction failed: ${label}.`);
  banner(`${label} succeeded · Block ${receipt.blockNumber} · Gas ${receipt.gasUsed}`, "good");
  await refreshAll();
}

async function runAction(callback) {
  if (STATE.busy) { banner("A transaction is in progress. Please wait for it to finish."); return; }
  STATE.busy = true;
  try { requireConnection(); await callback(); }
  catch (error) { banner(readableError(error), "bad"); }
  finally { STATE.busy = false; }
}

async function redeemItem(id, quantity) {
  const item = await STATE.store.items(id);
  const total = item.price * quantity;
  if ((await STATE.token.balanceOf(STATE.address)) < total) throw new Error("Insufficient CRT to redeem this item.");
  const allowance = await STATE.token.allowance(STATE.address, STATE.deployment.storeAddress);
  if (allowance < total) {
    await sendTransaction(`Approve spending ${fmt(total)} CRT`, STATE.token.approve(STATE.deployment.storeAddress, total));
  }
  await sendTransaction(`Redeem ${quantity} unit(s) of item #${id}`, STATE.store.redeem(id, quantity));
}

function formHandler(id, callback) {
  $(id).addEventListener("submit", (event) => { event.preventDefault(); runAction(callback); });
}

formHandler("transferForm", async () => {
  const to = requireAddress($("transferTo").value);
  const amount = tokenAmount($("transferAmount").value);
  await sendTransaction("Transfer Tokens", STATE.token.transfer(to, amount));
});
formHandler("issueForm", async () => {
  const to = requireAddress($("rewardTo").value);
  const amount = tokenAmount($("rewardAmount").value);
  const reason = $("rewardReason").value.trim();
  if (!reason) throw new Error("Please enter a reward reason.");
  await sendTransaction("Issue Rewards", STATE.token.issueReward(to, amount, reason));
});
formHandler("addItemForm", async () => {
  const name = $("productName").value.trim();
  if (!name) throw new Error("Item name cannot be empty.");
  const price = tokenAmount($("productPrice").value);
  const stock = positiveInt($("productStock").value);
  await sendTransaction("Add Item", STATE.store.addItem(name, price, stock));
});
formHandler("restockForm", async () => {
  const id = positiveInt($("restockItemId").value);
  const qty = positiveInt($("restockAmount").value);
  await sendTransaction("Restock Item", STATE.store.restockItem(id, qty));
});

$("connectWallet").addEventListener("click", connectWallet);
$("switchNetwork").addEventListener("click", switchToGanache);
$("refresh").addEventListener("click", () => runAction(refreshAll));
$("pauseToken").addEventListener("click", () => runAction(() => sendTransaction("Pause Token", STATE.token.pause())));
$("unpauseToken").addEventListener("click", () => runAction(() => sendTransaction("Resume Token", STATE.token.unpause())));
$("pauseStore").addEventListener("click", () => runAction(() => sendTransaction("Close Store", STATE.store.pauseStore())));
$("unpauseStore").addEventListener("click", () => runAction(() => sendTransaction("Open Store", STATE.store.unpauseStore())));

if (window.ethereum) {
  window.ethereum.on("accountsChanged", () => {
    STATE.token = null; STATE.store = null; STATE.address = null;
    $("walletAddress").textContent = "Account changed - reconnect";
    banner("Account changed. Click Connect MetaMask to update your role.");
  });
  window.ethereum.on("chainChanged", () => {
    STATE.token = null; STATE.store = null; STATE.address = null;
    $("networkState").textContent = "Network changed";
    banner("Network changed. Click Connect MetaMask to load the contracts on the new network.");
  });
}
loadConfig().then(() => {
  $("chainId").textContent = `${STATE.deployment.chainId} (deployment)`;
  $("tokenAddress").textContent = STATE.deployment.tokenAddress;
  log(`Deployment configuration loaded. Chain ID: ${STATE.deployment.chainId}`);
}).catch((error) => banner(readableError(error), "bad"));

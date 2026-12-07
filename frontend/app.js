"use strict";
const $ = (id) => document.getElementById(id);
const C = CampusCore;
const S = {
  config: null,
  provider: null,
  token: null,
  store: null,
  wallet: null,
  address: null,
  epoch: 0,
  busy: false,
  refreshing: false,
  online: false,
  roles: {},
  items: [],
  events: [],
  itemLimit: 12,
  oldestBlock: null,
  lastEventBlock: null,
  latestBlock: 0,
  supply: 0n,
  cap: 0n,
  balance: 0n,
  allowance: 0n,
  treasury: 0n,
  tokenPaused: true,
  storePaused: true,
  review: null,
  receiptHash: null,
};
const wallet = window.ethereum?.providers?.find((p) => p.isMetaMask) || window.ethereum;
const exact = (value) => ethers.formatUnits(value, 18);
const txt = (id, value) => {
  $(id).textContent = String(value);
};
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function icon(name) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS(node.namespaceURI, "use");
  use.setAttribute("href", "#i-" + name);
  node.append(use);
  node.setAttribute("aria-hidden", "true");
  return node;
}
function log(message) {
  $("logs").prepend(el("p", `${new Date().toLocaleTimeString("en-GB")} · ${message}`));
  while ($("logs").children.length > 40) $("logs").lastElementChild.remove();
}
function banner(message, kind = "") {
  txt("banner", message);
  $("banner").className = "notice-banner " + kind;
  log(message);
}
function setBadge(id, text, kind) {
  txt(id, text);
  $(id).className = "badge " + kind;
}
function value(id, amount, suffix = "") {
  txt(id, C.format(amount) + suffix);
  $(id).title = exact(amount) + suffix;
}
function details(id, rows) {
  const node = $(id);
  node.replaceChildren();
  for (const [label, content] of rows) node.append(el("dt", label), el("dd", String(content)));
}
function navigate() {
  const names = {
    overview: "Overview",
    shop: "Reward store",
    activity: "Activity",
    admin: "Administration",
  };
  const selected = Object.hasOwn(names, location.hash.slice(1))
    ? location.hash.slice(1)
    : "overview";
  document.querySelectorAll("[data-view]").forEach((node) => {
    node.hidden = node.dataset.view !== selected;
  });
  document.querySelectorAll("[data-nav]").forEach((node) => {
    if (node.dataset.nav === selected) node.setAttribute("aria-current", "page");
    else node.removeAttribute("aria-current");
  });
  txt("pageName", names[selected]);
  document.title = `${names[selected]} · Campus Rewards`;
}
function readableError(error) {
  if (error?.code === 4001 || error?.code === "ACTION_REJECTED")
    return "You cancelled the wallet request. No new transaction was submitted by this step.";
  if (error?.code === -32002 || error?.info?.error?.code === -32002)
    return "A wallet request is already open. Open MetaMask to complete or cancel it.";
  let parsed;
  const candidates = [
    error?.data,
    error?.error?.data,
    error?.info?.error?.data,
    error?.info?.error?.data?.result,
    error?.cause?.data,
  ];
  for (const data of candidates)
    if (typeof data === "string" && data.startsWith("0x")) {
      for (const contract of [S.token, S.store]) {
        try {
          parsed = contract?.interface.parseError(data);
          if (parsed) break;
        } catch {}
      }
      if (parsed) break;
    }
  const errors = {
    AccessControlUnauthorizedAccount: "This account does not have the required contract role.",
    ERC20ExceededCap: "This reward would exceed the maximum supply of 1,000,000 CRT.",
    ERC20InsufficientBalance: "The account does not have enough CRT.",
    ERC20InsufficientAllowance:
      "The store allowance is insufficient. Approve the required CRT before redeeming.",
    EnforcedPause: "This operation is paused by an administrator.",
    ExpectedPause: "This contract is already active.",
    ERC20InvalidReceiver: "The recipient address is not valid.",
    ReentrancyGuardReentrantCall: "The contract rejected a repeated call during this transaction.",
  };
  if (parsed && errors[parsed.name]) return errors[parsed.name];
  if (parsed?.name === "Error") return parsed.args[0];
  const raw = error?.reason || error?.shortMessage || error?.message || String(error);
  if (/insufficient funds/i.test(raw))
    return "This wallet needs Ganache test ETH to pay the gas fee.";
  if (/Failed to fetch|NETWORK_ERROR|ECONNREFUSED|timeout|fetch failed/i.test(raw))
    return "The local network is unavailable. Open the saved Ganache workspace, then check the connection.";
  return raw.slice(0, 350);
}
function renderControls() {
  const base = S.online && !!S.address && !!S.wallet && !S.busy;
  const permission = {
    wallet: base,
    transfer: base && !S.tokenPaused,
    rewarder: base && S.roles.rewarder && !S.tokenPaused,
    manager: base && S.roles.manager,
    treasury: base && S.roles.manager && !S.tokenPaused,
    tokenPauser: base && S.roles.tokenPauser,
    storePauser: base && S.roles.storePauser,
    redeem: base && !S.tokenPaused && !S.storePaused,
  };
  document.querySelectorAll("[data-write]").forEach((node) => {
    node.disabled = !permission[node.dataset.write] || node.dataset.unavailable === "true";
    node.title = !S.address
      ? "Connect your wallet first."
      : !S.online
        ? "Reconnect to the local network."
        : S.busy
          ? "Finish the current transaction first."
          : node.disabled
            ? "Unavailable for this account or current contract state."
            : "";
  });
  $("pauseToken").disabled ||= S.tokenPaused;
  $("unpauseToken").disabled ||= !S.tokenPaused;
  $("pauseStore").disabled ||= S.storePaused;
  $("unpauseStore").disabled ||= !S.storePaused;
  $("revokeAllowance").disabled ||= S.allowance === 0n;
  $("copyWallet").disabled = !S.address;
  $("connectWallet").disabled = S.busy;
  $("loadMoreItems").disabled = S.busy || S.refreshing;
  $("confirmReview").disabled = S.busy;
}
function clearWallet() {
  S.epoch++;
  S.address = null;
  S.roles = {};
  S.balance = 0n;
  S.allowance = 0n;
  S.wallet?.destroy();
  S.wallet = null;
  if ($("reviewDialog").open) $("reviewDialog").close();
  S.review = null;
  txt("myBalance", "—");
  txt("allowanceValue", "—");
  txt("ethBalance", "—");
  txt("connectLabel", "Connect wallet");
  txt("walletAddress", "No wallet connected");
  txt("fullWallet", "Not connected");
  txt("balanceHint", "Connect your wallet to see your rewards.");
  setBadge("roleStatus", "Guest view", "neutral");
  setBadge("adminStatus", "Connect an authorized wallet", "neutral");
  setBadge("shopBalance", "Connect a wallet to redeem", "neutral");
  renderControls();
  renderEvents();
}
async function connectWallet(interactive = true) {
  if (!wallet) {
    if (interactive) banner("Open this page in a browser with MetaMask installed.", "warn");
    return;
  }
  clearWallet();
  const epoch = S.epoch;
  try {
    const accounts = await wallet.request({
      method: interactive ? "eth_requestAccounts" : "eth_accounts",
    });
    if (!accounts.length || epoch !== S.epoch) return;
    const chain = Number(BigInt(await wallet.request({ method: "eth_chainId" })));
    if (chain !== S.config.chainId)
      throw new Error(
        `Your wallet is on chain ${chain}. Select Ganache (chain ${S.config.chainId}) from the connection menu.`,
      );
    const browser = new ethers.BrowserProvider(wallet, "any", { cacheTimeout: 0 });
    const signer = await browser.getSigner(accounts[0]);
    const codes = await Promise.all([
      browser.getCode(S.config.tokenAddress),
      browser.getCode(S.config.storeAddress),
    ]);
    if (codes.some((code) => code === "0x")) {
      browser.destroy();
      throw new Error(
        "The wallet cannot find these contracts. Check its Ganache RPC endpoint and the saved workspace.",
      );
    }
    if (epoch !== S.epoch) {
      browser.destroy();
      return;
    }
    S.wallet = browser;
    S.address = ethers.getAddress(accounts[0]);
    S.signer = signer;
    txt("connectLabel", C.short(S.address));
    txt("walletAddress", S.address);
    txt("fullWallet", S.address);
    await refresh();
    if (epoch === S.epoch)
      banner("Wallet connected. Review each action here, then confirm it in MetaMask.", "good");
  } catch (error) {
    if (epoch === S.epoch) {
      clearWallet();
      banner(readableError(error), "bad");
    }
  }
}
async function switchNetwork() {
  if (!wallet) return banner("MetaMask is not available in this browser.", "warn");
  try {
    const chainId = ethers.toQuantity(S.config.chainId);
    try {
      await wallet.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
    } catch (error) {
      if (Number(error.code) !== 4902) throw error;
      await wallet.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId,
            chainName: "Ganache Local",
            rpcUrls: [S.config.rpcUrl],
            nativeCurrency: { name: "Test ETH", symbol: "ETH", decimals: 18 },
          },
        ],
      });
    }
    $("networkDialog").close();
    await connectWallet();
  } catch (error) {
    banner(readableError(error), "bad");
  }
}
async function openNetwork() {
  S.online = false;
  renderControls();
  try {
    if (!S.config) {
      const files = await Promise.all(
        ["deployment.json", "abi/CampusToken.json", "abi/RewardStore.json"].map(async (file) => {
          const r = await fetch(file, { cache: "no-store" });
          if (!r.ok) throw new Error(`Missing ${file}. Run the deployment setup first.`);
          return r.json();
        }),
      );
      [S.config, S.tokenAbi, S.storeAbi] = files;
      C.address(S.config.tokenAddress);
      C.address(S.config.storeAddress);
      if (!Number.isSafeInteger(S.config.chainId) || S.config.chainId <= 0)
        throw new Error("Invalid deployment Chain ID.");
      for (const [id, text] of [
        ["chainId", S.config.chainId],
        ["rpcUrl", S.config.rpcUrl],
        ["tokenAddress", S.config.tokenAddress],
        ["storeAddress", S.config.storeAddress],
        ["adminAddress", S.config.admin],
      ])
        txt(id, text);
    }
    const response = await fetch(S.config.rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }),
      signal: AbortSignal.timeout(7000),
    });
    const data = await response.json();
    if (Number(BigInt(data.result)) !== S.config.chainId)
      throw new Error(
        "The RPC Chain ID differs from deployment.json. Open the correct Ganache workspace.",
      );
    S.provider?.destroy();
    const req = new ethers.FetchRequest(S.config.rpcUrl);
    req.timeout = 8000;
    S.provider = new ethers.JsonRpcProvider(req, S.config.chainId, {
      staticNetwork: true,
      cacheTimeout: 0,
    });
    S.token = new ethers.Contract(S.config.tokenAddress, S.tokenAbi, S.provider);
    S.store = new ethers.Contract(S.config.storeAddress, S.storeAbi, S.provider);
    const [tokenCode, storeCode, linked, symbol, decimals, cap] = await Promise.all([
      S.provider.getCode(S.config.tokenAddress),
      S.provider.getCode(S.config.storeAddress),
      S.store.token(),
      S.token.symbol(),
      S.token.decimals(),
      S.token.cap(),
    ]);
    if (
      tokenCode === "0x" ||
      storeCode === "0x" ||
      linked.toLowerCase() !== S.config.tokenAddress.toLowerCase() ||
      symbol !== "CRT" ||
      decimals !== 18n ||
      cap !== ethers.parseEther("1000000")
    )
      throw new Error(
        "The saved deployment does not match this network. Open the original workspace and verify the deployment.",
      );
    S.cap = cap;
    S.events = [];
    S.oldestBlock = null;
    S.lastEventBlock = null;
    S.online = true;
    await refresh();
    if (!S.online) return;
    banner("Ganache is connected. Browse the store, or connect your wallet to use your rewards.");
    if (!S.address) await connectWallet(false);
  } catch (error) {
    S.online = false;
    S.provider?.destroy();
    S.provider = null;
    txt("networkState", "Ganache unavailable");
    $("networkDot").className = "status-dot offline";
    banner(readableError(error), "bad");
    renderControls();
  }
}
async function refresh() {
  if (!S.provider) return;
  if (S.refreshing) {
    S.refreshQueued = true;
    return;
  }
  S.refreshing = true;
  const epoch = S.epoch;
  const address = S.address;
  try {
    const block = await S.provider.getBlockNumber();
    const opts = { blockTag: block };
    const [supply, pausedToken, pausedStore, nextId, treasury] = await Promise.all([
      S.token.totalSupply(opts),
      S.token.paused(opts),
      S.store.paused(opts),
      S.store.nextItemId(opts),
      S.token.balanceOf(S.config.storeAddress, opts),
    ]);
    S.supply = supply;
    S.tokenPaused = pausedToken;
    S.storePaused = pausedStore;
    S.treasury = treasury;
    S.latestBlock = block;
    if (nextId > BigInt(Number.MAX_SAFE_INTEGER))
      throw new Error("The item catalog exceeds this interface's supported range.");
    S.nextId = Number(nextId);
    const count = Math.min(S.nextId - 1, S.itemLimit);
    S.items = await Promise.all(
      Array.from({ length: count }, async (_, index) => {
        const item = await S.store.items(index + 1, opts);
        return {
          id: index + 1,
          name: item.name,
          price: item.price,
          stock: item.stock,
          active: item.active,
        };
      }),
    );
    if (address && epoch === S.epoch) {
      const [
        balance,
        allowance,
        eth,
        rewarder,
        manager,
        tokenPauser,
        storePauser,
        tokenAdmin,
        storeAdmin,
      ] = await Promise.all([
        S.token.balanceOf(address, opts),
        S.token.allowance(address, S.config.storeAddress, opts),
        S.provider.getBalance(address, block),
        S.token.hasRole(ethers.id("REWARDER_ROLE"), address, opts),
        S.store.hasRole(ethers.id("STORE_MANAGER_ROLE"), address, opts),
        S.token.hasRole(ethers.id("PAUSER_ROLE"), address, opts),
        S.store.hasRole(ethers.id("PAUSER_ROLE"), address, opts),
        S.token.hasRole(ethers.ZeroHash, address, opts),
        S.store.hasRole(ethers.ZeroHash, address, opts),
      ]);
      if (epoch === S.epoch) {
        S.balance = balance;
        S.allowance = allowance;
        S.roles = { rewarder, manager, tokenPauser, storePauser, tokenAdmin, storeAdmin };
        value("myBalance", balance);
        value("allowanceValue", allowance, " CRT");
        value("ethBalance", eth, " ETH");
        txt("balanceHint", "Available to transfer or redeem.");
        const roles = [
          rewarder && "Rewarder",
          manager && "Store manager",
          (tokenPauser || storePauser) && "Pauser",
        ].filter(Boolean);
        setBadge(
          "roleStatus",
          tokenAdmin && storeAdmin ? "Administrator" : roles.join(" · ") || "Student",
          roles.length ? "good" : "neutral",
        );
        setBadge(
          "adminStatus",
          roles.join(" · ") || "View only",
          roles.length ? "good" : "neutral",
        );
        setBadge("shopBalance", `${C.format(balance)} CRT available`, "good");
      }
    }
    S.online = true;
    txt("networkState", "Ganache connected");
    $("networkDot").className = "status-dot online";
    value("totalSupply", supply);
    value("supplyCap", S.cap, " CRT");
    value("treasuryBalance", treasury);
    const pct = Number((supply * 10000n) / S.cap) / 100;
    $("supplyProgress").style.width = `${pct}%`;
    $("supplyTrack").setAttribute("aria-valuenow", pct);
    $("supplyTrack").title = `${exact(supply)} / ${exact(S.cap)} CRT`;
    setBadge("tokenStatus", pausedToken ? "Paused" : "Active", pausedToken ? "warn" : "good");
    txt("storeStatus", pausedStore ? "Store temporarily closed" : "Store open for redemptions");
    $("storeDot").className = "status-dot " + (pausedStore ? "offline" : "online");
    txt("adminTokenState", pausedToken ? "Token · Paused" : "Token · Active");
    txt("adminStoreState", pausedStore ? "Store · Closed" : "Store · Open");
    const available = S.items.filter((item) => item.active && item.stock > 0n).length;
    txt("itemCount", available + (count < S.nextId - 1 ? "+" : ""));
    txt("navItemCount", S.nextId - 1);
    txt("lastUpdated", `Verified at block ${block} · ${new Date().toLocaleString("en-GB")}`);
    renderCatalog();
    renderInventory();
    try {
      await loadEvents(false);
    } catch {
      txt("eventRange", "Could not load event history. Refresh to retry.");
    }
  } catch (error) {
    S.online = false;
    txt("networkState", "Connection interrupted");
    $("networkDot").className = "status-dot offline";
    banner(readableError(error), "bad");
  } finally {
    S.refreshing = false;
    renderControls();
    if (S.refreshQueued) {
      S.refreshQueued = false;
      setTimeout(() => safe(refresh), 0);
    }
  }
}
function productArt(index) {
  const drawings = [
    '<ellipse cx="80" cy="123" rx="47" ry="6" fill="#bbcba7" stroke="none"/><path d="M48 22h65v94H48c-9 0-14-5-14-12V35c0-8 5-13 14-13Z" fill="#f7f9ed" stroke="#4f6c48"/><path d="M48 22v94M34 103c0-7 6-10 14-10h65" stroke="#4f6c48"/><path d="M59 46h39M59 54h27" stroke="#94a77c"/><rect x="94" y="22" width="8" height="51" fill="#8ba46a" stroke="none"/>',
    '<ellipse cx="80" cy="114" rx="54" ry="7" fill="#d5caad" stroke="none"/><path d="M26 39h108v22a12 12 0 0 0 0 24v22H26V85a12 12 0 0 0 0-24Z" fill="#fffbef" stroke="#8d7547"/><path d="M106 43v14m0 11v10m0 11v14" stroke="#b39c6c" stroke-dasharray="3 4"/><circle cx="68" cy="73" r="20" fill="#e8dfc7" stroke="none"/><path d="m60 73 6 6 12-14" stroke="#8d7547" stroke-width="3"/>',
    '<ellipse cx="80" cy="122" rx="48" ry="6" fill="#bdccd4" stroke="none"/><path d="M106 49h12c25 0 20 43-8 43h-8" fill="none" stroke="#52798c" stroke-width="7"/><path d="M42 40h66v56c0 29-66 29-66 0Z" fill="#f9fbfc" stroke="#52798c"/><ellipse cx="75" cy="40" rx="33" ry="8" fill="#dae5eb" stroke="#52798c"/><path d="m59 75 16-9 16 9-16 9zM64 81v12h22V81" stroke="#78966d"/>',
    '<ellipse cx="80" cy="124" rx="49" ry="6" fill="#d2c5ba" stroke="none"/><path d="m58 23-30 17 13 27 12-7v59h55V60l12 7 13-27-29-17c-7 16-38 16-46 0Z" fill="#f7f5f0" stroke="#8b7867"/><path d="M58 23c0 25 46 25 46 0" stroke="#b6a18d"/><path d="m65 70 15-8 15 8-15 8zM70 76v10h20V76" stroke="#648166"/>',
  ];
  const wrapper = el("div", undefined, "product-art");
  wrapper.dataset.kind = index % 4;
  // Only static, authored SVG is inserted as markup; chain data always uses textContent.
  wrapper.innerHTML = `<svg viewBox="0 0 160 140" aria-hidden="true">${drawings[index % 4]}</svg>`;
  return wrapper;
}
function renderCatalog() {
  const query = $("itemSearch").value.trim().toLowerCase();
  const onlyAvailable = $("itemFilter").value === "available";
  const matching = S.items.filter(
    (item) =>
      (!onlyAvailable || (item.active && item.stock > 0n)) &&
      (!query || item.name.toLowerCase().includes(query) || String(item.id) === query),
  );
  const container = $("catalog");
  const quantities = new Map(
    [...container.querySelectorAll("input[data-quantity]")].map((n) => [
      n.dataset.quantity,
      n.value,
    ]),
  );
  container.replaceChildren();
  for (const item of matching) {
    const card = el("article", undefined, "product-card");
    card.dataset.itemId = item.id;
    const art = productArt(item.id - 1);
    art.append(
      el(
        "span",
        !item.active ? "Hidden" : item.stock === 0n ? "Out of stock" : "Campus collection",
        "badge neutral",
      ),
    );
    const body = el("div", undefined, "product-body");
    const heading = el("div", undefined, "product-title");
    const price = el("span", C.format(item.price), "product-price");
    price.title = exact(item.price) + " CRT";
    price.append(el("small", "CRT"));
    heading.append(el("h3", item.name), price);
    const actions = el("div", undefined, "product-actions");
    const input = el("input");
    input.type = "number";
    input.min = "1";
    input.step = "1";
    input.max = item.stock.toString();
    input.value = quantities.get(String(item.id)) || "1";
    input.dataset.quantity = item.id;
    input.setAttribute("aria-label", `Quantity for ${item.name}`);
    const button = el("button", "Review order", "button primary");
    button.type = "button";
    button.dataset.write = "redeem";
    button.dataset.unavailable = String(!item.active || item.stock === 0n);
    button.addEventListener("click", () =>
      safe(() => reviewPurchase(item.id, C.integer(input.value))),
    );
    const total = el("p", "", "product-total");
    const updateTotal = () => {
      try {
        total.textContent = `Order total: ${C.format(item.price * C.integer(input.value))} CRT`;
      } catch {
        total.textContent = "Enter a positive whole quantity.";
      }
    };
    input.addEventListener("input", updateTotal);
    updateTotal();
    actions.append(input, button);
    body.append(
      el("div", `REWARD ${String(item.id).padStart(2, "0")}`, "product-meta"),
      heading,
      el("p", `${item.stock} in stock`, "product-stock"),
      actions,
      total,
    );
    card.append(art, body);
    container.append(card);
  }
  if (!matching.length)
    container.append(el("div", "No rewards match this selection.", "empty-state"));
  txt(
    "catalogCount",
    `${matching.length} shown · ${S.items.length} of ${Math.max(0, (S.nextId || 1) - 1)} listed items loaded. Search applies to loaded items.`,
  );
  $("loadMoreItems").hidden = S.items.length >= (S.nextId || 1) - 1;
  renderControls();
}
function renderInventory() {
  const selected = $("managedItem").value;
  $("managedItem").replaceChildren(el("option", "Select an item"));
  $("managedItem").firstChild.value = "";
  for (const item of S.items) {
    const option = el("option", `#${item.id} · ${item.name}`);
    option.value = item.id;
    $("managedItem").append(option);
  }
  $("managedItem").value = selected;
  managementInfo();
}
function managementInfo() {
  const item = S.items.find((i) => String(i.id) === $("managedItem").value);
  const operation = $("itemOperation").value;
  $("managementValueField").hidden = ["hide", "activate"].includes(operation);
  $("managementValue").required = !$("managementValueField").hidden;
  txt("managementValueLabel", operation === "price" ? "New price in CRT" : "Quantity to add");
  txt(
    "managedItemInfo",
    item
      ? `${exact(item.price)} CRT · ${item.stock} in stock · ${item.active ? "Active" : "Hidden"}`
      : "Select an item to view its current price and stock.",
  );
}
function describeEvent(event) {
  const a = event.args;
  const name = event.name;
  const f = (n) => C.format(BigInt(n));
  const short = C.short;
  switch (name) {
    case "Transfer":
      return a.from === ethers.ZeroAddress
        ? `${f(a.value)} CRT minted to ${short(a.to)}`
        : `${short(a.from)} sent ${f(a.value)} CRT to ${short(a.to)}`;
    case "RewardIssued":
      return `${short(a.student)} received ${f(a.amount)} CRT · ${a.reason}`;
    case "Approval":
      return `${short(a.owner)} approved ${f(a.value)} CRT for ${short(a.spender)}`;
    case "RewardRedeemed":
      return `Order #${a.orderId} · ${short(a.student)} · item #${a.itemId} × ${a.quantity} · ${f(a.totalPrice)} CRT`;
    case "ItemListed":
      return `#${a.itemId} ${a.name} · ${f(a.price)} CRT · ${a.stock} units`;
    case "ItemRestocked":
      return `Item #${a.itemId} · +${a.additional} units · stock ${a.newStock}`;
    case "ItemPriceUpdated":
      return `Item #${a.itemId} · ${f(a.oldPrice)} to ${f(a.newPrice)} CRT`;
    case "ItemStatusChanged":
      return `Item #${a.itemId} · ${a.active === "true" ? "Activated" : "Hidden"}`;
    case "TreasuryWithdrawal":
      return `${f(a.amount)} CRT withdrawn to ${short(a.recipient)}`;
    case "Paused":
    case "Unpaused":
      return `${event.contract} ${name === "Paused" ? "paused" : "resumed"} by ${short(a.account)}`;
    case "RoleGranted":
    case "RoleRevoked":
      return `${event.contract} · ${name === "RoleGranted" ? "Granted" : "Revoked"} role for ${short(a.account)}`;
    default:
      return event.contract;
  }
}
async function loadEvents(older) {
  const earliest = Number(S.config.deployBlock || 0);
  const latest = S.latestBlock;
  const to = older ? S.oldestBlock - 1 : latest;
  const from = Math.max(
    earliest,
    older ? to - 999 : S.oldestBlock === null ? latest - 999 : (S.lastEventBlock ?? S.oldestBlock),
  );
  if (to < earliest) return;
  const logs = [];
  for (let start = from; start <= to; start += 1000)
    logs.push(
      ...(await S.provider.getLogs({
        address: [S.config.tokenAddress, S.config.storeAddress],
        fromBlock: start,
        toBlock: Math.min(to, start + 999),
      })),
    );
  if (!older) S.lastEventBlock = latest;
  const parsed = logs.flatMap((entry) => {
    const contract =
      entry.address.toLowerCase() === S.config.tokenAddress.toLowerCase() ? S.token : S.store;
    try {
      const decoded = contract.interface.parseLog(entry);
      if (!decoded) return [];
      const args = {};
      decoded.fragment.inputs.forEach((input, i) => {
        args[input.name] = String(decoded.args[i]);
      });
      return [
        {
          name: decoded.name,
          args,
          contract: contract === S.token ? "CampusToken" : "RewardStore",
          blockNumber: entry.blockNumber,
          index: entry.index,
          transactionHash: entry.transactionHash,
        },
      ];
    } catch {
      return [];
    }
  });
  const merged = new Map(
    S.events.map((event) => [event.transactionHash + ":" + event.index, event]),
  );
  parsed.forEach((event) => merged.set(event.transactionHash + ":" + event.index, event));
  S.events = [...merged.values()].sort(
    (a, b) => b.blockNumber - a.blockNumber || b.index - a.index,
  );
  S.oldestBlock = Math.min(S.oldestBlock ?? from, from);
  renderEvents();
}
function hashButton(event) {
  const button = el("button", C.short(event.transactionHash), "hash-button");
  button.type = "button";
  button.title = event.transactionHash;
  button.addEventListener("click", () => safe(() => showReceipt(event.transactionHash)));
  return button;
}
function renderEvents() {
  const filter = $("eventFilter").value;
  const rewards = ["Transfer", "RewardIssued", "Approval"];
  const filtered = S.events.filter(
    (event) =>
      filter === "all" ||
      (filter === "mine" &&
        S.address &&
        Object.values(event.args).some((v) => v.toLowerCase() === S.address.toLowerCase())) ||
      (filter === "rewards" && rewards.includes(event.name)) ||
      (filter === "orders" && event.name === "RewardRedeemed") ||
      (filter === "admin" && !rewards.includes(event.name) && event.name !== "RewardRedeemed"),
  );
  $("events").replaceChildren();
  for (const event of filtered.slice(0, 250)) {
    const row = el("tr");
    const label = el("td");
    label.append(el("b", event.name, "event-label"));
    const hash = el("td");
    hash.append(hashButton(event));
    row.append(
      label,
      el("td", describeEvent(event), "event-description"),
      el("td", String(event.blockNumber), "block"),
      hash,
    );
    $("events").append(row);
  }
  $("eventsEmpty").hidden = filtered.length > 0;
  txt(
    "eventRange",
    S.oldestBlock === null
      ? "No event range loaded."
      : `Blocks ${S.oldestBlock}–${S.latestBlock} · ${S.events.length} loaded events · ${Math.min(filtered.length, 250)} shown${filtered.length > 250 ? " (table limited to 250; export includes all loaded events)" : ""}`,
  );
  $("loadOlderEvents").hidden =
    S.oldestBlock === null || S.oldestBlock <= Number(S.config?.deployBlock || 0);
  $("recentActivity").replaceChildren();
  const recent = S.events
    .filter((event) => !["RoleGranted", "Approval"].includes(event.name))
    .slice(0, 4);
  for (const event of recent) {
    const row = el("div", undefined, "activity-row");
    const image = el("span", undefined, "activity-icon");
    image.append(icon(event.name === "RewardRedeemed" ? "bag" : "coins"));
    const copy = el("div", undefined, "event-copy");
    copy.append(
      el("b", event.name.replace(/([a-z])([A-Z])/g, "$1 $2")),
      el("p", describeEvent(event)),
    );
    row.append(
      image,
      copy,
      el("span", `Block ${event.blockNumber}`, "event-block"),
      hashButton(event),
    );
    $("recentActivity").append(row);
  }
  if (!recent.length)
    $("recentActivity").append(el("div", "Confirmed activity will appear here.", "empty-state"));
}
async function showReceipt(hash) {
  const receipt = await S.provider.getTransactionReceipt(hash);
  if (!receipt)
    throw new Error(
      "The receipt is unavailable. Check that the original Ganache workspace is open.",
    );
  const rows = [
    ["Transaction hash", hash],
    ["Result", receipt.status === 1 ? "Confirmed" : "Reverted"],
    ["Block", receipt.blockNumber],
    ["From", receipt.from],
    ["To", receipt.to || "Contract creation"],
    ["Gas used", receipt.gasUsed.toString()],
    ["Transaction fee", exact(receipt.fee) + " test ETH"],
  ];
  const related = S.events.filter((event) => event.transactionHash === hash);
  for (const event of related)
    for (const [name, value] of Object.entries(event.args))
      rows.push([`${event.name} · ${name}`, value]);
  details("receiptDetails", rows);
  S.receiptHash = hash;
  $("receiptDialog").showModal();
}
async function safe(fn) {
  try {
    await fn();
  } catch (error) {
    banner(readableError(error), "bad");
  }
}
function requireWallet() {
  if (!S.online || !S.address || !S.wallet || S.busy)
    throw new Error(
      S.busy
        ? "A transaction is already in progress."
        : "Connect your wallet to the verified Ganache deployment first.",
    );
}
function review(title, description, rows, action, note) {
  requireWallet();
  S.review = { epoch: S.epoch, address: S.address, action };
  txt("reviewTitle", title);
  txt("reviewDescription", description);
  details("reviewDetails", [["Signing account", S.address], ...rows]);
  txt(
    "reviewNote",
    note || "MetaMask will ask you to sign. No transaction is sent until you confirm there.",
  );
  $("reviewDialog").showModal();
}
async function guard(session) {
  if (session.epoch !== S.epoch || !S.wallet || !S.online)
    throw new Error(
      "The wallet or network changed. Review the action again with the current account.",
    );
  const [accounts, chain] = await Promise.all([
    wallet.request({ method: "eth_accounts" }),
    wallet.request({ method: "eth_chainId" }),
  ]);
  if (
    accounts[0]?.toLowerCase() !== session.address.toLowerCase() ||
    Number(BigInt(chain)) !== S.config.chainId
  )
    throw new Error(
      "The signing account or network changed. Reconnect and review the action again.",
    );
}
async function send(session, label, createTransaction) {
  await guard(session);
  txt("progressTitle", label);
  txt("progressDetail", "Confirm this transaction in MetaMask.");
  const transaction = await createTransaction();
  log(`${label} submitted: ${transaction.hash}`);
  txt("progressDetail", "Submitted. Waiting for confirmation on Ganache…");
  let receipt;
  try {
    receipt = await transaction.wait();
  } catch (error) {
    if (error.code === "TRANSACTION_REPLACED" && !error.cancelled && error.receipt)
      receipt = error.receipt;
    else throw error;
  }
  if (!receipt || receipt.status !== 1) throw new Error(`${label} reverted.`);
  log(
    `${label} confirmed · block ${receipt.blockNumber} · gas ${receipt.gasUsed} · ${receipt.hash}`,
  );
  return receipt;
}
async function confirmReview() {
  const session = S.review;
  if (!session || S.busy) return;
  S.review = null;
  $("reviewDialog").close();
  S.busy = true;
  $("transactionProgress").hidden = false;
  renderControls();
  try {
    await guard(session);
    const receipt = await session.action(session);
    banner(
      `Confirmed at block ${receipt.blockNumber} · ${receipt.gasUsed} gas. Open Activity to inspect the receipt.`,
      "good",
    );
  } catch (error) {
    banner(readableError(error), "bad");
  } finally {
    S.busy = false;
    $("transactionProgress").hidden = true;
    await refresh();
    renderControls();
  }
}
async function reviewPurchase(id, quantity) {
  requireWallet();
  const [item, balance, tokenPaused, storePaused] = await Promise.all([
    S.store.items(id),
    S.token.balanceOf(S.address),
    S.token.paused(),
    S.store.paused(),
  ]);
  const total = C.validatePurchase(item, quantity, balance, tokenPaused, storePaused);
  review(
    "Review your reward",
    "Check your order before opening MetaMask.",
    [
      ["Item", item.name],
      ["Quantity", quantity],
      ["Unit price", exact(item.price) + " CRT"],
      ["Total", exact(total) + " CRT"],
    ],
    async (session) => {
      const token = S.token.connect(S.signer);
      const store = S.store.connect(S.signer);
      async function checkQuote() {
        await guard(session);
        const [current, funds, pausedT, pausedS] = await Promise.all([
          S.store.items(id),
          S.token.balanceOf(session.address),
          S.token.paused(),
          S.store.paused(),
        ]);
        if (current.price !== item.price)
          throw new Error("The price changed. Review the new order total before continuing.");
        C.validatePurchase(current, quantity, funds, pausedT, pausedS);
      }
      await checkQuote();
      if ((await S.token.allowance(session.address, S.config.storeAddress)) < total)
        await send(session, "Step 1 of 2 · Approve CRT", () =>
          token.approve(S.config.storeAddress, total),
        );
      // Never submit a second transaction for a different account after approval.
      await checkQuote();
      return send(session, "Redeem your reward", () => store.redeem(id, quantity));
    },
    "If allowance is insufficient, approve the exact total first, then confirm redemption. If you cancel redemption, its approval remains until spent or revoked. The contract charges the current price at execution.",
  );
}
function form(id, fn) {
  $(id).addEventListener("submit", (event) => {
    event.preventDefault();
    safe(fn);
  });
}
form("transferForm", () => {
  requireWallet();
  const to = C.address($("transferTo").value),
    amount = C.amount($("transferAmount").value);
  if (amount > S.balance) throw new Error("Your CRT balance is too low for this transfer.");
  review(
    "Review transfer",
    "Send campus points to another wallet.",
    [
      ["Recipient", to],
      ["Amount", exact(amount) + " CRT"],
    ],
    (session) =>
      send(session, "Transfer CRT", () => S.token.connect(S.signer).transfer(to, amount)),
  );
});
form("issueForm", () => {
  requireWallet();
  if (!S.roles.rewarder) throw new Error("This account does not have the rewarder role.");
  const to = C.address($("rewardTo").value),
    amount = C.amount($("rewardAmount").value),
    reason = $("rewardReason").value.trim();
  if (!reason) throw new Error("Enter the reason for this reward.");
  if (S.supply + amount > S.cap)
    throw new Error("This reward would exceed the 1,000,000 CRT supply cap.");
  review(
    "Review reward",
    "Issue new CRT for a campus contribution.",
    [
      ["Student", to],
      ["Amount", exact(amount) + " CRT"],
      ["Reason", reason],
    ],
    (session) =>
      send(session, "Issue reward", () =>
        S.token.connect(S.signer).issueReward(to, amount, reason),
      ),
  );
});
form("addItemForm", () => {
  requireWallet();
  if (!S.roles.manager) throw new Error("This account does not have the store manager role.");
  const name = $("productName").value.trim(),
    price = C.amount($("productPrice").value),
    stock = C.integer($("productStock").value);
  if (!name) throw new Error("Enter an item name.");
  review(
    "Review new item",
    "Add this reward to the store catalog.",
    [
      ["Name", name],
      ["Price", exact(price) + " CRT"],
      ["Stock", stock],
    ],
    (session) =>
      send(session, "List item", () => S.store.connect(S.signer).addItem(name, price, stock)),
  );
});
form("manageItemForm", () => {
  requireWallet();
  if (!S.roles.manager) throw new Error("This account does not have the store manager role.");
  const id = C.integer($("managedItem").value),
    operation = $("itemOperation").value,
    item = S.items.find((i) => BigInt(i.id) === id);
  if (!item) throw new Error("Select an item.");
  let method, argument, label;
  if (operation === "restock") {
    method = "restockItem";
    argument = C.integer($("managementValue").value);
    label = `Add ${argument} units`;
  } else if (operation === "price") {
    method = "updateItemPrice";
    argument = C.amount($("managementValue").value);
    label = `Set price to ${exact(argument)} CRT`;
  } else {
    method = "setItemActive";
    argument = operation === "activate";
    label = argument ? "Activate item" : "Hide item";
    if (item.active === argument) throw new Error("This item already has the selected status.");
  }
  review(
    "Review inventory update",
    "Changes take effect when the transaction is confirmed.",
    [
      ["Item", `#${id} · ${item.name}`],
      ["Action", label],
    ],
    (session) => send(session, label, () => S.store.connect(S.signer)[method](id, argument)),
  );
});
form("withdrawForm", () => {
  requireWallet();
  if (!S.roles.manager) throw new Error("This account does not have the store manager role.");
  const to = C.address($("withdrawTo").value),
    amount = C.amount($("withdrawAmount").value);
  if (amount > S.treasury) throw new Error("The treasury does not have enough CRT.");
  review(
    "Review treasury withdrawal",
    "Move collected CRT from the store to the recipient.",
    [
      ["Recipient", to],
      ["Amount", exact(amount) + " CRT"],
    ],
    (session) =>
      send(session, "Withdraw treasury CRT", () =>
        S.store.connect(S.signer).withdrawRevenue(to, amount),
      ),
  );
});
for (const [id, contract, method, label] of [
  ["pauseToken", "token", "pause", "Pause token"],
  ["unpauseToken", "token", "unpause", "Resume token"],
  ["pauseStore", "store", "pauseStore", "Close store"],
  ["unpauseStore", "store", "unpauseStore", "Open store"],
])
  $(id).addEventListener("click", () =>
    safe(() =>
      review(
        label,
        contract === "token"
          ? "Token pause affects minting, transfers and redemption payments. Approvals remain possible."
          : "Store pause affects redemptions. Inventory management and treasury withdrawals retain their own permissions.",
        [
          ["Contract", contract === "token" ? S.config.tokenAddress : S.config.storeAddress],
          ["Action", label],
        ],
        (session) => send(session, label, () => S[contract].connect(S.signer)[method]()),
      ),
    ),
  );
$("revokeAllowance").addEventListener("click", () =>
  safe(() =>
    review(
      "Revoke store allowance",
      "Set the store spending permission to zero.",
      [
        ["Spender", S.config.storeAddress],
        ["New allowance", "0 CRT"],
      ],
      (session) =>
        send(session, "Revoke allowance", () =>
          S.token.connect(S.signer).approve(S.config.storeAddress, 0),
        ),
    ),
  ),
);
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    banner("Copied to clipboard.", "good");
  } catch {
    banner(
      "Clipboard access was denied. Select and copy the address from the connection or transaction details.",
      "warn",
    );
  }
}
$("connectWallet").addEventListener("click", () =>
  safe(() => (S.config ? connectWallet() : openNetwork())),
);
$("networkButton").addEventListener("click", () => $("networkDialog").showModal());
$("switchNetwork").addEventListener("click", () =>
  safe(() => (S.config ? switchNetwork() : openNetwork())),
);
$("retryConnection").addEventListener("click", () => {
  $("networkDialog").close();
  safe(openNetwork);
});
$("refresh").addEventListener("click", () => safe(() => (S.provider ? refresh() : openNetwork())));
$("copyWallet").addEventListener("click", () => copyText(S.address));
$("copyTransaction").addEventListener("click", () => copyText(S.receiptHash));
$("confirmReview").addEventListener("click", confirmReview);
for (const id of ["cancelReview", "backReview"])
  $(id).addEventListener("click", () => {
    S.review = null;
    $("reviewDialog").close();
  });
$("reviewDialog").addEventListener("cancel", () => {
  S.review = null;
});
document
  .querySelectorAll("[data-close]")
  .forEach((button) => button.addEventListener("click", () => $(button.dataset.close).close()));
$("itemSearch").addEventListener("input", renderCatalog);
$("itemFilter").addEventListener("change", renderCatalog);
$("eventFilter").addEventListener("change", renderEvents);
$("managedItem").addEventListener("change", managementInfo);
$("itemOperation").addEventListener("change", managementInfo);
$("loadMoreItems").addEventListener("click", () => {
  S.itemLimit += 12;
  safe(refresh);
});
$("loadOlderEvents").addEventListener("click", () =>
  safe(async () => {
    $("loadOlderEvents").disabled = true;
    try {
      await loadEvents(true);
    } finally {
      $("loadOlderEvents").disabled = false;
    }
  }),
);
$("exportActivity").addEventListener("click", () => {
  const data = {
    exportedAt: new Date().toISOString(),
    chainId: S.config?.chainId,
    tokenAddress: S.config?.tokenAddress,
    storeAddress: S.config?.storeAddress,
    fromBlock: S.oldestBlock,
    toBlock: S.latestBlock,
    events: S.events,
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = el("a");
  a.href = url;
  a.download = "campus-rewards-events.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
window.addEventListener("hashchange", navigate);
if (wallet?.on) {
  let changeTimer;
  const changed = () => {
    clearWallet();
    clearTimeout(changeTimer);
    banner("Wallet changed. Refreshing the connected account and permissions…");
    changeTimer = setTimeout(() => safe(() => connectWallet(false)), 100);
  };
  wallet.on("accountsChanged", changed);
  wallet.on("chainChanged", changed);
  wallet.on("disconnect", () => {
    clearWallet();
    banner("Wallet disconnected. Reconnect when ready.", "warn");
  });
}
navigate();
renderControls();
safe(openNetwork);
setInterval(() => {
  if (!document.hidden && !S.busy && !$("reviewDialog").open && S.provider) safe(refresh);
}, 15000);

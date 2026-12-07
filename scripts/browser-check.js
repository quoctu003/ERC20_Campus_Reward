/* Real Chromium + isolated Hardhat chain. An EIP-1193 test wallet replaces MetaMask
   only inside the test browser via CDP. Never changes frontend/deployment.json. */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { spawn, spawnSync } = require("node:child_process");
const { ethers } = require("ethers");
const root = path.resolve(__dirname, "..");
const rpc = "http://127.0.0.1:18546";
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];
let chain, browser, server, provider, socket;
const folder = path.join(os.tmpdir(), `campus-rewards-browser-${Date.now()}`);
const assertions = require("node:assert/strict");
async function until(fn, timeout = 20000) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (e) {
      last = e;
    }
    await pause(100);
  }
  throw new Error("Timed out: " + (last?.message || String(fn).slice(0, 150)));
}
async function rpcCall(method, params = []) {
  const r = await fetch(rpc, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(1500),
  });
  const data = await r.json();
  if (data.error) throw new Error(data.error.message);
  return data.result;
}
function stop(child) {
  if (!child?.pid) return;
  if (process.platform === "win32")
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
      stdio: "ignore",
      windowsHide: true,
    });
  else child.kill("SIGTERM");
}

async function main() {
  const chrome =
    process.env.CHROME_PATH ||
    [
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
      "/usr/bin/chromium",
      "/usr/bin/google-chrome",
    ].find((p) => fs.existsSync(p));
  if (!chrome) throw new Error("Set CHROME_PATH to a Chromium browser executable.");
  try {
    await rpcCall("eth_chainId");
    throw new Error(
      "Test port 18546 is occupied. Stop its owner before running this isolated check.",
    );
  } catch (error) {
    if (/occupied/.test(error.message)) throw error;
  }
  fs.mkdirSync(folder, { recursive: true });
  chain = spawn(
    process.execPath,
    [
      path.join(root, "node_modules/hardhat/internal/cli/cli.js"),
      "node",
      "--hostname",
      "127.0.0.1",
      "--port",
      "18546",
    ],
    { cwd: root, windowsHide: true, stdio: "ignore" },
  );
  await until(() => rpcCall("eth_chainId"));
  console.log("Isolated chain is ready.");
  provider = new ethers.JsonRpcProvider(rpc, 31337, { staticNetwork: true, cacheTimeout: 0 });
  provider.pollingInterval = 100;
  const accounts = await provider.send("eth_accounts", []);
  const admin = await provider.getSigner(accounts[0]);
  const deploy = async (name, args) => {
    const a = require(path.join(root, `artifacts/contracts/${name}.sol/${name}.json`));
    const c = await new ethers.ContractFactory(a.abi, a.bytecode, admin).deploy(...args);
    await c.waitForDeployment();
    return c;
  };
  const token = await deploy("CampusToken", [accounts[0]]);
  const store = await deploy("RewardStore", [await token.getAddress(), accounts[0]]);
  for (const [name, price, stock] of [
    ["Notebook", "10", 30],
    ["Canteen Voucher", "25", 20],
    ["Campus Mug", "45", 12],
    ["University T-shirt", "100", 8],
  ])
    await (await store.addItem(name, ethers.parseEther(price), stock)).wait();
  const config = {
    chainId: 31337,
    rpcUrl: rpc,
    tokenAddress: await token.getAddress(),
    storeAddress: await store.getAddress(),
    admin: accounts[0],
    deployBlock: 1,
  };
  console.log("Test contracts deployed.");
  server = http.createServer((req, res) => {
    // Prime a legacy cache on the same origin before loading the new page.
    const legacy = {
      "/__legacy-cache.html": [
        "text/html",
        '<!doctype html><link rel="stylesheet" href="/styles.css"><script src="/app.js"></script>Legacy cache fixture',
      ],
      "/styles.css": ["text/css", "body{background:#081320;color:white}"],
      "/app.js": ["application/javascript", "window.__legacyCacheLoaded=true;"],
    }[req.url];
    if (legacy) {
      res.writeHead(200, { "Content-Type": legacy[0], "Cache-Control": "public, max-age=86400" });
      return res.end(legacy[1]);
    }
    if (req.url.split("?")[0] === "/deployment.json") {
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(config));
    } else require("./serve")(req, res);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  browser = spawn(
    chrome,
    [
      "--headless=new",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-background-networking",
      "--disable-sync",
      "--disable-gpu",
      "--remote-debugging-port=0",
      `--user-data-dir=${path.join(folder, "profile")}`,
      "about:blank",
    ],
    { windowsHide: true, stdio: "ignore" },
  );
  const portFile = path.join(folder, "profile/DevToolsActivePort");
  const port = await until(() => {
    const value = fs.readFileSync(portFile, "utf8").split(/\r?\n/)[0];
    return /^\d+$/.test(value) && value;
  }, 25000);
  const target = await (
    await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, {
      method: "PUT",
      signal: AbortSignal.timeout(15000),
    })
  ).json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Browser socket timeout")), 15000);
    socket.onopen = () => {
      clearTimeout(timer);
      resolve();
    };
    socket.onerror = (error) => {
      clearTimeout(timer);
      reject(error);
    };
  });
  console.log("Chromium connected.");
  let id = 0;
  const pending = new Map();
  const browserErrors = [];
  socket.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.id) {
      const p = pending.get(data.id);
      if (p) {
        pending.delete(data.id);
        data.error ? p.reject(new Error(data.error.message)) : p.resolve(data.result);
      }
    } else if (data.method === "Runtime.exceptionThrown")
      browserErrors.push(
        data.params.exceptionDetails.exception?.description || data.params.exceptionDetails.text,
      );
  };
  const cdp = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const key = ++id;
      const timer = setTimeout(() => {
        pending.delete(key);
        reject(new Error(`Browser command timed out: ${method}`));
      }, 20000);
      pending.set(key, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
      socket.send(JSON.stringify({ id: key, method, params }));
    });
  const evaluate = async (expression) => {
    const r = await cdp("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (r.exceptionDetails)
      throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const ready = async () => until(() => evaluate("S.online && !S.refreshing && !S.busy"));
  const check = async (name, fn) => {
    const start = Date.now();
    await fn();
    results.push({ name, status: "passed", durationMs: Date.now() - start });
    console.log("PASS", name);
  };
  const click = (selector) =>
    evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const fill = (selector, text) =>
    evaluate(`document.querySelector(${JSON.stringify(selector)}).value = ${JSON.stringify(text)}`);
  const switchAccount = async (index) => {
    await evaluate(`window.__testWallet.setAccount(${index})`);
    await until(() =>
      evaluate(
        `S.address?.toLowerCase() === ${JSON.stringify(accounts[index].toLowerCase())} && !S.refreshing && !!S.roles`,
      ),
    );
    await pause(200);
  };
  const submit = async (form, fields) => {
    for (const [id, text] of Object.entries(fields)) await fill("#" + id, text);
    await evaluate(`document.getElementById(${JSON.stringify(form)}).requestSubmit()`);
    await until(() => evaluate("document.getElementById('reviewDialog').open"));
    await click("#confirmReview");
    await until(() => evaluate("!S.busy && !S.refreshing"));
    const status = await evaluate("document.getElementById('banner').textContent");
    assertions.match(status, /Confirmed at block/, status);
  };
  await cdp("Runtime.enable");
  await cdp("Page.enable");
  await cdp("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1100,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await cdp("Page.addScriptToEvaluateOnNewDocument", {
    source: `(() => {
    const accounts = ${JSON.stringify(accounts)}, listeners = {}; let selected = 0, connected = false, chainOverride = null;
    const state = window.__testWallet = { rejectNext: false, switchAfterApproval: false, sent: [], setAccount(index) { selected=index; connected=true; (listeners.accountsChanged||[]).forEach(fn=>fn([accounts[index]])); }, setChain(value) {chainOverride=value;(listeners.chainChanged||[]).forEach(fn=>fn(value));} };
    window.ethereum = { isMetaMask:true, on(name,fn){(listeners[name] ||= []).push(fn);}, async request({method,params=[]}) {
      if(method==='eth_accounts') return connected ? [accounts[selected]] : [];
      if(method==='eth_requestAccounts'){connected=true;return [accounts[selected]];}
      if(method==='eth_chainId' && chainOverride) return chainOverride;
      if(method==='eth_sendTransaction'){if(state.rejectNext){state.rejectNext=false;throw {code:4001,message:'User rejected test request'};}if(params[0].from.toLowerCase()!==accounts[selected].toLowerCase())throw {code:4100,message:'Wrong test signer'};state.sent.push(params[0]);}
      const response=await fetch(${JSON.stringify(rpc)},{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});const data=await response.json(); if(data.error) throw data.error;
      if(method==='eth_sendTransaction' && state.switchAfterApproval && params[0].data?.startsWith('0x095ea7b3')){state.switchAfterApproval=false;setTimeout(()=>state.setAccount(2),0);}
      return data.result;
    }};
  })();`,
  });
  await cdp("Network.enable");
  await cdp("Network.setCacheDisabled", { cacheDisabled: false });
  await cdp("Page.navigate", { url: url + "/__legacy-cache.html" });
  await until(() =>
    evaluate(
      "window.__legacyCacheLoaded && getComputedStyle(document.body).backgroundColor === 'rgb(8, 19, 32)'",
    ),
  );
  await cdp("Page.navigate", { url });
  await ready();
  await check(
    "Guest gets the current layout and catalog despite cached legacy CSS/JS; signing stays disabled",
    async () => {
      assertions.equal(await evaluate("document.querySelectorAll('.product-card').length"), 4);
      assertions.equal(
        await evaluate("document.querySelector('#transferForm button').disabled"),
        true,
      );
      assertions.equal(
        await evaluate("getComputedStyle(document.querySelector('.sidebar')).width"),
        "238px",
      );
      assertions.equal(
        await evaluate("document.querySelector('.svg-sprite').getBoundingClientRect().width"),
        0,
      );
      assertions.equal(await evaluate("document.title"), "Overview · Campus Rewards");
      assertions.equal(await evaluate("!!window.__legacyCacheLoaded"), false);
      assertions.deepEqual(
        await evaluate("[...document.querySelectorAll('[data-nav]')].map(n => n.dataset.nav)"),
        ["overview", "shop", "activity", "admin"],
      );
      await click("#networkButton");
      assertions.equal(
        await evaluate("document.getElementById('tokenAddress').textContent"),
        config.tokenAddress,
      );
      assertions.equal(
        await evaluate("document.getElementById('storeAddress').textContent"),
        config.storeAddress,
      );
      await click("[data-close='networkDialog']");
    },
  );
  await click("#connectWallet");
  await until(() => evaluate("S.roles.rewarder === true && !S.refreshing"));
  await check("Connected admin is identified by contract roles", async () =>
    assertions.equal(
      await evaluate("document.getElementById('roleStatus').textContent"),
      "Administrator",
    ),
  );
  await evaluate("location.hash='#admin'");
  await check("Reward review and signed issuance update the student balance", async () => {
    await submit("issueForm", {
      rewardTo: accounts[1],
      rewardAmount: "200",
      rewardReason: "Attendance",
    });
    assertions.equal(await token.balanceOf(accounts[1]), ethers.parseEther("200"));
  });
  await switchAccount(1);
  await evaluate("location.hash='#overview'");
  await check("Account switch removes admin permissions automatically", async () => {
    assertions.equal(await evaluate("document.querySelector('#issueForm button').disabled"), true);
    assertions.equal(await evaluate("document.getElementById('myBalance').textContent"), "200");
  });
  await check("Student transfer updates both on-chain balances", async () => {
    await submit("transferForm", { transferTo: accounts[2], transferAmount: "20" });
    assertions.equal(await token.balanceOf(accounts[2]), ethers.parseEther("20"));
  });
  await evaluate("location.hash='#shop'");
  await check("Redeem requests exact approval then records the order", async () => {
    await click("[data-item-id='1'] button");
    await until(() => evaluate("document.getElementById('reviewDialog').open"));
    await click("#confirmReview");
    await until(() => evaluate("!S.busy && !S.refreshing"));
    assertions.equal(await token.balanceOf(accounts[1]), ethers.parseEther("170"));
    assertions.equal((await store.items(1)).stock, 29n);
    assertions.equal(await token.allowance(accounts[1], config.storeAddress), 0n);
  });
  await check("Receipt dialog exposes actual receipt gas and event details", async () => {
    await evaluate("location.hash='#activity'");
    await click("#events .hash-button");
    await until(() => evaluate("document.getElementById('receiptDialog').open"));
    assertions.match(
      await evaluate("document.getElementById('receiptDetails').textContent"),
      /Gas used/,
    );
    await click("[data-close='receiptDialog']");
  });
  await switchAccount(0);
  await evaluate("location.hash='#admin'");
  await check("Manager can list, restock, reprice and change availability", async () => {
    await submit("addItemForm", {
      productName: "Water Bottle",
      productPrice: "30",
      productStock: "10",
    });
    await submit("manageItemForm", {
      managedItem: "1",
      itemOperation: "restock",
      managementValue: "5",
    });
    await submit("manageItemForm", {
      managedItem: "1",
      itemOperation: "price",
      managementValue: "12",
    });
    await evaluate("document.getElementById('itemOperation').value='hide';managementInfo()");
    await submit("manageItemForm", { managedItem: "1" });
    assertions.equal((await store.items(1)).active, false);
    await evaluate("document.getElementById('itemOperation').value='activate';managementInfo()");
    await submit("manageItemForm", { managedItem: "1" });
    assertions.equal((await store.items(1)).stock, 34n);
    assertions.equal((await store.items(1)).price, ethers.parseEther("12"));
  });
  await check("Treasury withdrawal moves collected CRT", async () => {
    await submit("withdrawForm", { withdrawTo: accounts[0], withdrawAmount: "10" });
    assertions.equal(await token.balanceOf(config.storeAddress), 0n);
  });
  await check("Pause state disables payments and resume restores them", async () => {
    await click("#pauseToken");
    await click("#confirmReview");
    await until(() => evaluate("!S.busy && !S.refreshing"));
    assertions.equal(
      await evaluate("document.querySelector('#transferForm button').disabled"),
      true,
    );
    await click("#unpauseToken");
    await click("#confirmReview");
    await until(() => evaluate("!S.busy && !S.refreshing"));
    assertions.equal(await token.paused(), false);
  });
  await switchAccount(1);
  await evaluate("location.hash='#overview'");
  await check("Wallet rejection leaves balances unchanged and unlocks the UI", async () => {
    await evaluate("window.__testWallet.rejectNext=true");
    await fill("#transferTo", accounts[2]);
    await fill("#transferAmount", "1");
    await evaluate("document.getElementById('transferForm').requestSubmit()");
    await click("#confirmReview");
    await until(() => evaluate("!S.busy && !S.refreshing"));
    assertions.match(await evaluate("document.getElementById('banner').textContent"), /cancelled/);
    assertions.equal(await token.balanceOf(accounts[1]), ethers.parseEther("170"));
  });
  await check("Changing wallet after approval cannot submit a redemption", async () => {
    await evaluate("location.hash='#shop';window.__testWallet.switchAfterApproval=true");
    const before = await store.nextOrderId();
    const sentBefore = await evaluate("window.__testWallet.sent.length");
    await click("[data-item-id='1'] button");
    await until(() => evaluate("document.getElementById('reviewDialog').open"));
    await click("#confirmReview");
    await until(() => evaluate("!S.busy && !S.refreshing"));
    await until(() =>
      evaluate(`S.address?.toLowerCase() === ${JSON.stringify(accounts[2].toLowerCase())}`),
    );
    assertions.equal(await store.nextOrderId(), before);
    assertions.equal(await token.balanceOf(accounts[1]), ethers.parseEther("170"));
    assertions.equal(
      await token.allowance(accounts[1], config.storeAddress),
      ethers.parseEther("12"),
    );
    assertions.equal(await evaluate("window.__testWallet.sent.length"), sentBefore + 1);
  });
  await check("Wrong-chain change clears account and privileged controls", async () => {
    await evaluate("window.__testWallet.setChain('0x1')");
    await until(() =>
      evaluate("!S.address && document.getElementById('banner').textContent.includes('chain 1')"),
    );
    assertions.equal(await evaluate("document.querySelector('#issueForm button').disabled"), true);
    await evaluate("window.__testWallet.setChain(null)");
    await until(() => evaluate("!!S.address && !S.refreshing"));
  });
  await switchAccount(1);
  await evaluate("location.hash='#overview'");
  await ready();
  const screenshots = path.join(root, "results/screenshots");
  fs.mkdirSync(screenshots, { recursive: true });
  const shot = async (name) => {
    await pause(200);
    const r = await cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    fs.writeFileSync(path.join(screenshots, name), Buffer.from(r.data, "base64"));
  };
  await shot("overview-desktop.png");
  await cdp("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await evaluate("location.hash='#shop'");
  await check("Mobile store has no page-level horizontal overflow", async () =>
    assertions.equal(
      await evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"),
      true,
    ),
  );
  await check("Browser reports no unhandled JavaScript exceptions", async () =>
    assertions.deepEqual(browserErrors, []),
  );
  const reportFile = path.join(root, "results/frontend-tests.json");
  const summary = fs.existsSync(reportFile)
    ? JSON.parse(fs.readFileSync(reportFile, "utf8"))
    : {};
  summary.browser = {
    generatedAt: new Date().toISOString(),
    environment: "Chromium headless; separate Hardhat chain 31337; injected EIP-1193 test wallet",
    metaMaskExtensionTested: false,
    productionDeploymentChanged: false,
    screenshot: "screenshots/overview-desktop.png (isolated test fixture)",
    results,
  };
  fs.writeFileSync(reportFile, JSON.stringify(summary, null, 2) + "\n");
}
main()
  .catch((error) => {
    console.error(error.stack);
    process.exitCode = 1;
  })
  .finally(async () => {
    socket?.close();
    provider?.destroy();
    stop(browser);
    stop(chain);
    if (server) {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
    try {
      fs.rmSync(folder, { recursive: true, force: true });
    } catch {}
  });

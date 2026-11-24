const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { Spec } = require("mocha").reporters;

class EvidenceReporter extends Spec {
  constructor(runner, options) {
    super(runner, options);
    const tests = [];
    runner.on("test end", (test) => tests.push({
      title: test.fullTitle(), state: test.state, durationMs: test.duration,
      ...(test.err?.message ? { error: test.err.message } : {})
    }));
    runner.once("end", () => {
      const report = {
        network: hre.network.name,
        generatedAt: new Date().toISOString(),
        nodeVersion: process.version,
        hardhatVersion: require("hardhat/package.json").version,
        stats: runner.stats, tests
      };
      const folder = path.resolve(__dirname, "../results");
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(path.join(folder, "test-results.json"), JSON.stringify(report, null, 2) + "\n");
      fs.writeFileSync(path.join(folder, "test-results.md"), [
        "# Automated Test Results", "",
        `Generated: ${report.generatedAt}`,
        `Network: ${report.network} (in-memory, separate from Ganache)`,
        `Node: ${report.nodeVersion}; Hardhat: ${report.hardhatVersion}`,
        `Result: ${runner.stats.passes} passed, ${runner.stats.failures} failed, ${runner.stats.pending} pending.`, "",
        "| Test | Result | Duration (ms) |", "|---|---|---:|",
        ...tests.map(t => `| ${t.title.replaceAll("|", "/")} | ${t.state} | ${t.durationMs ?? 0} |`), ""
      ].join("\n"));
    });
  }
}

hre.config.mocha.reporter = EvidenceReporter;
hre.run("test").then(failures => { process.exitCode = failures ? 1 : 0; })
  .catch(error => { console.error(error); process.exitCode = 1; });

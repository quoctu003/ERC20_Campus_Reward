const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const root = path.resolve(__dirname, "..");
const folder = path.join(root, "results");
fs.mkdirSync(folder, { recursive: true });

if (process.argv.includes("--ui")) {
  const result = spawnSync(
    process.execPath,
    ["--test", "--test-reporter=tap", "scripts/frontend.test.cjs"],
    { cwd: root, encoding: "utf8", windowsHide: true },
  );
  process.stdout.write(result.stdout || "");
  process.stderr.write(result.stderr || "");
  const count = (key) => Number(result.stdout?.match(new RegExp(`# ${key} (\\d+)`))?.[1] || 0);
  const file = path.join(folder, "frontend-tests.json");
  const evidence = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  evidence.unit = {
    generatedAt: new Date().toISOString(),
    nodeVersion: process.version,
    tests: count("tests"),
    passes: count("pass"),
    failures: count("fail"),
    exitCode: result.status,
    output: result.stdout || result.error?.message,
  };
  fs.writeFileSync(file, JSON.stringify(evidence, null, 2) + "\n");
  process.exitCode = result.status ?? 1;
} else {
  const hre = require("hardhat");
  const { Spec } = require("mocha").reporters;
  class EvidenceReporter extends Spec {
    constructor(runner, options) {
      super(runner, options);
      const tests = [];
      runner.on("test end", (test) =>
        tests.push({
          title: test.fullTitle(),
          state: test.state,
          durationMs: test.duration,
          ...(test.err?.message ? { error: test.err.message } : {}),
        }),
      );
      runner.once("end", () => {
        const report = {
          network: hre.network.name,
          generatedAt: new Date().toISOString(),
          nodeVersion: process.version,
          hardhatVersion: require("hardhat/package.json").version,
          stats: runner.stats,
          tests,
        };
        fs.writeFileSync(
          path.join(folder, "test-results.json"),
          JSON.stringify(report, null, 2) + "\n",
        );
      });
    }
  }
  hre.config.mocha.reporter = EvidenceReporter;
  hre
    .run("test")
    .then((failures) => {
      process.exitCode = failures ? 1 : 0;
    })
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}

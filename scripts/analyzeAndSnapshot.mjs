import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Forward all CLI args to the analyzer
const args = process.argv.slice(2);

const node = process.execPath;
const analyzerPath = resolve(__dirname, "..", "dist", "main.js");
const snapshotScript = resolve(__dirname, "snapshotOut.mjs");

const run = (cmd, cmdArgs) => {
  const res = spawnSync(cmd, cmdArgs, { stdio: "inherit" });
  if (res.status !== 0) process.exit(res.status ?? 1);
};

run(node, [analyzerPath, ...args]);
run(node, [snapshotScript]);

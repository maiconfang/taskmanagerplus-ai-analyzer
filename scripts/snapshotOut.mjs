// scripts/snapshotOut.mjs
// Copies the latest runtime outputs from /out into a curated, versioned snapshot under /out/examples.
// This helps keep a "portfolio proof" even if /out is deleted.

import fs from "node:fs";
import path from "node:path";

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function safeCopy(src, dest) {
  if (!fs.existsSync(src)) return false;
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
  return true;
}

function nowStamp() {
  // YYYY-MM-DD_HH-mm-ss
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const yyyy = d.getFullYear();
  const mm = pad(d.getMonth() + 1);
  const dd = pad(d.getDate());
  const hh = pad(d.getHours());
  const mi = pad(d.getMinutes());
  const ss = pad(d.getSeconds());
  return `${yyyy}-${mm}-${dd}_${hh}-${mi}-${ss}`;
}

const root = process.cwd();
const outDir = path.join(root, "out");
const examplesDir = path.join(outDir, "examples");

// Allow overriding the snapshot folder name:
// - RUN_ID=2026-01-21_login-ui-locator-not-found
// - or default to timestamp
const runId = process.env.RUN_ID?.trim() || nowStamp();
const destDir = path.join(examplesDir, runId);

ensureDir(destDir);

const files = ["ai-analysis.json", "summary.json", "summary.md"];
const copied = [];

for (const f of files) {
  const ok = safeCopy(path.join(outDir, f), path.join(destDir, f));
  if (ok) copied.push(f);
}

if (copied.length === 0) {
  console.error(
    `[snapshot-out] Nothing copied. Did you run the analyzer first? Missing: ${files.join(", ")}`
  );
  process.exit(1);
}

console.log(`[snapshot-out] Snapshot saved to: out/examples/${runId}`);
console.log(`[snapshot-out] Copied: ${copied.join(", ")}`);

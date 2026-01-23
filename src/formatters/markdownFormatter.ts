// src/formatters/markdownFormatter.ts

type TestStatus = "passed" | "failed" | "skipped" | "flaky";

type Summary = {
  startedAt?: string;
  endedAt?: string;
  environment?: { projects: string[] };

  total: number;
  passed: number;
  failed: number;
  skipped: number;

  tests?: Array<{
    id: string;
    title: string;
    status: TestStatus;
    durationMs: number;
    errorMessage?: string;
    tags: string[];
  }>;

  notes: string[];
};

function stripAnsi(input: string): string {
  // remove sequences like \x1b[31m ... \x1b[0m
  return input.replace(/\x1b\[[0-9;]*m/g, "");
}

function firstFailed(summary: Summary) {
  const tests = Array.isArray(summary.tests) ? summary.tests : [];
  return tests.find(t => t.status === "failed");
}

export function toMarkdown(summary: Summary) {
  const failed = summary.failed > 0;
  const topFail = firstFailed(summary);

  const rawError = topFail?.errorMessage ?? "";
  const cleanError = rawError ? stripAnsi(rawError).trim() : "";

  const lines: string[] = [];

  lines.push("# 🧪 Test Execution Summary");
  lines.push("");

  // Executive Overview
  if (failed) {
    lines.push("## Executive Overview");
    lines.push("❌ **Test run failed** based on the Playwright report evidence.");
    if (topFail?.title) lines.push(`- Primary failure: **${topFail.title}**`);
    lines.push("");
  } else {
    lines.push("## Executive Overview");
    lines.push("✅ **All tests passed** based on the Playwright report.");
    lines.push("");
  }

  // Results table
  lines.push("## 📊 Test Results");
  lines.push("");
  lines.push("| Metric | Value |");
  lines.push("|---|---:|");
  lines.push(`| Total Tests | ${summary.total} |`);
  lines.push(`| Passed | ${summary.passed} |`);
  lines.push(`| Failed | ${summary.failed} |`);
  lines.push(`| Skipped | ${summary.skipped} |`);
  lines.push("");

  // Failed details
  if (failed && topFail) {
    lines.push("## ❌ Failed Test Details");
    lines.push("");
    lines.push(`**Test case:** \`${topFail.title}\``);
    lines.push(`**Status:** Failed`);
    if (topFail.tags?.length) lines.push(`**Tags/Project:** ${topFail.tags.map(t => `\`${t}\``).join(", ")}`);
    lines.push("");

    if (cleanError) {
      lines.push("### 🔍 Evidence from Test Report");
      lines.push("");
      lines.push("```");
      lines.push(cleanError);
      lines.push("```");
      lines.push("");
    }
  }

  // Notes (optional)
  lines.push("## 📝 Notes");
  lines.push("");
  if (summary.notes?.length) {
    for (const n of summary.notes) lines.push(`- ${stripAnsi(String(n))}`);
  } else {
    lines.push("- (none)");
  }

  lines.push("");
  lines.push("> This summary is generated automatically and is intended to be evidence-first.");

  return lines.join("\n");
}

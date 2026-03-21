import { promises as fs } from "node:fs";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";

import { readPlaywrightReport } from "./readers/playwrightReader.js";
import { summarizeReport } from "./analyzers/summaryAnalyzer.js";
import { toMarkdown } from "./formatters/markdownFormatter.js";
import { toHtmlReport } from "./formatters/htmlReportFormatter.js";
import { createAIAnalyzer } from "./analyzers/ai/index.js";
import type { NormalizedReport } from "./types/analyzer.js";

/**
 * Build a NormalizedReport for the AI step from the Item 1 summary.
 * This keeps main.ts independent from internal summary shapes.
 */
function toNormalizedReportFromSummary(summary: any): NormalizedReport {
  return {
    commit: summary.commit,
    branch: summary.branch,
    startedAt: summary.startedAt,
    endedAt: summary.endedAt,
    environment: summary.environment,

    summary: {
      total: summary.total ?? summary?.summary?.total ?? 0,
      passed: summary.passed ?? summary?.summary?.passed ?? 0,
      failed: summary.failed ?? summary?.summary?.failed ?? 0,
      flaky: summary.flaky ?? summary?.summary?.flaky ?? 0,
      skipped: summary.skipped ?? summary?.summary?.skipped ?? 0,
    },

    tests: Array.isArray(summary.tests)
      ? summary.tests.map((t: any) => ({
          id: t.id ?? t.title ?? "unknown-test",
          title: t.title ?? t.id ?? "unknown-test",
          status: t.status, // "passed" | "failed" | "flaky" | "skipped"
          durationMs: t.durationMs ?? 0,
          errorMessage: t.errorMessage,
          retries: t.retries,
          tags: t.tags,
        }))
      : [],
  };
}

export interface TestArtifacts {
  folder: string;
  traceZip?: string;
  errorContext?: string;
  screenshot?: string;
  video?: string;
}

async function collectArtifacts(testResultsDir: string): Promise<TestArtifacts[]> {
  try {
    const stat = await fs.stat(testResultsDir);
    if (!stat.isDirectory()) {
      console.warn(`[Artifacts] testResultsDir is not a directory: ${testResultsDir}`);
      return [];
    }
  } catch {
    console.warn(`[Artifacts] testResultsDir not found: ${testResultsDir}`);
    return [];
  }

  const entries = await fs.readdir(testResultsDir, { withFileTypes: true });
  const results: TestArtifacts[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;

    const folderPath = join(testResultsDir, entry.name);
    const files = await fs.readdir(folderPath);

    const artifacts: TestArtifacts = { folder: entry.name };

    for (const file of files) {
      const full = join(folderPath, file);

      if (file === "trace.zip") artifacts.traceZip = full;
      if (file === "error-context.md") artifacts.errorContext = full;

      if (file.startsWith("test-failed") && file.endsWith(".png")) {
        // keep the first screenshot found
        artifacts.screenshot ??= full;
      }

      if (file.endsWith(".webm")) artifacts.video = full;
    }

    results.push(artifacts);
  }

  console.log(`[Artifacts] Collected ${results.length} test folders from: ${testResultsDir}`);
  return results;
}

async function main() {
  const inputPath = process.argv[2];
  if (!inputPath) {
    console.error("Usage: npm run dev -- <path-to-report.json> [--testResultsDir <path>]");
    process.exit(1);
  }

  // Optional: collect Playwright artifacts (trace.zip, screenshots, error-context.md) from test-results
  let testResultsDir: string | undefined;
  for (let i = 3; i < process.argv.length; i++) {
    if (process.argv[i] === "--testResultsDir") {
      testResultsDir = process.argv[i + 1];
      break;
    }
  }

  // 1) Read raw report
  const report = await readPlaywrightReport(inputPath);

  // 2) Normalize/summary (Item 1)
  const summary = summarizeReport(report);
  const md = toMarkdown(summary);

  // 3) Ensure output dir
  const outDir = resolve("out");
  await fs.mkdir(outDir, { recursive: true });

  // 4) Write Item 1 outputs
  await fs.writeFile(resolve(outDir, "summary.json"), JSON.stringify(summary, null, 2), "utf-8");
  await fs.writeFile(resolve(outDir, "summary.md"), md, "utf-8");

  // Optional: collect Playwright artifacts (trace.zip, screenshots, error-context.md) from test-results
  let collectedArtifacts: TestArtifacts[] = [];
  if (testResultsDir) {
    console.log(`[Main] testResultsDir provided: ${testResultsDir}`);
    collectedArtifacts = await collectArtifacts(testResultsDir);
  } else {
    console.log("[Main] No --testResultsDir provided. Trace/screenshot evidence will be skipped.");
  }

   const context = {
      buildNumber: process.env.BUILD_NUMBER,
      branch: process.env.GIT_BRANCH,
      environment: process.env.JENKINS_URL ? "ci" : "local",
      timestamp: new Date().toISOString(),
      buildUrl: process.env.BUILD_URL
  };

  // 5) Run AI Analyzer (Item 2). Never break Item 1 outputs.
  try {
    const ai = createAIAnalyzer(); // provider comes from env (AI_PROVIDER)
    const normalizedForAI = toNormalizedReportFromSummary(summary);

    if (testResultsDir) {
      // Attach artifacts as extra grounded evidence for Modo B++++ (keeps compatibility with NormalizedReport)
      (normalizedForAI as any).artifacts = {
        testResultsDir,
        folders: collectedArtifacts,
      };
    }

    const aiResult = await ai.analyze(normalizedForAI, context);

    await fs.writeFile(
      resolve(outDir, "ai-analysis.json"),
      JSON.stringify(aiResult, null, 2),
      "utf-8"
    );

    console.log("✅ Wrote:");
    console.log(" - out/summary.json");
    console.log(" - out/summary.md");
    console.log(" - out/ai-analysis.json");

    // 6) HTML Report (always portfolio-friendly)
    const html = toHtmlReport({
      summary,
      aiResult,
      playwrightReport: report,
      artifacts: collectedArtifacts,
      executionContext: context
    });
    await fs.writeFile(resolve(outDir, "report.html"), html, "utf-8");
    console.log(" - out/report.html");
  } catch (err) {
    console.warn("[AI Analyzer] Skipped due to error:", err);
    console.log("✅ Wrote:");
    console.log(" - out/summary.json");
    console.log(" - out/summary.md");

    // 6) HTML Report (still useful without AI)
    const html = toHtmlReport({
      summary,
      aiResult: undefined,
      playwrightReport: report,
      artifacts: collectedArtifacts,
      executionContext: context
    });
    await fs.writeFile(resolve(outDir, "report.html"), html, "utf-8");
    console.log(" - out/report.html");
  }
}

// ESM-safe: run only if executed directly
const isMainModule =
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1] ?? "");

if (isMainModule) {
  main().catch(err => {
    console.error("[taskmanagerplus-ai-analyzer] Fatal error:", err);
    process.exit(1);
  });
}

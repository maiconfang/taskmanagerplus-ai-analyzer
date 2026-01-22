import { NormalizedReport } from "../types/playwright.js";

export function summarizeReport(report: NormalizedReport) {
  const notes: string[] = [];

  const cases = Array.isArray(report.cases) ? report.cases : [];
  const failedCases = cases.filter((c) => c.status === "failed");

  if (failedCases.length > 0) {
    const topFail = failedCases[0];
    if (topFail?.errorMessage) {
      notes.push(`Example failure: ${topFail.title} → ${topFail.errorMessage}`);
    } else {
      notes.push(`Example failure: ${topFail.title}`);
    }
  }

  if (report.skipped > 0) notes.push(`Skipped: ${report.skipped}`);
  if (report.passed === report.total) notes.push("All tests passed 🎉");

  const uniqueProjects = Array.from(
    new Set(cases.map((c) => c.project).filter(Boolean).map(String))
  );

  return {
    // Optional metadata fields (kept undefined if not provided by the reader)
    startedAt: report.startedAt,
    endedAt: report.finishedAt,

    environment: uniqueProjects.length ? { projects: uniqueProjects } : undefined,

    total: report.total,
    passed: report.passed,
    failed: report.failed,
    skipped: report.skipped,

    // IMPORTANT: include tests for the AI analyzer grounding pipeline
    tests: cases.map((c) => ({
      id: c.id,
      title: c.title,
      status: c.status === "unknown" ? "failed" : c.status,
      durationMs: c.durationMs ?? 0,
      errorMessage: c.errorMessage,
      tags: c.project ? [String(c.project)] : [],
    })),

    notes,
  };
}

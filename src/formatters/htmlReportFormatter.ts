export interface TestArtifacts {
  folder: string;
  traceZip?: string;
  errorContext?: string;
  screenshot?: string;
  video?: string;
}

/**
 * Minimal HTML report generator designed for portfolio visibility.
 * - Evidence-first: shows the raw Playwright error/stack when available.
 * - Safe by default: escapes content to avoid broken markup.
 * - Theme toggle: dark/light stored in localStorage.
 */

function escapeHtml(input: unknown): string {
  const s = String(input ?? "");
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function stripAnsi(input: unknown): string {
  return String(input ?? "").replace(/\x1b\[[0-9;]*m/g, "");
}

function badge(text: string, kind: "good" | "warn" | "bad" | "neutral" = "neutral"): string {
  return `<span class="badge badge-${kind}">${escapeHtml(text)}</span>`;
}

function pickPrimaryTest(summary: any): any | undefined {
  const tests: any[] = Array.isArray(summary?.tests) ? summary.tests : [];
  const failed = tests.filter(t => t?.status === "failed" || t?.status === "timedOut");
  return failed[0] ?? tests[0];
}

function findSpecResultByTitle(playwrightReport: any, title: string | undefined): any | undefined {
  if (!title) return undefined;
  const suites: any[] = Array.isArray(playwrightReport?.suites) ? playwrightReport.suites : [];

  for (const suite of suites) {
    const specs: any[] = Array.isArray(suite?.specs) ? suite.specs : [];
    for (const spec of specs) {
      if (spec?.title !== title) continue;
      const tests: any[] = Array.isArray(spec?.tests) ? spec.tests : [];
      for (const test of tests) {
        const results: any[] = Array.isArray(test?.results) ? test.results : [];
        return results[0];
      }
    }
  }

  return undefined;
}

function renderKpi(label: string, value: unknown): string {
  return `
    <div class="kpi">
      <div class="kpi-label">${escapeHtml(label)}</div>
      <div class="kpi-value">${value}</div>
    </div>
  `;
}

function failureRateKind(rate: number): "good" | "warn" | "bad" {
  if (rate < 10) return "good";
  if (rate < 40) return "warn";
  return "bad";
}

function priorityKind(priority: unknown): "good" | "warn" | "bad" | "neutral" {
  const p = String(priority ?? "").toLowerCase();
  if (p === "low") return "good";
  if (p === "medium") return "warn";
  if (p === "high") return "bad";
  return "neutral";
}

export interface HtmlReportInput {
  summary: any;
  aiResult?: any;
  playwrightReport: any;
  artifacts?: TestArtifacts[];
  executionContext?: any; // NEW
}

function classifyFailures(tests: any[]) {
  const result = {
    timeout: 0,
    http: 0,
    auth: 0,
    validation: 0,
    other: 0
  };

  for (const t of tests) {
    if (t?.status !== "failed" && t?.status !== "timedOut") continue;

    const msg = String(t?.errorMessage ?? "").toLowerCase();

    if (msg.includes("timeout")) {
      result.timeout++;
    } else if (msg.includes("403") || msg.includes("unauthorized")) {
      result.auth++;
    } else if (msg.includes("404") || msg.includes("http")) {
      result.http++;
    } else if (msg.includes("400") || msg.includes("validation")) {
      result.validation++;
    } else {
      result.other++;
    }
  }

  return result;
}


export function toHtmlReport(input: HtmlReportInput): string {
  const { summary, aiResult, playwrightReport, artifacts, executionContext } = input;

  const exec = executionContext ?? aiResult?.executionContext ?? {};

  const primary = pickPrimaryTest(summary);
  const primaryTitle = primary?.title;
  const primaryDuration = primary?.durationMs;

  const pwConfig = playwrightReport?.config ?? {};
  const pwVersion = pwConfig?.version;
  const projects: string[] = Array.isArray(summary?.environment?.projects) ? summary.environment.projects : [];

  const total = summary?.total ?? summary?.summary?.total ?? 0;
  const passed = summary?.passed ?? summary?.summary?.passed ?? 0;
  const failed = summary?.failed ?? summary?.summary?.failed ?? 0;
  const skipped = summary?.skipped ?? summary?.summary?.skipped ?? 0;

  // NEW KPI
  const failureRate = 
    total > 0
      ? ((failed / total) * 100).toFixed(2)
      : "0.00";
  
  const failureRateNumber = Number(failureRate);
  const failureRateBadge = badge(`${failureRate}%`, failureRateKind(failureRateNumber));    

  const statusBadge = failed ? badge("FAILED", "bad") : badge("PASSED", "good");

  // Pull error/stack/attachments directly from Playwright, if available.
  const specResult = findSpecResultByTitle(playwrightReport, primaryTitle);
  const pwErrorMessage = stripAnsi(specResult?.error?.message ?? primary?.errorMessage ?? "");
  const pwErrorStack = stripAnsi(specResult?.error?.stack ?? "").slice(0, 4000);
  const attachments: any[] = Array.isArray(specResult?.attachments) ? specResult.attachments : [];

  const tests: any[] = Array.isArray(summary?.tests) ? summary.tests : [];
  const failureStats = classifyFailures(tests);

  const slowestTests = [...tests]
  .filter(t => typeof t.durationMs === "number")
  .sort((a, b) => b.durationMs - a.durationMs)
  .slice(0, 5);

  const maxDuration = Math.max(...slowestTests.map(t => t.durationMs), 1);

  function slowBar(ms: number) {
    const size = Math.round((ms / maxDuration) * 20);
    return "█".repeat(size);
  }

const maxFailure = Math.max(
  failureStats.timeout,
  failureStats.http,
  failureStats.auth,
  failureStats.validation,
  failureStats.other,
  1
);

function bar(n: number) {
  const size = Math.round((n / maxFailure) * 20);
  return "█".repeat(size);
}

const failureDistribution = `
  <div class="cards">

    <div class="card">
      <div class="card-head">
        <div class="title">Timeout Failures</div>
      </div>
      <div class="card-body mono">
        ${bar(failureStats.timeout)} ${failureStats.timeout}
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <div class="title">HTTP Errors</div>
      </div>
      <div class="card-body mono">
        ${bar(failureStats.http)} ${failureStats.http}
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <div class="title">Auth Errors</div>
      </div>
      <div class="card-body mono">
        ${bar(failureStats.auth)} ${failureStats.auth}
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <div class="title">Validation Errors</div>
      </div>
      <div class="card-body mono">
        ${bar(failureStats.validation)} ${failureStats.validation}
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <div class="title">Other</div>
      </div>
      <div class="card-body mono">
        ${bar(failureStats.other)} ${failureStats.other}
      </div>
    </div>

  </div>
`;

  // Top Error Messages
  const errorCounts = new Map<string, number>();

  for (const t of tests) {
    if (!t.errorMessage) continue;

    const msg = stripAnsi(t.errorMessage).split("\n")[0].trim();

    errorCounts.set(msg, (errorCounts.get(msg) ?? 0) + 1);
  }

  const topErrors = [...errorCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  // Failure Insights
  const uniqueErrors = errorCounts.size;

  const mostFrequentErrorEntry =
    [...errorCounts.entries()].sort((a, b) => b[1] - a[1])[0];

  const mostFrequentError = mostFrequentErrorEntry
    ? mostFrequentErrorEntry[0]
    : "None";

  const mostFrequentErrorCount = mostFrequentErrorEntry
    ? mostFrequentErrorEntry[1]
    : 0;

  const affectedTests = tests.filter(
    t => t?.status === "failed" || t?.status === "timedOut"
  ).length;

  const maxErrorCount = Math.max(...topErrors.map(e => e[1]), 1);
  function errorBar(n: number) {
    const size = Math.round((n / maxErrorCount) * 20);
    return "█".repeat(size);
  }

  const topErrorsHtml = topErrors
  .map(([msg, count]) => `
    <div class="error-row">
      <div class="error-message">${escapeHtml(msg)}</div>
      <div class="error-bar mono">${errorBar(count)}</div>
      <div class="error-count">${count}</div>
    </div>
  `)
  .join("");

  const failureInsightsHtml = `
    <div class="cards">

      <div class="card">
        <div class="card-head">
          <div class="title">Total Failures</div>
        </div>
        <div class="card-body mono">
          ${failed}
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <div class="title">Unique Error Messages</div>
        </div>
        <div class="card-body mono">
          ${uniqueErrors}
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <div class="title">Most Frequent Error</div>
        </div>
        <div class="card-body mono">
          ${escapeHtml(mostFrequentError)}
          <div class="small muted">Occurrences: ${mostFrequentErrorCount}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <div class="title">Affected Tests</div>
        </div>
        <div class="card-body mono">
          ${affectedTests}
        </div>
      </div>

    </div>
  `;

  const slowTestsHtml = slowestTests
  .map(t => {
    const ms = Number(t.durationMs ?? 0);

    let warning = "";
    if (ms > 60000) {
      warning = "🔥 VERY SLOW ";
    } else if (ms > 30000) {
      warning = "⚠️ SLOW ";
    }

    return `
      <div class="error-row">
        <div class="error-message">${escapeHtml(t.title)}</div>
        <div class="error-bar mono">${slowBar(ms)}</div>
        <div class="error-count">${warning}${ms}&nbsp;ms</div>
      </div>
    `;
  })
  .join(""); 

  const testsRows = tests.slice(0, 20).map(t => {
    const st = String(t?.status ?? "");
    const kind = st === "passed" ? "good" : (st === "skipped" ? "warn" : "bad");
    return `
      <tr>
        <td>${escapeHtml(t?.id ?? "")}</td>
        <td class="mono">${escapeHtml(t?.title ?? "")}</td>
        <td>${badge(st || "unknown", kind as any)}</td>
        <td class="num">${escapeHtml(t?.durationMs ?? "")}</td>
        <td class="mono small">${escapeHtml(stripAnsi(t?.errorMessage ?? "").slice(0, 220))}</td>
      </tr>
    `;
  }).join("\n") || `<tr><td colspan="5" class="muted">No tests found.</td></tr>`;


  const executiveSummary = aiResult?.executiveSummary ?? null;

  const executiveSummaryHtml = executiveSummary
    ? `
  <section class="panel">
    <h2>Executive Summary</h2>
    <div class="content">
      <p class="mono small">${escapeHtml(executiveSummary)}</p>
    </div>
  </section>
  `
    : "";


  const componentFailures = aiResult?.componentFailures ?? {};
  const componentEntries = Object.entries(componentFailures);

  const componentFailuresHtml = componentEntries.length
    ? `
  <section class="panel">
    <h2>Component Failure Distribution</h2>
    <div class="content">
      ${Object.entries(componentFailures)
        .map(
          ([component, count]) => `
  <div class="error-row">
    <div class="error-message">${escapeHtml(component)}</div>
    <div class="error-bar mono">${"█".repeat(Math.min(Number(count), 20))}</div>
    <div class="error-count">${count}</div>
  </div>`
        )
        .join("")}
    </div>
  </section>
  `
    : "";  

  const flakyCandidates: any[] = Array.isArray(aiResult?.flakyCandidates)
  ? aiResult.flakyCandidates
  : [];

  const flakyHtml = flakyCandidates.length
    ? `
  <section class="panel">
    <h2>Flaky Tests Detected</h2>
    <div class="content">

      <table>
        <thead>
          <tr>
            <th>Test</th>
            <th>Reason</th>
            <th>Confidence</th>
          </tr>
        </thead>

        <tbody>
          ${flakyCandidates
            .map(
              f => `
  <tr>
    <td class="mono">${escapeHtml(f.testId ?? "")}</td>
    <td>${escapeHtml(f.reason ?? "")}</td>
    <td>${badge(String(f.confidence ?? ""), "warn")}</td>
  </tr>`
            )
            .join("")}
        </tbody>

      </table>

    </div>
  </section>
  `
    : "";  

  const rootCauses: any[] = Array.isArray(aiResult?.rootCauses) ? aiResult.rootCauses : [];
  const rootCauseCards = rootCauses.slice(0, 6).map(rc => {
    const evidence: any[] = Array.isArray(rc?.evidence) ? rc.evidence : [];
    const evidenceItems = evidence.slice(0, 8).map(e => `<li class="mono small">${escapeHtml(stripAnsi(e))}</li>`).join("");
    return `
      <div class="card">
        <div class="card-head">
          <div class="title">${escapeHtml(rc?.id ?? "RC")} — ${escapeHtml(rc?.area ?? "")}</div>
          <div class="right">${badge(`likelihood ${rc?.likelihood ?? "n/a"}`, "neutral")}</div>
        </div>
        <div class="card-body">
          <p>${escapeHtml(rc?.description ?? "")}</p>
          <details>
            <summary>Evidence (${evidence.length})</summary>
            <ul>${evidenceItems}</ul>
          </details>
        </div>
      </div>
    `;
  }).join("\n") || `<div class="muted">No root causes found (AI disabled or no evidence).</div>`;

  const actions: any[] = Array.isArray(aiResult?.actions) ? aiResult.actions : [];
  const actionItems = actions.slice(0, 10).map(a => {
    const pr = String(a?.priority ?? "");
    return `
      <li>
        ${badge(pr || "priority", priorityKind(pr))}
        <strong>${escapeHtml(a?.title ?? "")}</strong>
        <div class="small muted">${escapeHtml(a?.description ?? "")}</div>
      </li>
    `;
  }).join("\n") || `<li class="muted">No actions found.</li>`;

  const ideas: any[] = Array.isArray(aiResult?.newTestIdeas) ? aiResult.newTestIdeas : [];
  const ideaItems = ideas.slice(0, 10).map(i => {
    const pr = String(i?.priority ?? "");
    return `
      <li>
        ${badge(pr || "priority", priorityKind(pr))}
        <strong>${escapeHtml(i?.title ?? "")}</strong>
        <div class="small muted">${escapeHtml(i?.description ?? "")}</div>
        <div class="small muted">Target: ${escapeHtml(i?.targetArea ?? "")}</div>
      </li>
    `;
  }).join("\n") || `<li class="muted">No test ideas found.</li>`;

  const attachmentRows = attachments.slice(0, 12).map(a => `
    <tr>
      <td>${escapeHtml(a?.name ?? "")}</td>
      <td class="mono">${escapeHtml(a?.contentType ?? "")}</td>
      <td class="mono small">${escapeHtml(a?.path ?? "")}</td>
    </tr>
  `).join("\n") || `<tr><td colspan="3" class="muted">No attachments found for the primary test.</td></tr>`;

  const artifactsCount = Array.isArray(artifacts) ? artifacts.length : 0;
  const artifactsHint = artifactsCount
    ? `${artifactsCount} test folders scanned via --testResultsDir`
    : "No artifacts collected (run with --testResultsDir to enrich evidence).";

  const generatedAt = new Date().toLocaleString("en-CA", {
    timeZone: "America/Halifax",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZoneName: "short"
  });

const executionContextHtml =
  (exec.buildNumber || exec.branch || exec.environment === "ci")
    ? `
  <section class="panel">
    <h2>CI / Execution Context</h2>
    <div class="content">
      <div><strong>Environment:</strong> ${escapeHtml(exec.environment ?? "local")}</div>
      <div><strong>Build:</strong> ${escapeHtml(exec.buildNumber ?? "-")}</div>
      <div><strong>Branch:</strong> ${escapeHtml(exec.branch ?? "-")}</div>
      <div><strong>Timestamp:</strong> ${escapeHtml(exec.timestamp ?? "-")}</div>
      ${exec.buildUrl ? `<div><strong>Build URL:</strong> <a href="${exec.buildUrl}" target="_blank">Open</a></div>` : ""}
    </div>
  </section>
  `
    : "";

  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>TaskManagerPlus AI Analyzer — Report</title>
  <style>
    :root {
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
      --sans: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, "Apple Color Emoji","Segoe UI Emoji";
    }

    /* Dark theme */
    html[data-theme="dark"] {
      --bg: #0b0f17;
      --text: #e7eefc;
      --muted: #a9b6d0;
      --border: rgba(255,255,255,.08);
      --panel: rgba(255,255,255,.03);
      --panel2: rgba(255,255,255,.02);
    }

    /* Light theme */
    html[data-theme="light"] {
      --bg: #f6f8ff;
      --text: #0b1220;
      --muted: #334155;
      --border: rgba(15,23,42,.12);
      --panel: rgba(255,255,255,.90);
      --panel2: rgba(255,255,255,.70);
    }

    * { box-sizing: border-box; }
    body {
      margin: 0;
      background:
        radial-gradient(1200px 800px at 20% 0%, rgba(96,165,250,.18), transparent 60%),
        radial-gradient(900px 700px at 90% 10%, rgba(34,197,94,.12), transparent 60%),
        var(--bg);
      color: var(--text);
      font-family: var(--sans);
      line-height: 1.5;
    }

    .container { max-width: 1100px; margin: 0 auto; padding: 28px 18px 80px; }
    header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      padding: 18px;
      border: 1px solid var(--border);
      border-radius: 16px;
      background: linear-gradient(180deg, var(--panel), var(--panel2));
    }

    h1 { margin: 0 0 4px; font-size: 22px; }
    .subtitle { color: var(--muted); font-size: 13px; }

    .badges { display:flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; align-items: center; }
    .badge {
      display:inline-flex;
      align-items:center;
      padding: 5px 12px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 600;
      border: 1px solid var(--border);
      background: var(--panel);
    }

    .badge-good {
      border-color: rgba(34,197,94,.35);
      background: rgba(34,197,94,.12);
      color: #22c55e;
    }

    .badge-warn {
      border-color: rgba(245,158,11,.35);
      background: rgba(245,158,11,.12);
      color: #f59e0b;
    }

    .badge-bad {
      border-color: rgba(239,68,68,.35);
      background: rgba(239,68,68,.15);
      color: #ef4444;
    }

    .badge-neutral {
      border-color: rgba(96,165,250,.35);
      background: rgba(96,165,250,.12);
      color: #60a5fa;
    }

    .btn {
      cursor: pointer;
      border: 1px solid var(--border);
      background: var(--panel);
      color: var(--text);
      padding: 6px 10px;
      border-radius: 10px;
      font-size: 12px;
    }

    .kpis { margin-top: 14px; display:grid; grid-template-columns: repeat(5, 1fr); gap: 10px; }
    .kpi { border: 1px solid var(--border); border-radius: 14px; padding: 12px; background: var(--panel); }
    .kpi-label { color: var(--muted); font-size: 12px; }
    .kpi-value { font-size: 20px; font-weight: 700; margin-top: 2px; }

    section { margin-top: 18px; }
    .grid { display:grid; grid-template-columns: 1.2fr .8fr; gap: 12px; }
    .panel { border: 1px solid var(--border); border-radius: 16px; background: var(--panel2); overflow: hidden; }
    .panel h2 { margin: 0; padding: 12px 14px; font-size: 14px; border-bottom: 1px solid var(--border); }
    .panel .content { padding: 14px; }

    .muted { color: var(--muted); }
    .small { font-size: 12px; }
    .mono { font-family: var(--mono); }
    .num { text-align:right; font-variant-numeric: tabular-nums; }

    table { width:100%; border-collapse: collapse; }
    th, td { padding: 10px 10px; border-bottom: 1px solid var(--border); vertical-align: top; }
    th { text-align:left; font-size: 12px; color: var(--muted); font-weight: 600; }
    tr:hover td { background: var(--panel); }

    ul { margin: 10px 0 0 18px; padding: 0; }
    li { margin: 8px 0; }

    .cards { display: grid; gap: 10px; }
    .card { border: 1px solid var(--border); border-radius: 14px; background: var(--panel); }
    .card-head { display:flex; justify-content: space-between; gap: 8px; padding: 12px 12px 0; }
    .card .title { font-weight: 700; font-size: 13px; }
    .card-body { padding: 10px 12px 12px; }
    details summary { cursor: pointer; }

    pre { margin: 0; padding: 12px; border-radius: 12px; background: rgba(0,0,0,.20); border: 1px solid var(--border); overflow:auto; }
    html[data-theme="light"] pre { background: rgba(15,23,42,.06); }

    .footer { margin-top: 18px; color: var(--muted); font-size: 12px; }

    .error-message {
      color: var(--text);
      font-size: 13px;
    }

    .error-count {
      font-weight: 600;
      white-space: nowrap;
      text-align: right;
      font-family: var(--mono);
    }

    .error-row {
      display: grid;
      grid-template-columns: 1fr auto 170px;
      gap: 10px;
      align-items: center;
      padding: 6px 0;
      border-bottom: 1px solid var(--border);
    }

    .error-bar {
      opacity: 0.8;
      width: 180px;
      overflow: hidden;
    }

    @media (max-width: 920px) {
      .kpis { grid-template-columns: repeat(2, 1fr); }
      .grid { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <h1>TaskManagerPlus AI Analyzer — HTML Report</h1>
        <div class="subtitle">Evidence-first • No-hallucination orientation • ${escapeHtml(generatedAt)}</div>
      </div>
      <div class="badges">
        ${statusBadge}
        ${pwVersion ? badge(`Playwright ${pwVersion}`, "neutral") : ""}
        ${projects.length ? badge(projects.join(", "), "neutral") : ""}
        <button class="btn" id="themeToggle" type="button">Toggle theme</button>
      </div>
    </header>

    <div class="kpis">
      ${renderKpi("Total tests", total)}
      ${renderKpi("Passed", passed)}
      ${renderKpi("Failed", failed)}
      ${renderKpi("Skipped", skipped)}
      ${renderKpi("Failure Rate", failureRateBadge)}
    </div>

    ${executiveSummaryHtml}
    ${componentFailuresHtml}
    ${flakyHtml}
    ${executionContextHtml}

    <section class="panel">
      <h2>Failure Distribution</h2>
      <div class="content">
        ${failureDistribution}
      </div>
    </section>

    <section class="panel">
      <h2>Failure Insights</h2>
      <div class="content">
        ${failureInsightsHtml}
      </div>
    </section>

    <section class="panel">
      <h2>Top Error Messages</h2>
      <div class="content">
        ${topErrorsHtml || "<p>No errors detected.</p>"}
      </div>
    </section>

    <section class="panel">
      <h2>Slowest Tests</h2>
      <div class="content">
        ${slowTestsHtml || "<p>No duration data available.</p>"}
      </div>
    </section>

    

    <section class="grid">
    
      <div class="panel">
        <h2>Primary Failure</h2>
        <div class="content">
          <div><strong>Test:</strong> <span class="mono">${escapeHtml(primaryTitle ?? "")}</span></div>
          <div class="small muted">Duration: ${escapeHtml(primaryDuration ?? "")} ms • ${escapeHtml(artifactsHint)}</div>
          <div style="margin-top:10px;"><strong>Error (grounded):</strong></div>
          <pre class="mono small">${escapeHtml(pwErrorMessage || "(no error message found)")}</pre>
          <div style="margin-top:10px;"><strong>Stack (trimmed):</strong></div>
          <pre class="mono small">${escapeHtml(pwErrorStack || "(no stack found)")}</pre>
        </div>
      </div>

      <div class="panel">
        <h2>Run Context</h2>
        <div class="content">
          <div><strong>Workers:</strong> ${escapeHtml(pwConfig?.workers ?? "")}</div>
          <div><strong>Timeout:</strong> ${escapeHtml((pwConfig?.projects?.[0]?.timeout) ?? "")}</div>
          <div><strong>Retries:</strong> ${escapeHtml((pwConfig?.projects?.[0]?.retries) ?? "")}</div>
          <p class="small muted" style="margin-top:10px;">
            Designed for portfolio visibility: KPIs → grounded evidence → actions.
          </p>
        </div>
      </div>
    </section>

    <section class="panel">
      <h2>Tests (first 20)</h2>
      <div class="content">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Title</th>
              <th>Status</th>
              <th class="num">Duration (ms)</th>
              <th>Error (trimmed)</th>
            </tr>
          </thead>
          <tbody>
            ${testsRows}
          </tbody>
        </table>
      </div>
    </section>

    <section class="grid">
      <div class="panel">
        <h2>Top Root Causes (Grounded)</h2>
        <div class="content">
          <div class="cards">
            ${rootCauseCards}
          </div>
        </div>
      </div>

      <div class="panel">
        <h2>Recommended Actions</h2>
        <div class="content">
          <ul>${actionItems}</ul>
          <h2 style="margin-top:14px; border-top:1px solid var(--border);">New Test Ideas</h2>
          <ul>${ideaItems}</ul>
        </div>
      </div>
    </section>

    <section class="panel">
      <h2>Primary Test Attachments (from Playwright)</h2>
      <div class="content">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Content Type</th>
              <th>Path</th>
            </tr>
          </thead>
          <tbody>${attachmentRows}</tbody>
        </table>
        <div class="footer">
          Tip: For a public portfolio, copy selected artifacts into a committed snapshot folder (out/examples/...).
        </div>
      </div>
    </section>

    <div class="footer">
      Generated by TaskManagerPlus AI Analyzer • Created by Maicon Fang • 
      <a href="https://github.com/maiconfang" target="_blank">github.com/maiconfang</a> • 
      ${escapeHtml(generatedAt)}
    </div>
  </div>

  <script>
    (function () {
      var key = 'tmpa_theme';
      var saved = localStorage.getItem(key);
      if (saved === 'dark' || saved === 'light') {
        document.documentElement.setAttribute('data-theme', saved);
      }

      var btn = document.getElementById('themeToggle');
      if (!btn) return;
      btn.addEventListener('click', function () {
        var current = document.documentElement.getAttribute('data-theme') || 'dark';
        var next = current === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem(key, next);
      });
    })();
  </script>
</body>
</html>`;
}

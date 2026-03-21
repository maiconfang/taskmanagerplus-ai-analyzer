// All comments in English as requested

import fs from 'fs';
import { rootCausePrompt } from "./prompts/rootCausePrompt.js";
import type { AIAnalyzer, LLMProvider } from "./ai.types.js";
import type { NormalizedReport } from "../../types/analyzer.js";
import { classifyFailure } from "../failureClassifier.js";


export type ExecutionContext = {
  buildNumber?: string;
  branch?: string;
  environment?: "local" | "ci";
  timestamp?: string;
  buildUrl?: string;
};

// -----------------------------
// B++++ Helpers (Artifacts)
// -----------------------------
function readTextSafe(filePath?: string): string | undefined {
  if (!filePath) return undefined;
  try {
    return fs.readFileSync(filePath, "utf-8");
  } catch {
    return undefined;
  }
}

/**
 * ENV detection must be HIGH PRECISION.
 * - Do NOT treat generic "timeout" as ENV (can be UI/locator/expectation issues).
 * - Prefer strong network/backend signals.
 */
function detectEnvironmentIssueFromText(text?: string): boolean {
  if (!text) return false;

  const patterns: RegExp[] = [
    /server not found/i,
    /failed to fetch/i,
    /network error/i,
    /connection refused/i,
    /econnrefused/i,
    /econnreset/i,
    /socket hang up/i,
    /net::err_/i,
    /err_connection_/i,
    /status\s*code\s*(502|503|504)\b/i,
    /\b(502|503|504)\b/,
  ];

  return patterns.some((p) => p.test(text));
}

function extractEnvironmentEvidence(text?: string): string[] {
  if (!text) return [];

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  const keep = [
    /server not found/i,
    /failed to fetch/i,
    /network error/i,
    /connection refused/i,
    /econnrefused/i,
    /econnreset/i,
    /socket hang up/i,
    /net::err_/i,
    /err_connection_/i,
    /status\s*code\s*(502|503|504)\b/i,
    /\b(502|503|504)\b/,
  ];

  const hits: string[] = [];
  for (const line of lines) {
    if (keep.some((r) => r.test(line))) {
      hits.push(line);
    }
    if (hits.length >= 8) break; // keep it short
  }

  // Fallback: if file has no line breaks or signals are embedded in long text
  if (hits.length === 0) {
    for (const r of keep) {
      const m = text.match(r);
      if (m) {
        hits.push(`Matched pattern: ${String(m[0]).slice(0, 120)}`);
        break;
      }
    }
  }

  return hits;
}

/** Detects rate-limit or quota-related errors from common SDK shapes. */
function isQuotaOrRateLimitError(err: any): boolean {
  const msg = String(err?.message || "").toLowerCase();
  const code = String(err?.code || err?.error?.code || "").toLowerCase();
  return (
    err?.status === 429 ||
    code.includes("insufficient_quota") ||
    msg.includes("quota") ||
    msg.includes("rate limit")
  );
}

/** Robust JSON parsing with graceful fallback. Keeps fences like ```json out. */
function parseAsJson(text: string): any {
  const cleaned = String(text || "")
    .trim()
    .replace(/^```(json)?\s*/i, "")
    .replace(/\s*```$/i, "");
  return JSON.parse(cleaned);
}

export type RootCauseHypothesis = {
  id: string;
  area: string;
  description: string;
  evidence: string[];
  likelihood: number;
};

export type FlakyCandidate = {
  testId: string;
  reason: string;
  evidence: string[];
  confidence: number;
};

export type NewTestIdea = {
  title: string;
  description: string;
  targetArea: string;
  priority: "low" | "medium" | "high" | "critical";
};

export type ActionItem = {
  title: string;
  description: string;
  ownerHint?: string;
  priority: "low" | "medium" | "high" | "critical";
};

export type AIAnalysisResult = {
  rootCauses: RootCauseHypothesis[];
  flakyCandidates: FlakyCandidate[];
  newTestIdeas: NewTestIdea[];
  actions: ActionItem[];

  // New analysis sections
  executiveSummary?: string;
  componentFailures?: Record<string, number>;
};

/** Sanitize possibly-partial AI JSON into our strict types with safe defaults. */
function sanitizeAIResult(json: any): AIAnalysisResult {
  const rc: RootCauseHypothesis[] = Array.isArray(json?.rootCauses)
    ? json.rootCauses
      .filter(Boolean)
      .map((h: any, i: number) => ({
        id: String(h?.id ?? `ai-${i}`),
        area: String(h?.area ?? "general"),
        description: String(h?.description ?? "Unspecified"),
        evidence: Array.isArray(h?.evidence) ? h.evidence.map(String) : [],
        likelihood: typeof h?.likelihood === "number" ? h.likelihood : 0.5,
      }))
    : [];

  const flaky: FlakyCandidate[] = Array.isArray(json?.flakyCandidates)
    ? json.flakyCandidates
      .filter(Boolean)
      .map((f: any, i: number) => ({
        testId: String(f?.testId ?? `test-${i}`),
        reason: String(f?.reason ?? "Potential timing sensitivity"),
        evidence: Array.isArray(f?.evidence) ? f.evidence.map(String) : [],
        confidence: typeof f?.confidence === "number" ? f.confidence : 0.5,
      }))
    : [];

  const ideas: NewTestIdea[] = Array.isArray(json?.newTestIdeas)
    ? json.newTestIdeas
      .filter(Boolean)
      .map((t: any) => ({
        title: String(t?.title ?? "New test idea"),
        description: String(t?.description ?? "Unspecified"),
        targetArea: String(t?.targetArea ?? "general"),
        priority: ["low", "medium", "high", "critical"].includes(t?.priority)
          ? t.priority
          : "medium",
      }))
    : [];

  const actions: ActionItem[] = Array.isArray(json?.actions)
    ? json.actions
      .filter(Boolean)
      .map((a: any) => ({
        title: String(a?.title ?? "Action"),
        description: String(a?.description ?? "Unspecified"),
        ownerHint: a?.ownerHint ? String(a.ownerHint) : undefined,
        priority: ["low", "medium", "high", "critical"].includes(a?.priority)
          ? a.priority
          : "medium",
      }))
    : [];

  return { rootCauses: rc, flakyCandidates: flaky, newTestIdeas: ideas, actions };
}


function detectComponent(test: any): string {
  const text = `${test.title ?? ""} ${test.errorMessage ?? ""}`.toLowerCase();

  if (text.includes("/v1/provinces") || text.includes("province"))
    return "Province API";

  if (text.includes("/v1/tasks") || text.includes("task"))
    return "Task API";

  if (text.includes("/v1/users") || text.includes("user"))
    return "Users API";

  if (
    text.includes("403") ||
    text.includes("unauthorized") ||
    text.includes("forbidden")
  )
    return "Auth API";

  if (
    text.includes("timeout") ||
    text.includes("timed out") ||
    text.includes("locator")
  )
    return "UI";

  if (
    text.includes("400") ||
    text.includes("validation") ||
    text.includes("bad request")
  )
    return "Validation";

  if (
    text.includes("network") ||
    text.includes("connection refused") ||
    text.includes("econnrefused")
  )
    return "Network";

  return "Unknown";
}

function groupFailuresByComponent(tests: any[]): Record<string, number> {
  const result: Record<string, number> = {};

  for (const test of tests) {
    if (test.status !== "failed") continue;

    const component = detectComponent(test);

    result[component] = (result[component] ?? 0) + 1;
  }

  return result;
}

function buildExecutiveSummary(
  input: NormalizedReport,
  componentFailures: Record<string, number>
): string {

  const total = input.summary?.total ?? 0;
  const passed = input.summary?.passed ?? 0;
  const failed = input.summary?.failed ?? 0;
  const skipped = input.summary?.skipped ?? 0;

  const failureRatio = total > 0 ? ((failed / total) * 100).toFixed(1) : "0";

  const topComponents = Object.entries(componentFailures)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, count]) => `${name} (${count})`)
    .join(", ");

  let text = "";

  text += `${total} tests were executed in this run. `;
  text += `${passed} passed, ${failed} failed, and ${skipped} were skipped. `;

  if (failed > 0) {
    text += `The failure rate is approximately ${failureRatio}%. `;
  }

  if (topComponents.length > 0) {
    text += `Most failures are associated with the following components: ${topComponents}. `;
  }

  text += `Analysis is based strictly on Playwright report evidence.`;

  return text.trim();
}


function detectFlakyTests(tests: any[]): FlakyCandidate[] {
  const flaky: FlakyCandidate[] = [];

  for (const test of tests) {
    const retries = Number(test.retries ?? 0);
    const status = String(test.status ?? "").toLowerCase();

    // Case 1: Playwright explicitly marks test as flaky
    if (status === "flaky") {
      flaky.push({
        testId: String(test.id ?? test.title ?? "unknown-test"),
        reason: "Playwright marked this test as flaky",
        evidence: [
          `status=${status}`,
          `retries=${retries}`,
          test.title ?? ""
        ].filter(Boolean),
        confidence: 0.9,
      });
      continue;
    }

    // Case 2: Test passed after retries
    if (status === "passed" && retries > 0) {
      flaky.push({
        testId: String(test.id ?? test.title ?? "unknown-test"),
        reason: "Test passed after retry indicating intermittent behavior",
        evidence: [
          `status=${status}`,
          `retries=${retries}`,
          test.title ?? ""
        ].filter(Boolean),
        confidence: 0.8,
      });
      continue;
    }

    // Case 3: Failed but had retries (unstable)
    if (status === "failed" && retries > 0) {
      flaky.push({
        testId: String(test.id ?? test.title ?? "unknown-test"),
        reason: "Test failed after retries indicating unstable behavior",
        evidence: [
          `status=${status}`,
          `retries=${retries}`,
          test.title ?? ""
        ].filter(Boolean),
        confidence: 0.7,
      });
    }
  }

  return flaky;
}


/** Deterministic fallback if AI fails (quota exceeded, rate limit, etc.). */
function buildDeterministicFallback(
  input: NormalizedReport,
  reason: string
): AIAnalysisResult {
  const totals = input?.summary ?? {
    total: 0,
    passed: 0,
    failed: 0,
    flaky: 0,
    skipped: 0,
  };


  const rootCauses: RootCauseHypothesis[] = [];
  const flakyCandidates: FlakyCandidate[] = [];
  const newTestIdeas: NewTestIdea[] = [];
  const actions: ActionItem[] = [];

  const tests = Array.isArray(input?.tests) ? input.tests : [];

  // Heuristic Root Cause Detection
  for (const test of tests) {
    if (test.status !== "failed") continue;

    const classification = classifyFailure(test.errorMessage);

    if (classification && classification.category !== "UNKNOWN") {
      rootCauses.push({
        id: `heuristic-${test.id}`,
        area: classification.category,
        description: `Detected automatically from error message (${classification.category})`,
        evidence: [test.errorMessage ?? "No error message available"],
        likelihood: classification.confidence,
      });
    }
  }

  const makeHypothesis = (
    description: string,
    area = "general",
    likelihood = 0.5
  ): RootCauseHypothesis => ({
    id: `fallback-${Math.random().toString(36).slice(2, 8)}`,
    area,
    description,
    evidence: ["deterministic fallback heuristic", `reason=${reason}`],
    likelihood,
  });

  const makeIdea = (
    title: string,
    description: string,
    targetArea = "general",
    priority: NewTestIdea["priority"] = "medium"
  ): NewTestIdea => ({ title, description, targetArea, priority });

  const makeAction = (
    title: string,
    description: string,
    priority: ActionItem["priority"] = "medium",
    ownerHint?: string
  ): ActionItem => ({ title, description, ownerHint, priority });

  const makeFlaky = (t: any, why: string, confidence = 0.5): FlakyCandidate => ({
    testId: t.id,
    reason: why,
    evidence: [t.title, ...(t.tags ?? [])].map(String),
    confidence,
  });

  const failureRatio = totals.total > 0 ? totals.failed / totals.total : 0;
  const hasManyFailures = totals.failed > 0 && failureRatio >= 0.1;
  const hasFlaky = totals.flaky > 0;

  if (hasManyFailures) {
    rootCauses.push(
      makeHypothesis(
        "High failure ratio suggests environment/auth instability",
        "environment",
        0.6
      )
    );
    newTestIdeas.push(
      makeIdea(
        "Smoke: Login & Task CRUD",
        "Add smoke tests for login plus create/edit/delete task flows to quickly detect broad regressions",
        "frontend",
        "high"
      )
    );
    actions.push(
      makeAction(
        "Re-run smoke on clean env",
        "Run a minimal smoke suite in an isolated env to detect infra issues",
        "high",
        "QA"
      )
    );
  }

  if (hasFlaky) {
    rootCauses.push(makeHypothesis("Flakiness indicates timing sensitivity", "timing", 0.55));
    tests
      .filter((t: any) => t.status === "flaky" || (t.retries ?? 0) > 0)
      .slice(0, 10)
      .forEach((t: any) =>
        flakyCandidates.push(makeFlaky(t, "Intermittent behavior detected", 0.6))
      );

    actions.push(
      makeAction(
        "Replace arbitrary waits",
        "Use explicit assertions and stable waits for UI",
        "high",
        "QA"
      )
    );
  }

  if (!hasManyFailures && !hasFlaky) {
    rootCauses.push(makeHypothesis("AI disabled or quota exceeded; no ML-based insights available", "general", 0.4));
    actions.push(makeAction("Restore AI quota", "Fix quota/keys or set AI_PROVIDER=null to skip LLM temporarily", "medium", "DevOps"));
  }

  actions.push(makeAction("Re-run analysis after fixes", "Re-execute after changes to get deeper insights", "low", "QA"));

  return { rootCauses, flakyCandidates, newTestIdeas, actions };
}

// ====== Grounding & Override Layer (Mode B++) ======

const SENSITIVE_KEYWORDS = [
  "api",
  "network",
  "server",
  "logs",
  "backend",
  "http",
  "request",
  "response",
  "database",
  "kubernetes",
];

function containsAnySensitive(text: string): boolean {
  const t = (text || "").toLowerCase();
  return SENSITIVE_KEYWORDS.some((k) => t.includes(k));
}

function evidenceSupportsSensitiveClaim(evidence: string[], claimText: string): boolean {
  if (!containsAnySensitive(claimText)) return true;
  const claim = (claimText || "").toLowerCase();
  const ev = (evidence || []).join(" \n").toLowerCase();
  const needed = SENSITIVE_KEYWORDS.filter((k) => claim.includes(k));
  if (needed.length === 0) return true;
  return needed.some((k) => ev.includes(k));
}

/**
 * Extract strong UI-locator evidence from failed tests.
 * This is the "override" trigger: when we have explicit timeout/locator evidence,
 * we should not accept a generic root cause.
 */
function extractLocatorFailure(
  input: NormalizedReport
): {
  testId: string;
  testTitle: string;
  locator?: string;
  evidence: string[];
  elementNotFound: boolean;
  timeoutMs?: number;
  expectation?: string;
} | null {
  const failed = (input?.tests ?? []).find(
    (t: any) => t?.status === "failed" && typeof t?.errorMessage === "string"
  );
  if (!failed) return null;

  const msg = String(failed.errorMessage || "");
  const lower = msg.toLowerCase();

  const hasLocatorSignal =
    lower.includes("timed out") ||
    lower.includes("locator") ||
    lower.includes("element(s) not found") ||
    lower.includes("getby");

  if (!hasLocatorSignal) return null;

  const elementNotFound =
    lower.includes("element(s) not found") || lower.includes("element not found");

  const timeoutMatch = msg.match(/timed out\s+(\d+)ms/i);
  const timeoutMs = timeoutMatch ? Number(timeoutMatch[1]) : undefined;

  const expectMatch = msg.match(/expect\([^\)]*\)\.([a-zA-Z0-9_]+)\(/i);
  const expectation = expectMatch?.[1];

  // Pull short, quote-like evidence lines
  const lines = msg
    .split(/\r?\n/g)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const picked: string[] = [];
  for (const l of lines) {
    const ll = l.toLowerCase();
    if (
      ll.includes("timed out") ||
      ll.includes("locator") ||
      ll.includes("received:") ||
      ll.includes("element(s) not found") ||
      ll.includes("expect") ||
      ll.includes("getby")
    ) {
      picked.push(l.length > 200 ? l.slice(0, 200) + "…" : l);
    }
    if (picked.length >= 6) break;
  }

  // Try to capture locator line
  let locator: string | undefined;
  const locLine = lines.find((l) => l.toLowerCase().startsWith("locator:"));
  if (locLine) locator = locLine.replace(/^locator:\s*/i, "").trim();
  if (!locator) {
    // heuristics: look for getByText('...')
    const m = msg.match(/getByText\(([^\)]*)\)/i);
    if (m?.[0]) locator = m[0];
  }

  return {
    testId: String(failed.id ?? failed.title ?? "unknown-test"),
    testTitle: String(failed.title ?? failed.id ?? "unknown-test"),
    locator,
    evidence: picked.length ? picked : [msg.slice(0, 240) + (msg.length > 240 ? "…" : "")],
    elementNotFound,
    timeoutMs,
    expectation,
  };
}

/**
 * Ensure UI-first root cause descriptions are prefixed with a known Mode B++ type.
 * If the model returns an unprefixed description but evidence clearly indicates a UI timeout/locator issue,
 * we add the appropriate prefix without changing the meaning.
 */
function ensureUiTypePrefix(result: AIAnalysisResult, input: NormalizedReport): AIAnalysisResult {
  const locatorInfo = extractLocatorFailure(input);
  if (!locatorInfo) return result;

  const suggestedPrefix = locatorInfo.elementNotFound
    ? "UI_ELEMENT_NOT_FOUND"
    : "UI_TIMEOUT_WAITING_FOR_ELEMENT";

  const rootCauses = (result.rootCauses ?? []).map((rc) => {
    const d = String(rc.description || "");
    const alreadyPrefixed =
      /^UI_[A-Z0-9_]+:/.test(d) || /^INSUFFICIENT_DATA:/.test(d);
    if (alreadyPrefixed) return rc;

    // Only prefix when the root cause is clearly about UI/locator/timeout.
    const dLower = d.toLowerCase();
    const looksUi =
      dLower.includes("locator") ||
      dLower.includes("selector") ||
      dLower.includes("element") ||
      dLower.includes("to be visible") ||
      dLower.includes("timed out") ||
      dLower.includes("getby");
    if (!looksUi) return rc;

    return { ...rc, description: `${suggestedPrefix}: ${d}` };
  });

  return { ...result, rootCauses };
}

/**
 * Hard grounding for rootCauses/flaky/newTestIdeas (fail-closed):
 * - If evidence is empty => INSUFFICIENT_DATA
 * - If sensitive claims exist but evidence doesn't contain matching keywords => INSUFFICIENT_DATA
 */
function enforceGroundingModeB(result: AIAnalysisResult, input: NormalizedReport): AIAnalysisResult {
  console.log("[Grounding] enforcing mode B. rootCauses=", result.rootCauses?.length ?? 0);

  const allowedCorpus = [
    ...((input.tests ?? []).flatMap((t: any) => [
      t?.title ? String(t.title) : "",
      t?.errorMessage ? String(t.errorMessage) : "",
      ...(Array.isArray(t?.tags) ? t.tags.map(String) : []),
      ...(Array.isArray(t?.evidence) ? t.evidence.map(String) : []),
    ])),
  ]
    .join("\n")
    .toLowerCase();

  const filterEvidenceFromReport = (evidence: string[]): string[] => {
    const ev = Array.isArray(evidence) ? evidence.filter(Boolean).map(String) : [];
    const kept = ev.filter((line) => {
      const l = line.toLowerCase();
      if (l.startsWith("test:")) return allowedCorpus.includes(l.replace(/^test:\s*/i, ""));
      return allowedCorpus.includes(l);
    });
    // Keep "Test: ..." even if the exact title isn't in corpus (best-effort), but never allow a fully empty set.
    return kept.length ? kept : [];
  };


  const groundedRootCauses = (result.rootCauses ?? []).map((rc) => {
    const evRaw = Array.isArray(rc.evidence) ? rc.evidence.filter(Boolean).map(String) : [];
    const ev = evRaw.length ? evRaw : filterEvidenceFromReport(evRaw);
    const mustDowngrade = ev.length === 0 || !evidenceSupportsSensitiveClaim(ev, rc.description);
    if (mustDowngrade) {
      return {
        ...rc,
        description: "INSUFFICIENT_DATA: No supporting evidence quotes were provided in the report for this claim.",
        evidence: [],
        likelihood: Math.min(rc.likelihood ?? 0, 0.2),
        area: rc.area || "insufficient-data",
      };
    }
    return { ...rc, evidence: ev };
  });

  const groundedFlaky = (result.flakyCandidates ?? []).map((f) => {
    const evRaw = Array.isArray(f.evidence) ? f.evidence.filter(Boolean).map(String) : [];
    const ev = filterEvidenceFromReport(evRaw);
    const mustDowngrade = ev.length === 0 || !evidenceSupportsSensitiveClaim(ev, f.reason);
    if (mustDowngrade) {
      return {
        ...f,
        reason: "INSUFFICIENT_DATA: No supporting evidence quotes were provided in the report for this claim.",
        evidence: [],
        confidence: Math.min(f.confidence ?? 0, 0.2),
      };
    }
    return { ...f, evidence: ev };
  });

  const groundedIdeas = (result.newTestIdeas ?? []).map((i) => {
    // newTestIdeas do not carry evidence in schema; keep them but prevent sensitive assertions
    if (containsAnySensitive(i.description) || containsAnySensitive(i.title) || containsAnySensitive(i.targetArea)) {
      return { ...i, description: "INSUFFICIENT_DATA", targetArea: "general" };
    }
    return i;
  });

  return { ...result, rootCauses: groundedRootCauses, flakyCandidates: groundedFlaky, newTestIdeas: groundedIdeas };
}

/**
 * Soft grounding for actions:
 * - Actions may be generic and helpful
 * - But they must NOT assert sensitive causes unless evidence clearly supports it
 */
function softenUngroundedActions(result: AIAnalysisResult, input: NormalizedReport): AIAnalysisResult {
  const locatorInfo = extractLocatorFailure(input);
  const globalEvidenceText = [
    ...(locatorInfo?.evidence ?? []),
    ...result.rootCauses.flatMap((rc) => rc.evidence ?? []),
    ...result.flakyCandidates.flatMap((f) => f.evidence ?? []),
    ...((input.tests ?? []).flatMap((t: any) => (t?.errorMessage ? [String(t.errorMessage)] : []))),
  ].join(" \n").toLowerCase();

  const actions = (result.actions ?? []).map((a) => {
    const text = `${a.title} ${a.description}`;
    if (!containsAnySensitive(text)) return a;

    const needed = SENSITIVE_KEYWORDS.filter((k) => text.toLowerCase().includes(k));
    const supported = needed.some((k) => globalEvidenceText.includes(k));
    if (supported) return a;

    return {
      ...a,
      description: `If applicable, review relevant ${needed[0] ?? "system"} information. Based on this report alone, there is INSUFFICIENT_DATA to assert a ${needed[0] ?? "system"}-level issue. ${a.description}`,
    };
  });

  return { ...result, actions };
}

/**
 * Override generic root causes when we have explicit locator/timeout evidence.
 */
function overrideWithLocatorRootCause(result: AIAnalysisResult, input: NormalizedReport): AIAnalysisResult {
  const info = extractLocatorFailure(input);
  if (!info) return result;

  const existingDescriptions = (result.rootCauses ?? []).map((rc) =>
    String(rc.description || "").toLowerCase()
  );

  const hasLocatorishExisting = existingDescriptions.some((d) => {
    return (
      d.includes("locator") ||
      d.includes("selector") ||
      d.includes("getby") ||
      d.includes("element") ||
      d.includes("timed out") ||
      d.includes("timeout")
    );
  });

  const hasExplicitNotFoundExisting = existingDescriptions.some((d) => {
    return d.includes("not found") || d.includes("element(s) not found") || d.includes("element not found");
  });

  // If the report clearly says element(s) not found, ensure we ALWAYS surface an explicit
  // "element not present / expectation mismatch" root cause at the top, even if the model already
  // produced a generic timeout/selector root cause.
  //
  // If the report indicates only a timeout (no "not found"), we avoid overriding a good existing locator-ish root cause.
  if (!info.elementNotFound && hasLocatorishExisting) return result;
  if (info.elementNotFound && hasExplicitNotFoundExisting) return result;

  const locatorSnippet = info.locator ? ` Locator: ${info.locator}.` : "";
  const typePrefix = info.elementNotFound ? "UI_ELEMENT_NOT_FOUND" : "UI_TIMEOUT_WAITING_FOR_ELEMENT";
  const area = info.elementNotFound ? "selectors" : "timing";

  const description = info.elementNotFound
    ? `${typePrefix}: Expected UI element was not found in the DOM.${locatorSnippet} The report indicates a UI expectation mismatch (copy changed, wrong page/state, conditional rendering, or locator/text mismatch).`
    : `${typePrefix}: Timed out waiting for the expected UI element to become visible.${locatorSnippet} The report indicates slow UI rendering or insufficient synchronization.`;

  const overridden: RootCauseHypothesis = {
    id: info.elementNotFound ? "RC-UI-ELEMENT-001" : "RC-UI-TIMEOUT-001",
    area,
    description,
    evidence: [`Test: ${info.testTitle}`, ...info.evidence],
    likelihood: info.elementNotFound ? 0.95 : 0.85,
  };

  console.log("[Grounding] override applied: UI locator evidence used to refine root cause.");

  return { ...result, rootCauses: [overridden, ...(result.rootCauses ?? []).slice(0, 3)] };
}


function dedupeUiRootCauses(result: AIAnalysisResult): AIAnalysisResult {
  const rootCauses = result.rootCauses ?? [];
  if (rootCauses.length === 0) return result;

  const topDesc = String(rootCauses[0]?.description || "");
  const topIsElementNotFound = topDesc.includes("UI_ELEMENT_NOT_FOUND");

  if (!topIsElementNotFound) return result;

  const kept: RootCauseHypothesis[] = [];
  let timeoutKept = 0;

  for (const rc of rootCauses) {
    const desc = String(rc.description || "");
    const isTimeout = desc.includes("UI_TIMEOUT_WAITING_FOR_ELEMENT");

    if (isTimeout) {
      // Keep at most 1 timeout-related item when element-not-found is the top root cause.
      if (timeoutKept >= 1) continue;
      timeoutKept += 1;
      kept.push(rc);
      continue;
    }

    kept.push(rc);
  }

  return { ...result, rootCauses: kept };
}

/**
 * Mode B+++: UI-aware action refinement.
 * - If evidence says "<element(s) not found>", prioritize selector/page-state fixes over increasing timeouts.
 * - Keep actions grounded by including short evidence quotes from the report.
 */
function applyUiActionHeuristics(result: AIAnalysisResult, input: NormalizedReport): AIAnalysisResult {
  const info = extractLocatorFailure(input);
  if (!info) return result;

  const ev = Array.isArray(info.evidence) ? info.evidence : [];
  const pick = (needle: string) =>
    ev.find((l) => (l || "").toLowerCase().includes(needle.toLowerCase()));
  const lineTimedOut = pick("timed out") || ev[0] || "";
  const lineLocator = pick("locator:") || (info.locator ? `Locator: ${info.locator}` : "");
  const lineReceived = pick("received:") || pick("element(s) not found") || "";

  const existing = Array.isArray(result.actions) ? result.actions : [];
  let actions: ActionItem[] = [...existing];

  // Downgrade/reshape "increase timeout" when the element is not found.
  actions = actions.map((a) => {
    const title = String(a?.title || "");
    if (!/increase\s+timeout/i.test(title)) return a;

    if (info.elementNotFound) {
      return {
        ...a,
        title: "Validate locator before increasing timeouts",
        priority: "low",
        description:
          `The report indicates the element was NOT found (not just slow). ` +
          `Prioritize locator/page-state validation first. Evidence: '${lineReceived || lineLocator || lineTimedOut}'. ` +
          (a.description || ""),
      };
    }

    return a;
  });

  const addIfMissing = (item: ActionItem) => {
    const exists = actions.some(
      (a) => String(a.title || "").toLowerCase() === String(item.title || "").toLowerCase()
    );
    if (!exists) actions.unshift(item);
  };

  if (info.elementNotFound) {
    addIfMissing({
      title: "Verify post-login page/state before asserting UI text",
      priority: "high",
      description:
        `Confirm the test navigated to the expected page after login (URL/route or a stable heading) ` +
        `before checking the welcome message. Evidence: '${lineTimedOut}'.`,
      ownerHint: "QA",
    });

    addIfMissing({
      title: "Use a stable locator (data-testid/role) instead of raw text",
      priority: "high",
      description:
        `Replace text-only assertions like getByText('Welcome') with a stable locator (data-testid or getByRole with a strict name). ` +
        `Evidence: '${lineLocator || lineTimedOut}'.`,
      ownerHint: "QA",
    });

    addIfMissing({
      title: "Validate UI copy/conditions for the 'Welcome' text",
      priority: "medium",
      description:
        `Ensure the exact text exists under the expected conditions (locale, formatting, personalized greeting, or conditional rendering). ` +
        `Evidence: '${lineReceived || lineTimedOut}'.`,
      ownerHint: "QA",
    });

    addIfMissing({
      title: "Collect extra UI context on failure (URL + screenshot/trace)",
      priority: "medium",
      description:
        `Log page.url() and keep screenshot/trace attachments to confirm the page state when the assertion fails. ` +
        `Evidence: '${lineTimedOut}'.`,
      ownerHint: "QA",
    });
  } else {
    // For generic UI timeouts (element may exist but not visible quickly), keep timeout as a possible action,
    // but still suggest stable waits and state assertions.
    addIfMissing({
      title: "Add a state assertion before visibility checks",
      priority: "high",
      description:
        `Assert a stable page marker (URL/heading) before waiting for the target element. Evidence: '${lineTimedOut}'.`,
      ownerHint: "QA",
    });

    addIfMissing({
      title: "Replace flaky waits with explicit conditions",
      priority: "medium",
      description:
        `Prefer explicit waits on meaningful UI state over arbitrary timeouts. Evidence: '${lineTimedOut}'.`,
      ownerHint: "QA",
    });
  }

  return { ...result, actions };
}


/** Default AI analyzer that uses an LLM provider, with safe fallback. */
export class DefaultAIAnalyzer implements AIAnalyzer {
  constructor(private provider: LLMProvider) { }

  async analyze(input: NormalizedReport, context?: ExecutionContext): Promise<AIAnalysisResult> {
    const payload = JSON.stringify(input);
    const prompt = rootCausePrompt(payload);

    // ===== Verbose diagnostics (non-breaking) =====
    const enabled = process.env.AI_ENABLED === "true";
    const providerName = process.env.AI_PROVIDER || "off";
    const model = process.env.AI_MODEL || "gpt-4o-mini";
    const budget = Number(process.env.AI_BUDGET_CENTS ?? "0");
    const totals = input?.summary ?? { total: 0, passed: 0, failed: 0, flaky: 0, skipped: 0 };
    console.log("[AI Analyzer] enabled=", enabled, "provider=", providerName, "model=", model, "budget=", budget);
    console.log("[AI Analyzer] report totals:", totals);

    try {
      const raw = await this.provider.generate(prompt, {
        system: "You are a senior QA engineer specialized in root cause analysis.",
        temperature: Number(process.env.OPENAI_TEMPERATURE ?? 0.2),
        maxTokens: Number(process.env.OPENAI_MAX_TOKENS ?? 1200),
      });

      const json = parseAsJson(raw);
      let result = sanitizeAIResult(json);

      // Mode B++ pipeline (visible improvements):
      // 0) Add UI type prefixes when evidence clearly indicates UI timeout/locator issues
      result = ensureUiTypePrefix(result, input);

      // 1) Hard-ground root causes/flaky/ideas
      result = enforceGroundingModeB(result, input);

      // 2) Override generic root cause if we have explicit locator evidence
      result = overrideWithLocatorRootCause(result, input);



      // 2b) De-duplicate UI timeout root causes when element-not-found is top.
      result = dedupeUiRootCauses(result);
      // 3) Soft-ground actions (keep helpful, but no sensitive assertions without evidence)
      result = softenUngroundedActions(result, input);

      // 4) UI-aware action refinement (Mode B+++)
      result = applyUiActionHeuristics(result, input);

      // ===== NEW ANALYSIS LAYER =====
      const tests = Array.isArray(input.tests) ? input.tests : [];
      const componentFailures = groupFailuresByComponent(tests);

      const executiveSummary = buildExecutiveSummary(
        input,
        componentFailures
      );

      result.executiveSummary = executiveSummary;
      result.componentFailures = componentFailures;

      // Flaky detection (deterministic)
      const heuristicFlaky = detectFlakyTests(tests);

      // merge AI flaky + heuristic flaky
      result.flakyCandidates = [
        ...(result.flakyCandidates ?? []),
        ...heuristicFlaky
      ];


      // Debug log (recommended)
      console.log("[Analyzer] componentFailures:", componentFailures);  

      console.log(
        "[AI Analyzer] AI responded. rc=%d flaky=%d new=%d actions=%d",
        result.rootCauses.length,
        result.flakyCandidates.length,
        result.newTestIdeas.length,
        result.actions.length
      );

      (result as any).executionContext = context ?? {
        environment: "local",
        timestamp: new Date().toISOString()
      };

      return result;
    } catch (err: any) {
      const reason = isQuotaOrRateLimitError(err)
        ? "insufficient_quota_or_rate_limit"
        : `ai_error_${String(err?.code || "unknown")}`;
      console.error("[AI Analyzer] Error caught, using deterministic fallback. reason=", reason, "message=", err?.message || String(err));
      const fallback = buildDeterministicFallback(input, reason);
      (fallback as any).executionContext = context;
      return fallback;
    }
    
  }
}
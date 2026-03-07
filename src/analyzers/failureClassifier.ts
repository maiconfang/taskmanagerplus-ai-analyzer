// src/analyzers/failureClassifier.ts
// Simple deterministic classification of failures based on error messages

export type FailureCategory =
  | "AUTH_FAILURE"
  | "RESOURCE_NOT_FOUND"
  | "VALIDATION_ERROR"
  | "UI_TIMEOUT"
  | "UI_ELEMENT_NOT_FOUND"
  | "UNKNOWN";

export type FailureClassification = {
  category: FailureCategory;
  confidence: number;
};

export function classifyFailure(errorMessage?: string): FailureClassification | null {
  if (!errorMessage) return null;

  const msg = errorMessage.toLowerCase();

  // 403 / authorization problems
  if (
    msg.includes("403") ||
    msg.includes("forbidden") ||
    msg.includes("unauthorized")
  ) {
    return {
      category: "AUTH_FAILURE",
      confidence: 0.9,
    };
  }

  // 404
  if (msg.includes("404") || msg.includes("not found")) {
    return {
      category: "RESOURCE_NOT_FOUND",
      confidence: 0.9,
    };
  }

  // 400 / validation
  if (
    msg.includes("400") ||
    msg.includes("bad request") ||
    msg.includes("validation")
  ) {
    return {
      category: "VALIDATION_ERROR",
      confidence: 0.85,
    };
  }

  // Playwright timeout
  if (msg.includes("timeout") || msg.includes("timed out")) {
    return {
      category: "UI_TIMEOUT",
      confidence: 0.85,
    };
  }

  // Locator failures
  if (
    msg.includes("locator") ||
    msg.includes("toBeVisible".toLowerCase()) ||
    msg.includes("element(s) not found")
  ) {
    return {
      category: "UI_ELEMENT_NOT_FOUND",
      confidence: 0.8,
    };
  }

  return {
    category: "UNKNOWN",
    confidence: 0.3,
  };
}

# TaskManagerPlus AI Analyzer 🧠🔍
**Evidence-first analysis for Playwright test reports**

> Turn large Playwright JSON reports into **clear summaries, grounded root causes, and prioritized actions** — without hallucinations.

> **Anti‑hallucination guarantee**  
> This analyzer **never invents root causes**.  
> If evidence does not exist in the Playwright report, the result is **`INSUFFICIENT_DATA`**.


---

## TL;DR (for busy readers)
- Reads **real Playwright JSON** reports
- Produces **evidence-based** summaries and AI analysis
- Blocks speculative causes (hard-grounded)
- Optional real AI (budget-controlled, safe by default)
- Built for **QA Engineers, SDETs, QA Leads & Managers**

---

## The Problem
Playwright reports are powerful but often:
- Too large to scan quickly
- Hard to translate into *decisions*
- Easy to misinterpret with speculative AI analysis

**QA needs answers grounded in evidence.**

---

## The Solution
TaskManagerPlus AI Analyzer:
1. Parses the raw Playwright report (suites → specs → tests → results)
2. Extracts **only what actually happened**
3. Applies **QA heuristics**
4. Generates **clear outputs** with references to real evidence

No guessing. No invented backend issues. Just facts.

---

## What This Tool Generates
- `summary.json` → structured facts
- `summary.md` → human-readable overview
- `ai-analysis.json` → grounded root causes, actions, and priorities

---

## Grounded Analysis Modes
### Mode B — Evidence Required
- If evidence is missing → `INSUFFICIENT_DATA`
- Prevents speculation

### Mode B++ — QA Heuristics
- Locator failures vs page state
- Visibility vs timeout
- UI-focused reasoning

### Mode B+++ — Hard Grounding (Current)
- **Every claim must cite report evidence**
- Backend/API causes blocked unless explicitly present
- Priority order follows QA best practices:
  `locators & state > timing > environment`

---

## Curated Project Structure (Key Parts)
```
src/
  analyzers/ai/        # grounded AI analysis + heuristics
  analyzers/summary/   # report → factual summary
  readers/             # Playwright JSON reader & normalizer
  formatters/          # summary.md formatting
  writers/             # writes summary & analysis outputs
tests/                 # Vitest tests
scripts/               # snapshot tooling (portfolio proof)
out/examples/           # committed snapshots (proof of execution)
```

> Full structure is intentionally organized to keep analysis logic, formatting, and IO responsibilities clearly separated.

---

## How It Works (Step-by-Step)
1. Load a Playwright JSON report
2. Normalize test results
3. Generate a factual summary
4. Apply grounded heuristics
5. (Optional) Call AI provider
6. Produce final analysis outputs

---

## Commands
```bash
npm install
npm run build
npm test
```

### Analyze a report (no AI, default & safe)
```bash
node dist/main.js "<path>/playwright-report.json"
```

---

## ⚙️ How to Run (with real AI)

### PowerShell (Windows)
```powershell
$env:AI_PROVIDER="openai"
$env:AI_MODEL="gpt-4o-mini"
$env:AI_ENABLED="true"
$env:AI_BUDGET_CENTS="500"
$env:OPENAI_API_KEY="YOUR_OPENAI_API_KEY_HERE"
```

### Bash (macOS / Linux / Git Bash)
```bash
export AI_PROVIDER="openai"
export AI_MODEL="gpt-4o-mini"
export AI_ENABLED="true"
export AI_BUDGET_CENTS="500"
export OPENAI_API_KEY="YOUR_OPENAI_API_KEY_HERE"
```

**Notes**
- `AI_ENABLED` works as a feature flag (safe by default)
- `AI_BUDGET_CENTS` prevents unexpected costs
- API keys are never committed (see `.env.example`)

---


## 📸 Generate a Snapshot (Portfolio Proof) 

After running an analysis, you can generate a **versioned snapshot** for portfolio and documentation purposes.

These snapshots are folders automatically created inside **`out/examples/`**.  
They contain copies of the main analysis files generated during a real execution, making it easy to locate, review, and share past results.

Each snapshot represents a specific run and serves as permanent portfolio evidence.



### Default (recommended for daily use)
In this project, the Playwright report path is **already configured** in the `package.json`.
This means you can simply run:

```bash
npm run analyze:real:snapshot
```

This will:
- Analyze the predefined Playwright JSON report
- Create a timestamped folder under `out/examples/`
- Copy:
  - `summary.md`
  - `summary.json`
  - `ai-analysis.json`

### Custom report path (optional)
If you want to analyze a **different Playwright report** or use this analyzer as a **generic tool**, you can run:

```bash
npm run analyze:real:snapshot "<path>/playwright-report.json"

npm run analyze:real:snapshot "C:\Desenvolvimento\workspace\taskmanagerplus-tests\ui-tests\reports\ui\playwright-report.json"

```

### Notes
- Snapshots are committed to Git as **proof of real execution**
- Runtime outputs under `out/` are intentionally ignored
- Snapshots are always generated **from the current analysis output**
- The analyzer never edits snapshots manually

---

## Evidence-First Output (Example)
```json
{
  "rootCause": "Element not found",
  "evidence": [
    "Locator: button[data-testid=submit]",
    "Error: strict mode violation"
  ],
  "priority": "high",
  "action": "Fix locator or ensure element is rendered before interaction"
}
```

---

## Portfolio Proof: Snapshots
The `out/examples/` folder contains **versioned snapshots** of real analyses.

Why this matters:
- Proves execution (not mock data)
- Shows evolution over time
- Demonstrates QA reasoning and prioritization

Only snapshots are committed. Runtime outputs are ignored.

---

---

## 🔍 Trace & Artifacts Integration (Mode B++++)

In addition to the Playwright JSON report, this analyzer can also read **execution artifacts** such as:

- `trace.zip` (Playwright trace viewer data)
- `error-context.md` (failure context)
- `test-failed-*.png` (screenshots)
- `video.webm` (failure recording)

These artifacts allow the analyzer to:

- Distinguish **UI bugs vs environment issues**
- Detect **element-not-found vs timeout** failures
- Provide stronger, visual-backed evidence
- Prevent false root-cause classification

This is known as **Mode B++++ (Trace-Aware Grounding)**.

---

## ▶️ How to Run (with Trace & Screenshots)

To enable trace and artifact analysis, you must also provide the
Playwright `test-results` directory.

### Example (Windows / PowerShell)

```powershell
node dist/main.js `
  "C:\path\to\playwright-report.json" `
  --testResultsDir "C:\path\to\ui-tests\test-results"
```

### Example (macOS / Linux / Git Bash)

```bash
node dist/main.js \
  "/path/to/playwright-report.json" \
  --testResultsDir "/path/to/ui-tests/test-results"
```

### Using npm script (recommended)

If you have a script configured in `package.json`:

```bash
npm run analyze:real -- "<path>/playwright-report.json" --testResultsDir "<path>/test-results"
```

> Note: The `--` is required to forward arguments to Node.js.

---

## 📂 How Artifacts Are Used

When `--testResultsDir` is provided, the analyzer will automatically:

1. Scan each test folder
2. Collect available artifacts
3. Attach them to the normalized report
4. Use them as grounded evidence during analysis

Example internal structure:

```json
"artifacts": {
  "testResultsDir": ".../test-results",
  "folders": [
    {
      "folder": "login-test-chromium",
      "traceZip": ".../trace.zip",
      "errorContext": ".../error-context.md",
      "screenshot": ".../test-failed-1.png"
    }
  ]
}
```

This ensures that every major conclusion can be traced back to
**real execution data**, not assumptions.

---

## 🧭 When to Use Trace Mode

Use `--testResultsDir` when:

✅ Investigating flaky tests  
✅ Debugging UI timing issues  
✅ Validating environment problems  
✅ Preparing portfolio evidence  
✅ Reviewing CI failures  

It is especially recommended for:
- CI/CD pipelines
- Regression analysis
- Portfolio snapshots

---


### 📌 Real example (Windows / PowerShell)

Below is a **real, copy‑paste example** from a local setup, showing exactly how to run the analyzer
with both the Playwright JSON report **and** trace artifacts:

```powershell
node dist/main.js `
  "C:\Desenvolvimento\workspace\taskmanagerplus-tests\ui-tests\reports\ui\playwright-report.json" `
  --testResultsDir "C:\Desenvolvimento\workspace\taskmanagerplus-tests\ui-tests\test-results"
```

This example helps when:
- You want a **quick reference** without adapting paths mentally
- You are debugging locally
- You want to ensure the CLI arguments are correct

> Adjust only the paths to match your machine — the command structure stays the same.


---

## 🚀 Advanced Usage: Trace Mode & NPM Scripts

This section documents the advanced execution modes for trace-aware and
AI-assisted analysis.

---

### ▶️ Analyze with Trace Artifacts (No AI)

``` bash
npm run analyze:real:trace -- "<path>/playwright-report.json" --testResultsDir "<path>/test-results"
```

---

### ▶️ Analyze with Trace + OpenAI

``` bash
npm run analyze:real:trace:openai -- "<path>/playwright-report.json" --testResultsDir "<path>/test-results"
```

---

### ▶️ Analyze with Trace (Free / AI Off)

``` bash
npm run analyze:real:trace:free -- "<path>/playwright-report.json" --testResultsDir "<path>/test-results"
```

---

### 📸 Snapshot with Trace (Portfolio Proof)

``` bash
npm run analyze:real:snapshot -- "<path>/playwright-report.json" --testResultsDir "<path>/test-results"
```

This will:

-   Run the analyzer with trace evidence
-   Generate `summary.md`, `summary.json`, and `ai-analysis.json`
-   Create a timestamped folder in `out/examples/`

---

### 🧭 When to Use Trace Mode

Use `--testResultsDir` when:

✅ Investigating flaky tests\
✅ Debugging UI timing issues\
✅ Validating environment problems\
✅ Preparing portfolio evidence\
✅ Reviewing CI failures

Recommended for:

-   CI/CD pipelines
-   Regression analysis
-   Long-term portfolio snapshots

---

### ⚠️ Important Notes

-   Always use `--` before arguments so npm forwards them correctly
-   Ensure Playwright is run with trace enabled:

``` bash
npx playwright test --trace on
```

-   Trace files (`trace.zip`) are automatically detected from
    `test-results`

---


### 📌 Real Local Example (Windows / PowerShell)

Below is a real example from a local setup, using the current folder
structure of this project and the test repository.

``` powershell
npm run analyze:real:trace -- `
"C:\Desenvolvimento\workspace\taskmanagerplus-tests\ui-tests\reports\ui\playwright-report.json" `
--testResultsDir "C:\Desenvolvimento\workspace\taskmanagerplus-tests\ui-tests\test-results"
```

If the line break causes issues, use the single-line version:

``` powershell
npm run analyze:real:trace -- "C:\Desenvolvimento\workspace\taskmanagerplus-tests\ui-tests\reports\ui\playwright-report.json" --testResultsDir "C:\Desenvolvimento\workspace\taskmanagerplus-tests\ui-tests\test-results"
```

This example is useful when: - Debugging locally - Validating artifact
detection - Reproducing failures - Preparing portfolio evidence

> Adjust only the paths --- the command structure remains the same.

---



## 🔐 Using OpenAI API Key (PowerShell)

To use real AI with `analyze:real:trace:openai`, you must configure your
OpenAI API key as an environment variable.

---

### ✅ Step 1: Set the API Key (Temporary -- Current Session Only)

Run this in PowerShell:

``` powershell
$env:OPENAI_API_KEY="YOUR_API_KEY_HERE"
```

Example:

``` powershell
$env:OPENAI_API_KEY="sk-abc123xyz"
```

This key will remain active only while this terminal is open.

---

### ✅ Step 2: (Optional) Verify the Key

To confirm the variable is set:

``` powershell
echo $env:OPENAI_API_KEY
```

If the key appears, it is correctly configured.

---

### ✅ Step 3: Run the Analyzer with OpenAI

After setting the key, run your normal command:

``` powershell
npm run analyze:real:trace:openai -- `
"C:\Desenvolvimento\workspace\taskmanagerplus-tests\ui-tests\reports\ui\playwright-report.json" `
--testResultsDir "C:\Desenvolvimento\workspace\taskmanagerplus-tests\ui-tests\test-results"
```

---

### ⚡ One-Line Alternative (Temporary)

You can also run everything in one line:

``` powershell
$env:OPENAI_API_KEY="YOUR_API_KEY_HERE"; npm run analyze:real:trace:openai -- "C:\Desenvolvimento\workspace\taskmanagerplus-tests\ui-tests\reports\ui\playwright-report.json" --testResultsDir "C:\Desenvolvimento\workspace\taskmanagerplus-tests\ui-tests\test-results"
```

---

### 💾 Permanent Setup (Windows)

To save the key permanently on your system:

``` powershell
setx OPENAI_API_KEY "YOUR_API_KEY_HERE"
```

After running this, close and reopen PowerShell.

---

### ⚠️ Security Notes

-   Never commit API keys to GitHub
-   Do NOT place keys directly in commands or source files
-   Always use environment variables

---


## AI Providers & Safety
- Supports real AI providers via environment variables
- Safe fallback / mock mode available
- Backend/API root causes are **blocked** unless explicitly present in the report
- No API keys are stored in the repository

---

## Who This Is For
- QA Engineers & SDETs
- QA Leads & Managers
- Recruiters evaluating QA automation & analysis skills

---

## ⚠️ Common Setup Issues (and How to Fix Them)

When running the analyzer for the first time, you may encounter some
common setup errors.\
These usually happen when dependencies are not installed or when the
TypeScript project has not been compiled yet.

------------------------------------------------------------------------

### 1️⃣ Error: `cross-env is not recognized`

Example:

    'cross-env' is not recognized as an internal or external command

This error occurs when project dependencies have not been installed.

#### Solution

Run the following command in the project root:

    npm install

This will install all required dependencies listed in `package.json`,
including `cross-env`.

------------------------------------------------------------------------

### 2️⃣ Error: `Cannot find module dist/main.js`

Example:

    Error: Cannot find module '.../taskmanagerplus-ai-analyzer/dist/main.js'

This happens because the project uses **TypeScript**, and the compiled
JavaScript files inside the `dist/` folder have not been generated yet.

#### Solution

Compile the project before running the analyzer:

    npm run build

This command compiles the TypeScript source code and generates the
`dist/` directory.

------------------------------------------------------------------------

### ✅ Recommended Workflow

When setting up the project for the first time, run the following
commands:

    npm install
    npm run build

After that, you can execute the analyzer normally:

    npm run analyze:real

or

    npm run analyze:real:trace

or

    npm run analyze:real:trace:openai

------------------------------------------------------------------------

💡 **Tip:** The `dist/` folder is intentionally excluded from GitHub
(`.gitignore`), so every new environment must run `npm run build` before
executing the analyzer.


---

## Why I Built This
This project represents:
- Care and discipline
- Curiosity and experimentation
- A belief that QA analysis should be **clear, grounded, and explainable**

Built not just to work — but to **teach, explain, and prove** good QA thinking.

---

👋 Created with ❤️ by **Maicon Fang**

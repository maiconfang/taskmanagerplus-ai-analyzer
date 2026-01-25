import fs from 'fs';
import path from 'path';

export interface TestArtifacts {
  folder: string;
  traceZip?: string;
  errorContext?: string;
  screenshot?: string;
  video?: string;
}

export function collectArtifacts(testResultsDir: string): TestArtifacts[] {
  if (!fs.existsSync(testResultsDir)) {
    console.warn(`[Artifacts] testResultsDir not found: ${testResultsDir}`);
    return [];
  }

  const entries = fs.readdirSync(testResultsDir, { withFileTypes: true });

  const results: TestArtifacts[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;

    const folderPath = path.join(testResultsDir, entry.name);
    const files = fs.readdirSync(folderPath);

    const artifacts: TestArtifacts = {
      folder: entry.name,
    };

    for (const file of files) {
      const full = path.join(folderPath, file);

      if (file === 'trace.zip') {
        artifacts.traceZip = full;
      }

      if (file === 'error-context.md') {
        artifacts.errorContext = full;
      }

      if (file.startsWith('test-failed') && file.endsWith('.png')) {
        artifacts.screenshot = full;
      }

      if (file.endsWith('.webm')) {
        artifacts.video = full;
      }
    }

    results.push(artifacts);
  }

  console.log(`[Artifacts] Collected ${results.length} test folders`);

  return results;
}

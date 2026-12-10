import { createReadStream, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { stripVTControlCharacters } from "node:util";

export function createTestLogPath(label) {
  return join(mkdtempSync(join(tmpdir(), `boxcycle-${label}-`)), "output.log");
}

export async function printTestLogSummary(file, { failed }) {
  const tail = [];
  const failures = [];
  const summaries = [];
  let firstError;
  const reader = createInterface({ input: createReadStream(file), crlfDelay: Infinity });
  for await (const raw of reader) {
    const line = stripVTControlCharacters(raw).trimEnd();
    const excerpt = line.length > 240 ? `${line.slice(0, 240)}…` : line;
    if (tail.length === 60) tail.shift();
    tail.push(excerpt);
    if (/^\s*\d+ (?:passed|failed|flaky|skipped|interrupted|did not run)\b/.test(line)) {
      if (summaries.length === 6) summaries.shift();
      summaries.push(excerpt.trim());
    }
    if (/^\s*(?:✖\s+\S.*\(.*\)|\d+\)\s+\[)/.test(line) && failures.length < 8) {
      failures.push(excerpt.trim());
    }
    if (!firstError && /^\s*(?:\S*Error\b|AssertionFailed\b|Failed to\b)/i.test(line)) {
      firstError = excerpt.trim();
    }
  }

  for (const summary of summaries) console.log(summary);
  if (failed) {
    for (const failure of failures) console.log(failure);
    if (firstError) console.log(`첫 오류 — ${firstError}`);
    if (tail.length) console.log(`마지막 ${tail.length}줄\n${tail.join("\n")}`);
  }
}

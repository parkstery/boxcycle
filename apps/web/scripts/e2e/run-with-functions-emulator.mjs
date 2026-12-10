/**
 * Functions 에뮬레이터 포함 e2e — playwright 가 .env.emulator(VITE_FUNCTIONS_EMULATOR_HOST) 를 쓰도록 플래그를 켠다.
 */
import { spawnSync } from "node:child_process";
import { closeSync, openSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createTestLogPath, printTestLogSummary } from "../test-log.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, "../..");
const repoRoot = path.resolve(webRoot, "../..");

const inner = process.argv.slice(2).join(" ");
if (!inner.trim()) {
  console.error("Usage: run-with-functions-emulator.mjs <playwright test …>");
  process.exit(1);
}

process.env.RTW_E2E_WITH_FUNCTIONS = "1";

const configPath = path.join(repoRoot, "firebase.json");
const quotedInner = `"${inner.replace(/"/g, '\\"')}"`;
const command =
  `firebase emulators:exec --only auth,firestore,database,functions ` +
  `--project boxcycle-dc2df --config "${configPath}" ${quotedInner}`;

function run(stdio) {
  return spawnSync(command, { cwd: webRoot, stdio, shell: true, env: process.env });
}

if (/(?:^|\s)--(?:ui|debug)(?:\s|=|$)/.test(inner)) {
  const result = run("inherit");
  if (result.error) console.error(result.error.message);
  process.exitCode = result.status ?? 1;
} else {
  const logFile = createTestLogPath("e2e");
  console.log(`E2E 시작 · 전체 로그 ${logFile}`);
  const fd = openSync(logFile, "w");
  let result;
  try {
    result = run(["inherit", fd, fd]);
  } finally {
    closeSync(fd);
  }
  process.exitCode = result.status ?? 1;
  if (result.error) console.error(result.error.message);
  await printTestLogSummary(logFile, { failed: process.exitCode !== 0 });
}

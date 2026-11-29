/**
 * 접속 read 실측용 Playwright 설정 — **독립 설정**(본 설정의 스펙만 실행한다).
 *
 * 왜 (2026-11-30 · 07-entry-read-task A1) —
 * 계측은 dev 서버가 `firebase/firestore` 를 갈아끼운 상태에서만 성립한다.
 * 그래서 본 `playwright.config.ts` 와 분리했다. `*.audit.ts` 는 본 설정의
 * testMatch(`*.spec.ts` 패턴) 에 걸리지 않아 **일반 e2e 에 섞이지 않는다**.
 *
 * 실행:
 *   node "C:\20.HDev\boxcycle\apps\web\scripts\e2e\run-with-deadline.mjs" --limit-sec 900 -- ^
 *   node "C:\20.HDev\boxcycle\apps\web\scripts\e2e\run-with-functions-emulator.mjs" ^
 *   "npx playwright test --config scripts/entry-read-audit/playwright.config.ts"
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";
import { loadEnv } from "vite";
import { resolveDevPort } from "../../devPort";
import { isolatedWebEnvironment } from "../../e2eIsolation";

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, "../..");

// 이 설정이 로드될 때 에뮬레이터 환경이 아니면 즉시 중단한다(운영 접속 방지).
const isolatedEnv = isolatedWebEnvironment(process.env);

function resolveEmulatorMapboxToken(): string | undefined {
  const modeEnv = loadEnv("emulator", webRoot, "VITE_");
  const baseEnv = loadEnv("", webRoot, "VITE_");
  const fromMode = modeEnv.VITE_MAPBOX_ACCESS_TOKEN?.trim();
  const fromBase = baseEnv.VITE_MAPBOX_ACCESS_TOKEN?.trim();
  if (fromMode && !fromMode.includes("fake-token-for-emulator")) return fromMode;
  if (fromBase?.startsWith("pk.")) return fromBase;
  return fromMode || fromBase;
}

const DEV_PORT = resolveDevPort(true);
const DEV_URL = `http://127.0.0.1:${DEV_PORT}`;
const emulatorMapboxToken = resolveEmulatorMapboxToken();

export default defineConfig({
  globalSetup: "../../e2eIsolation.ts",
  testDir: "../../e2e",
  testMatch: "**/*.audit.ts",
  outputDir: path.resolve(webRoot, ".out/entry-read-audit/playwright-test-results"),
  fullyParallel: false,
  retries: 0,
  workers: 1,
  globalTimeout: Number(process.env.RTW_E2E_PLAYWRIGHT_GLOBAL_MS || 840_000),
  reporter: [["line"]],
  use: {
    baseURL: DEV_URL,
    trace: "off",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command:
      "npm run dev:localhost -- --mode emulator --config scripts/entry-read-audit/vite.entry-read-audit.config.ts",
    url: DEV_URL,
    env: {
      ...isolatedEnv,
      RTW_DEV_PORT: String(DEV_PORT),
      ...(emulatorMapboxToken ? { VITE_MAPBOX_ACCESS_TOKEN: emulatorMapboxToken } : {}),
    },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});

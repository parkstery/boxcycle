/**
 * 접속 시 read 실측 — 07-entry-read-task A (before/after 동일 조건).
 *
 * 왜 (2026-11-30) —
 * Chief 관찰: Firebase 콘솔 60분 그래프의 봉우리 4개 = 라이더 4명이 각자 접속한 순간.
 * 봉우리의 경로별 기여를 **숫자**로 정하려면 접속 1회 동안의
 * 「경로별 서버 조회 횟수 · 반환 문서 수 · 캐시 여부」가 필요하다.
 *
 * 조건 4가지 (07 지시 A2):
 *   ① Guest 새 브라우저 첫 접속
 *   ② 같은 브라우저 새로고침 재접속
 *   ③ 기록 있는 로그인 사용자 · 새 브라우저 첫 접속
 *   ④ ③의 재접속
 *
 * 계측 방식: dev 서버가 `firebase/firestore` 를 계측 모듈로 갈아끼운 상태에서
 * read API 호출을 전부 기록한다(`scripts/entry-read-audit/firestore-meter.ts`).
 * 제품 소스는 건드리지 않는다. 운영 Firebase 는 건드리지 않는다(에뮬레이터 전용).
 *
 * 산출물: `.out/entry-read-audit/<label>.json` (조건별 이벤트 + 경로별 요약)
 */

import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createEmailUser, seedUserRecords } from "../scripts/entry-read-audit/seed-emulator";
import { guestStart } from "./rideEntryHelpers";
import { readGuestUid } from "./readGuestUid";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(HERE, "../.out/entry-read-audit");
/**
 * 결과 파일명 접미사 — `RTW_ENTRY_READ_AUDIT_SUFFIX=before|after` 로 before/after 를 나눠 저장한다.
 * (같은 조건·같은 파일명을 쓰면 나중 측정값이 앞 것을 덮어쓴다)
 */
const SUFFIX = process.env.RTW_ENTRY_READ_AUDIT_SUFFIX ?? "";

/** 접속 후 계측 창 — 「정착(인증 완료) 후 60초」 */
const WINDOW_AFTER_SETTLE_MS = 60_000;

type MeterEvent = {
  seq: number;
  atMs: number;
  kind: string;
  path: string;
  requests: number;
  docs: number;
  fromCache: boolean;
  ok: boolean;
  listenerId: number | null;
  initial: boolean;
};

type MeterSummaryRow = {
  path: string;
  calls: number;
  serverRequests: number;
  cacheRequests: number;
  docs: number;
  errors: number;
  listenerOpens: number;
  listenerPushes: number;
  kinds: Record<string, number>;
  firstAtMs: number;
  lastAtMs: number;
  duplicated: boolean;
};

type ConditionResult = {
  label: string;
  uid: string | null;
  settleElapsedMs: number;
  windowMs: number;
  events: MeterEvent[];
  summary: MeterSummaryRow[];
  net: NetCounts;
};

/**
 * 백엔드 RPC 횟수 — SDK API 호출 수와 **실제 서버 조회 수**를 가른다.
 * Firestore Web SDK 의 WebChannel 을 본다:
 *   - `Listen/channel?...RID=<숫자>` → 리스너 스트림 개설(= 문서 읽기 1회분)
 *   - `Listen/channel?...RID=rpc`    → 기존 스트림 위의 요청 프레임(= getDocs/getDoc 1회)
 *   - `Write/channel`                → 쓰기
 */
type NetCounts = {
  total: number;
  listenOpen: number;
  listenFrame: number;
  writeOpen: number;
  writeFrame: number;
  other: number;
  urls: string[];
};

function attachNetCounter(page: Page): NetCounts {
  const counts: NetCounts = {
    total: 0,
    listenOpen: 0,
    listenFrame: 0,
    writeOpen: 0,
    writeFrame: 0,
    other: 0,
    urls: [],
  };
  page.on("request", (req) => {
    const url = req.url();
    if (!url.includes(":8080/")) return;
    counts.total += 1;
    if (counts.urls.length < 80) counts.urls.push(url.replace(/^https?:\/\//, ""));
    const rid = (url.match(/[?&]RID=([^&]+)/) ?? [])[1] ?? "";
    const isFrame = rid === "rpc";
    if (url.includes("/Listen/channel")) {
      if (isFrame) counts.listenFrame += 1;
      else counts.listenOpen += 1;
    } else if (url.includes("/Write/channel")) {
      if (isFrame) counts.writeFrame += 1;
      else counts.writeOpen += 1;
    } else {
      counts.other += 1;
    }
  });
  return counts;
}

async function readMeter(page: Page): Promise<{ events: MeterEvent[]; summary: MeterSummaryRow[] }> {
  return await page.evaluate(() => {
    const w = window as unknown as {
      __entryReadMeter?: {
        snapshot: () => unknown[];
        summarize: () => unknown[];
      };
    };
    const meter = w.__entryReadMeter;
    if (!meter) throw new Error("__entryReadMeter 없음 — 계측 별칭이 적용되지 않았다");
    return {
      events: meter.snapshot() as MeterEvent[],
      summary: meter.summarize() as MeterSummaryRow[],
    };
  });
}

async function elapsedSinceNavigation(page: Page): Promise<number> {
  return await page.evaluate(() => performance.now());
}

/** 정착 후 60초까지 계측창을 유지한다. */
async function holdWindow(page: Page, settleElapsedMs: number): Promise<number> {
  const target = settleElapsedMs + WINDOW_AFTER_SETTLE_MS;
  const now = await elapsedSinceNavigation(page);
  const remaining = Math.max(0, target - now);
  if (remaining > 0) await page.waitForTimeout(remaining);
  return await elapsedSinceNavigation(page);
}

function writeResult(result: ConditionResult): void {
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(
    path.join(OUT_DIR, `${result.label}${SUFFIX}.json`),
    JSON.stringify(result, null, 2),
    "utf8",
  );
}

/** 조건 ⑤ 처럼 **증분 구간**만 볼 때 쓰는 요약기. */

function summarizeDelta(events: readonly MeterEvent[]): MeterSummaryRow[] {
  const byPath = new Map<string, MeterSummaryRow>();
  for (const ev of events) {
    let row = byPath.get(ev.path);
    if (!row) {
      row = {
        path: ev.path,
        calls: 0,
        serverRequests: 0,
        cacheRequests: 0,
        docs: 0,
        errors: 0,
        listenerOpens: 0,
        listenerPushes: 0,
        kinds: {},
        firstAtMs: ev.atMs,
        lastAtMs: ev.atMs,
        duplicated: false,
      };
      byPath.set(ev.path, row);
    }
    row.calls += 1;
    if (ev.requests > 0) {
      if (ev.fromCache) row.cacheRequests += ev.requests;
      else row.serverRequests += ev.requests;
    }
    row.docs += ev.docs;
    if (!ev.ok) row.errors += 1;
    if (ev.kind === "onSnapshot") {
      if (ev.initial) row.listenerOpens += 1;
      else row.listenerPushes += 1;
    }
    row.kinds[ev.kind] = (row.kinds[ev.kind] ?? 0) + 1;
    if (ev.atMs < row.firstAtMs) row.firstAtMs = ev.atMs;
    if (ev.atMs > row.lastAtMs) row.lastAtMs = ev.atMs;
  }
  const out = [...byPath.values()];
  for (const row of out) row.duplicated = row.serverRequests >= 2;
  out.sort((a, b) => b.serverRequests - a.serverRequests || b.docs - a.docs);
  return out;
}

/** 앱이 계측 모듈을 실제로 썼는지 확인한다 — 별칭 실패를 조용히 넘기지 않는다. */
async function assertMeterInstalled(page: Page): Promise<void> {
  const installed = await page.evaluate(
    () => typeof (window as unknown as { __entryReadMeter?: unknown }).__entryReadMeter === "object",
  );
  expect(installed, "계측 모듈(__entryReadMeter) 이 로드되지 않았다").toBe(true);
}

async function openApp(page: Page): Promise<void> {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await assertMeterInstalled(page);
}

test.describe("접속 시 read 실측", () => {
  test.setTimeout(420_000);

  test("조건 ①② — Guest 새 브라우저 첫 접속 / 같은 브라우저 재접속", async ({ browser }) => {
    const context: BrowserContext = await browser.newContext();
    const page = await context.newPage();
    const net = attachNetCounter(page);

    // ── ① Guest 새 브라우저 첫 접속 ─────────────────────────────
    await openApp(page);
    await guestStart(page);
    await expect
      .poll(async () => (await readMeter(page)).events.length, { timeout: 30_000 })
      .toBeGreaterThan(0);
    const settle1 = await elapsedSinceNavigation(page);
    const window1 = await holdWindow(page, settle1);
    const first = await readMeter(page);
    writeResult({
      label: "1-guest-fresh",
      uid: await readGuestUid(page),
      settleElapsedMs: Math.round(settle1),
      windowMs: Math.round(window1),
      events: first.events,
      summary: first.summary,
      net: { ...net },
    });

    // ── ② 같은 브라우저 새로고침 재접속 ─────────────────────────
    await page.reload({ waitUntil: "domcontentloaded" });
    await assertMeterInstalled(page);
    await guestStart(page);
    await expect
      .poll(async () => (await readMeter(page)).events.length, { timeout: 30_000 })
      .toBeGreaterThan(0);
    const settle2 = await elapsedSinceNavigation(page);
    const window2 = await holdWindow(page, settle2);
    const second = await readMeter(page);
    writeResult({
      label: "2-guest-reload",
      uid: null,
      settleElapsedMs: Math.round(settle2),
      windowMs: Math.round(window2),
      events: second.events,
      summary: second.summary,
      net: { ...net },
    });

    await context.close();
  });

  test("조건 ③④ — 기록 있는 로그인 사용자 첫 접속 / 재접속", async ({ browser }) => {
    const stamp = Date.now();
    const email = `entry-audit-${stamp}@example.com`;
    const password = "entry-audit-pass-1234";
    const { uid } = await createEmailUser(email, password);
    const seeded = await seedUserRecords(uid);

    const context: BrowserContext = await browser.newContext();
    const page = await context.newPage();
    const net = attachNetCounter(page);

    // ── ③ 기록 있는 로그인 사용자 · 새 브라우저 첫 접속 ─────────
    await openApp(page);
    const signedInUid = await page.evaluate(
      async ({ mail, pass }) => {
        const mod = await import("/scripts/entry-read-audit/page-signin.ts");
        return await mod.signInWithEmail(mail, pass);
      },
      { mail: email, pass: password },
    );
    expect(signedInUid).toBe(uid);
    await expect
      .poll(async () => (await readMeter(page)).events.length, { timeout: 30_000 })
      .toBeGreaterThan(0);
    const settle3 = await elapsedSinceNavigation(page);
    const window3 = await holdWindow(page, settle3);
    const third = await readMeter(page);
    writeResult({
      label: "3-user-fresh",
      uid,
      settleElapsedMs: Math.round(settle3),
      windowMs: Math.round(window3),
      events: third.events,
      summary: third.summary,
      net: { ...net },
    });

    // ── ④ ③의 재접속 ───────────────────────────────────────────
    await page.reload({ waitUntil: "domcontentloaded" });
    await assertMeterInstalled(page);
    await expect
      .poll(async () => (await readMeter(page)).events.length, { timeout: 30_000 })
      .toBeGreaterThan(0);
    const settle4 = await elapsedSinceNavigation(page);
    const window4 = await holdWindow(page, settle4);
    const fourth = await readMeter(page);
    writeResult({
      label: "4-user-reload",
      uid,
      settleElapsedMs: Math.round(settle4),
      windowMs: Math.round(window4),
      events: fourth.events,
      summary: fourth.summary,
      net: { ...net },
    });

    console.log(
      `[entry-read-audit] seed uid=${uid} rides=${seeded.rides} savedRoutes=${seeded.savedRoutes}`,
    );
    await context.close();
  });

  /**
   * 조건 ⑤ — 접속 후 **Trail 전환** → 최근 주행(`rides`)이 다시 조회되는가.
   *
   * 왜 (2026-11-30 · 07-entry-read-task B) —
   * `useRecentRideSessions` 의 effect deps 옛엔 `trailId`·`profile` 이었다. 둘은
   * **백필(쓰기) 전용 값**이라 Trail 전환·경로 로드마다 같은 계정·같은 조건의
   * `rides` 조회가 다시 서버를 친다. 접속 직후만 재면 이 중복이 **안 보인다**
   * (접속 시엔 한 번만 도는 게 정상이라 애매하다) — 전환을 한 번 더 재서 확인한다.
   */
  test("조건 ⑤ — 접속 후 Trail 전환 시 최근 주행 재조회 여부", async ({ browser }) => {
    const stamp = Date.now();
    const email = `entry-audit-trail-${stamp}@example.com`;
    const password = "entry-audit-pass-1234";
    const { uid } = await createEmailUser(email, password);
    await seedUserRecords(uid);

    const context: BrowserContext = await browser.newContext();
    const page = await context.newPage();
    await openApp(page);
    await page.evaluate(
      async ({ mail, pass }) => {
        const mod = await import("/scripts/entry-read-audit/page-signin.ts");
        await mod.signInWithEmail(mail, pass);
      },
      { mail: email, pass: password },
    );
    await expect
      .poll(async () => (await readMeter(page)).events.length, { timeout: 30_000 })
      .toBeGreaterThan(0);
    await page.waitForTimeout(6_000);

    const before = await readMeter(page);
    const beforeEvents = before.events.length;

    // Trail 전환 — 앱 안의 정상 동작(URL 의 `?trail=` 변경 + popstate).
    await page.evaluate(() => {
      const url = new URL(window.location.href);
      url.searchParams.set("trail", "entry-audit-trail");
      window.history.pushState({}, "", url.toString());
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await page.waitForTimeout(8_000);

    const after = await readMeter(page);
    const delta = after.events.slice(beforeEvents);
    writeResult({
      label: "5-user-trail-switch",
      uid,
      settleElapsedMs: 0,
      windowMs: 8_000,
      events: delta,
      summary: summarizeDelta(delta),
      net: { total: 0, listenOpen: 0, listenFrame: 0, writeOpen: 0, writeFrame: 0, other: 0, urls: [] },
    });

    console.log(
      `[entry-read-audit] trail-switch delta: ${delta.length} events, rides 재조회=${delta.filter((e) => e.path.startsWith("rides")).length}`,
    );
    await context.close();
  });
});

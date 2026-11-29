import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const here = path.dirname(fileURLToPath(import.meta.url));
const base = process.env.RTW_DISPLAY_CHECK_BASE || "http://127.0.0.1:5000";
const out = process.env.RTW_DISPLAY_CHECK_OUT || path.join(here, ".out", "display-check");
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const context = await browser.newContext({ viewport: { width: 800, height: 600 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.stack));
const state = () => page.evaluate(() => window.__rideDisplayCheck.state());
const sample = async (ms = 2000) => {
  const before = await state();
  const start = Date.now();
  await page.waitForTimeout(ms);
  const after = await state();
  const seconds = (Date.now() - start) / 1000;
  return { ticks: after.ticks - before.ticks, renders: after.renders - before.renders,
    tickFps: (after.ticks - before.ticks) / seconds, mapFps: (after.renders - before.renders) / seconds };
};
const result = {};
try {
  await page.goto(`${base}/scripts/rider-preserve/ride-display-check.html`);
  await page.waitForFunction(() => window.__rideDisplayCheck?.state().lod2State === "ready", undefined, { timeout: 45000 });
  await page.waitForFunction(() => window.__rideDisplayCheck.state().renderStats.detailed === 1);
  assert.equal((await state()).fps, 30, "실제 touch context 기본은30fps");
  result.moving30 = await sample();
  assert.ok(result.moving30.tickFps >= 24 && result.moving30.tickFps <= 32, JSON.stringify(result.moving30));
  // 움직이는 위상을 그대로 둔 상태에서 일시정지. FPS 숫자 대신 실제 예약/렌더 중단 확인.
  await page.evaluate(() => window.__rideDisplayCheck.pause(true));
  await page.waitForTimeout(200);
  result.paused = await sample(1200);
  assert.equal(result.paused.ticks, 0);
  assert.equal(result.paused.renders, 0);
  await page.evaluate(() => { document.querySelector("#map").style.display = "none"; });
  await page.waitForTimeout(100);
  await page.evaluate(() => { document.querySelector("#map").style.display = "block"; });
  await page.waitForTimeout(100);
  result.pausedAfterViewportReturn = await sample(500);
  assert.equal(result.pausedAfterViewportReturn.ticks, 0);
  assert.equal(result.pausedAfterViewportReturn.renders, 0);
  const pausedTicks = (await state()).ticks;
  await page.evaluate(() => window.__rideDisplayCheck.pause(false));
  await page.waitForFunction((n) => window.__rideDisplayCheck.state().ticks > n, pausedTicks);
  result.resumed = await sample(1000);
  assert.ok(result.resumed.tickFps >= 24 && result.resumed.tickFps <= 32);
  assert.ok(result.resumed.renders > 0);
  await page.evaluate(() => window.__rideDisplayCheck.moving(false));
  await page.waitForTimeout(3200);
  result.stopped = await sample(1000);
  assert.equal(result.stopped.renders, 0, "정지 수렴 후 지도 재그리기0");
  await page.evaluate(() => { document.querySelector("#map").style.display = "none"; });
  await page.waitForTimeout(200);
  result.hiddenViewport = await sample(500);
  assert.equal(result.hiddenViewport.ticks, 0);
  await page.evaluate(() => { document.querySelector("#map").style.display = "block"; });
  const previous = (await state()).ticks;
  await page.waitForFunction((n) => window.__rideDisplayCheck.state().ticks > n, previous);
  for (const [mode, expected] of [["near", "detailed"], ["far", "static"], ["outside", "culled"]]) {
    await page.evaluate((mode) => window.__rideDisplayCheck.scene(mode), mode);
    await page.waitForFunction((key) => window.__rideDisplayCheck.state().renderStats[key] === 1, expected);
    result[mode] = await state();
    await page.screenshot({ path: path.join(out, `${mode}.png`) });
  }
  await page.evaluate(() => window.__rideDisplayCheck.scene("mixed"));
  await page.waitForTimeout(300);
  result.mixed = await state();
  assert.equal(result.mixed.renderStats.detailed, 1, "같은 줌 가까운 동행 상세");
  assert.equal(result.mixed.renderStats.static, 1, "같은 줌 먼 동행 정적");
  await page.screenshot({ path: path.join(out, "mixed.png") });
  await page.goto(`${base}/scripts/rider-preserve/ride-display-check.html?ridefps=60`);
  await page.waitForFunction(() => window.__rideDisplayCheck?.state().lod2State === "ready");
  result.moving60 = await sample();
  assert.ok(result.moving60.tickFps > result.moving30.tickFps * 1.5, "60fps 비교 경로 실제 실행");
  assert.deepEqual(errors, []);
  result.errors = errors;
  fs.writeFileSync(path.join(out, "result.json"), JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify(result, null, 2));
} finally {
  if (errors.length) console.error(errors);
  await browser.close();
}

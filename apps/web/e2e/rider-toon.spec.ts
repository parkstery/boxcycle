import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "./open-meteo-stub";
import { ensureRideInputReady, guestStart, loadIntroCourse, setSpeedKmh } from "./rideEntryHelpers";

/**
 * 라이더 만화 음영·윤곽선 개발 스위치(`?ridertoon=1`) — 12-10 작업지시서 Step 4.
 * 스위치 ON·OFF 모두 시작 3·2·1 → running → 카메라 선택 → 일시정지(FPS 정지) → 재개 → 종료 결과를 확인한다.
 * 동작 캡처는 파일로만 남긴다(document/ops/20261210-rider-toon-outline/shots).
 */
const SHOTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../document/ops/20261210-rider-toon-outline/shots");

type DebugState = {
  loadState: string;
  hasRig: boolean;
  toon: boolean;
  lod2State: string;
  renderStats: { detailed: number; static: number; culled: number; outlined: number };
} | null;

// 라이더 확인용 2배 해상도. 판정은 DOM·상태 값으로 한다.
test.use({ deviceScaleFactor: 2 });
const RIDER_CLIP = { x: 300, y: 110, width: 200, height: 170 };

for (const toon of [true, false]) {
  test(`라이더 만화 스위치 ${toon ? "ON" : "OFF"} — 주행 전체 흐름`, async ({ page }) => {
    test.setTimeout(240_000);
    mkdirSync(SHOTS, { recursive: true });
    const shaderErrors: string[] = [];
    page.on("console", (message) => {
      const text = message.text();
      if (/shader|THREE\.WebGLProgram|riderPreserved/i.test(text) && message.type() !== "debug") shaderErrors.push(text);
    });
    await page.setViewportSize({ width: 800, height: 360 });
    await page.goto(`/?fps=1${toon ? "" : "&ridertoon=0"}`); // 12-11 기본 켜짐
    await page.addStyleTag({ content: "[data-fps-panel], [data-fps-panel] *, .fps-panel { pointer-events: none !important; }" });
    await guestStart(page);
    await loadIntroCourse(page);
    await ensureRideInputReady(page);
    await page.evaluate(() => {
      const values: string[] = [];
      const observer = new MutationObserver(() => {
        const value = document.querySelector('[aria-label="출발 카운트다운"]')?.textContent?.match(/[321]/)?.[0];
        if (value && value !== values.at(-1)) values.push(value);
        if (values.length === 3) observer.disconnect();
      });
      observer.observe(document.body, { subtree: true, childList: true, characterData: true });
      Object.assign(window, { toonCountdown: values });
    });
    await page.getByRole("button", { name: "주행 시작", exact: true }).click();
    await expect.poll(() => page.evaluate(() => Reflect.get(window, "toonCountdown") as string[]), { timeout: 30_000 })
      .toEqual(["3", "2", "1"]);
    await expect(page.getByRole("button", { name: "일시정지", exact: true })).toBeVisible({ timeout: 25_000 });

    const debug = () => page.evaluate(async () => {
      const modulePath = "/src/lib/map/riderPreservedLayer.ts";
      const { getRiderPreservedDebugState } = await import(modulePath);
      const map = Reflect.get(window, "__RTW_MAP__");
      return map ? getRiderPreservedDebugState(map) as DebugState : null;
    });
    await expect.poll(async () => (await debug())?.loadState, { timeout: 30_000 }).toBe("ready");
    await expect.poll(async () => (await debug())?.toon).toBe(toon);
    await setSpeedKmh(page, 25);
    if (toon) {
      await expect.poll(async () => (await debug())?.renderStats.outlined ?? 0, { timeout: 15_000 }).toBeGreaterThan(0);
    } else {
      await expect.poll(async () => (await debug())?.renderStats.detailed ?? 0, { timeout: 15_000 }).toBeGreaterThan(0);
      expect((await debug())?.renderStats.outlined).toBe(0);
      // 12-11 비교 스위치: 주행 중 FPS 패널 버튼으로 켜고 끈다(모델을 다시 열어 반영).
      const switchButton = page.locator(".fps-panel__switches").getByRole("button", { name: /^라이더 만화/ });
      await expect(switchButton).toHaveText("라이더 만화 끔");
      await switchButton.evaluate((node: HTMLButtonElement) => node.click());
      await expect(switchButton).toHaveAttribute("aria-pressed", "true");
      await expect.poll(async () => (await debug())?.toon).toBe(true);
      await expect.poll(async () => (await debug())?.renderStats.outlined ?? 0, { timeout: 20_000 }).toBeGreaterThan(0);
      expect(await page.evaluate(() => localStorage.getItem("rtw.riderToon.v2"))).toBe("1");
      await switchButton.evaluate((node: HTMLButtonElement) => node.click());
      await expect(switchButton).toHaveText("라이더 만화 끔");
      await expect.poll(async () => (await debug())?.toon).toBe(false);
      await expect.poll(async () => (await debug())?.renderStats.outlined ?? -1, { timeout: 20_000 }).toBe(0);
      // 조작 버튼은 자동으로 숨는다 — 띄워서 주행이 이어지는지 본다.
      await page.keyboard.press("Shift");
      await expect(page.getByRole("button", { name: "일시정지", exact: true })).toBeVisible();
    }

    const camera = page.getByRole("group", { name: "Quick Camera" }).locator(".camera-view-menu__trigger");
    await camera.click();
    await page.getByRole("menu", { name: "카메라 선택" }).locator('[data-camera-slot="3"]').click();
    await expect(camera.locator(".camera-view-menu__item-num")).toHaveText("3");
    await page.keyboard.press("Shift");
    await page.waitForTimeout(2_500);
    const tag = toon ? "on" : "off";
    // 캡처 동안만 FPS 표시판을 숨긴다(라이더를 가린다). 일시정지 판정 전에 되돌린다.
    const hidePanel = await page.addStyleTag({ content: ".fps-panel { visibility: hidden !important; }" });
    await page.screenshot({ path: path.join(SHOTS, `ride-cam3-${tag}.png`) });
    await page.screenshot({ path: path.join(SHOTS, `rider-cam3-${tag}.png`), clip: RIDER_CLIP });

    // 동작 캡처: 동작 1초 지점(절정)에 한 장씩. ON·OFF 같은 시점·같은 카메라.
    const gestures: [string, string][] = [
      ["thumb-left", "thumb:left"], ["thumb-right", "thumb:right"],
      ["hi-left", "hi:left"], ["hi-right", "hi:right"],
      ["look-left", "look:left"], ["look-right", "look:right"],
    ];
    for (const [name, spec] of gestures) {
      await page.evaluate(async (value) => {
        const modulePath = "/src/lib/riderPrototype/overtakeThumbsRuntime.ts";
        const runtime = await import(modulePath);
        const [kind, side] = value.split(":") as ["thumb" | "hi" | "look", "left" | "right"];
        const now = performance.now();
        if (kind === "look") runtime.playOvertakeLook(side, now);
        else runtime.playThumbGesture("live-self", { id: `toon-${value}-${now}`, side, kind, startedAtMs: now });
      }, spec);
      await page.waitForTimeout(1_000);
      await page.screenshot({ path: path.join(SHOTS, `gesture-${name}-${tag}.png`), clip: RIDER_CLIP });
      await page.waitForTimeout(2_600);
    }

    await hidePanel.evaluate((node) => node.remove());
    await page.keyboard.press("Shift");
    await page.getByRole("button", { name: "일시정지", exact: true }).click();
    await expect(page.locator(".fps-panel__value")).toHaveText("정지", { timeout: 10_000 });
    await page.getByRole("button", { name: "재개", exact: true }).click();
    await expect(page.getByRole("button", { name: "일시정지", exact: true })).toBeVisible();
    await expect(camera.locator(".camera-view-menu__item-num")).toHaveText("3");
    await expect.poll(async () => Number.parseFloat(await page.locator(".fps-panel__value").innerText()) || 0,
      { timeout: 10_000 }).toBeGreaterThan(0);
    await page.keyboard.press("Shift");
    await page.getByRole("button", { name: "주행 종료", exact: true }).click();
    await expect(page.getByRole("region", { name: "주행 결과", exact: true })).toBeVisible({ timeout: 15_000 });
    expect(shaderErrors).toEqual([]);
  });
}

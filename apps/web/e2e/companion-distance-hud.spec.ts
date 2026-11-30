import { test, expect } from "./open-meteo-stub";
import { guestStart, loadIntroCourse, prepareManualRideInput, setSpeedKmh } from "./rideEntryHelpers";
import { stubMapboxStyle } from "./mapbox-stub";

type MotionRow = { p: string; d: number; v: number; ph: "live"; t: number };
const ownerHeaders = { Authorization: "Bearer owner" };

test("가로 주행에서 앞뒤 동행 거리와 추월 전 고개 돌리기를 적용한다", async ({ page, request }, testInfo) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 800, height: 360 });
  await stubMapboxStyle(page);
  await page.goto("/?fps=1");
  await page.addStyleTag({ content: "[data-fps-panel], [data-fps-panel] * { pointer-events: none !important; }" });
  await guestStart(page);
  await loadIntroCourse(page, { pick: "longest" });
  await prepareManualRideInput(page);

  const distances = page.getByRole("group", { name: "가장 가까운 동행 거리" });
  await expect(distances).toBeHidden();
  await page.evaluate(() => {
    const values: string[] = [];
    const observer = new MutationObserver(() => {
      const value = document.querySelector('[aria-label="출발 카운트다운"]')?.textContent?.match(/[321]/)?.[0];
      if (value && value !== values.at(-1)) values.push(value);
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    Object.assign(window, { readRideCountdown: () => values, stopRideCountdownObserver: () => observer.disconnect() });
  });
  await page.getByRole("button", { name: "주행 시작", exact: true }).click();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "readRideCountdown")()), { timeout: 25_000 }).toEqual(["3", "2", "1"]);
  await page.evaluate(() => Reflect.get(window, "stopRideCountdownObserver")());
  await expect(page.getByRole("button", { name: "일시정지", exact: true })).toBeVisible();
  await expect(distances).toBeHidden();
  await setSpeedKmh(page, 30);

  const host = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
  if (host !== "127.0.0.1:9000" && host !== "localhost:9000") throw new Error("RTDB 에뮬레이터 필요");
  const ns = `${process.env.GCLOUD_PROJECT || "boxcycle-dc2df"}-default-rtdb`;
  const routeMotionUrl = () => {
    const trailId = new URL(page.url()).searchParams.get("trail");
    return trailId ? `http://${host}/trails/${encodeURIComponent(trailId)}/motion` : null;
  };
  const readSelfMotion = async (): Promise<MotionRow | undefined> => {
    const url = routeMotionUrl();
    if (!url) return;
    const response = await request.get(`${url}.json?ns=${ns}`, { headers: ownerHeaders });
    expect(response.ok()).toBe(true);
    return Object.values<MotionRow>((await response.json()) ?? {})[0];
  };
  await expect.poll(async () => (await readSelfMotion())?.d ?? 0, { timeout: 30_000 }).toBeGreaterThan(20);
  await setSpeedKmh(page, 5);
  const selfMotion = (await readSelfMotion())!;
  const motionUrl = routeMotionUrl()!;
  const seed = async (rows: Record<string, MotionRow | null>) => {
    const response = await request.patch(`${motionUrl}.json?ns=${ns}`, { headers: ownerHeaders, data: rows });
    expect(response.ok()).toBe(true);
  };
  const fixture = (distanceM: number, publicationId = selfMotion.p): MotionRow => (
    { p: publicationId, d: distanceM, v: 0, ph: "live", t: Date.now() }
  );
  await seed({
    "fixture-ahead-near": fixture(selfMotion.d + 50),
    "fixture-ahead-far": fixture(selfMotion.d + 300),
    "fixture-behind": fixture(1),
    "fixture-other-course": fixture(selfMotion.d + 120, "other-publication"),
  });
  await expect(distances).toContainText(/앞\s+\d+m.*뒤\s+\d+m/, { timeout: 15_000 });
  const aheadM = Number((await distances.innerText()).match(/앞\s+(\d+)m/)?.[1]);
  expect(aheadM).toBeLessThan(100);
  const controlsHint = page.locator(".ride-controls-hint");
  const hintBox = await controlsHint.boundingBox();
  if (hintBox) {
    const hintDistanceBox = await distances.boundingBox();
    if (hintDistanceBox && await controlsHint.isVisible()) expect(hintDistanceBox.y).toBeGreaterThan(hintBox.y + hintBox.height);
  }
  await expect(controlsHint).toBeHidden();
  const metricBox = (await page.getByRole("group", { name: "주행 지표", exact: true }).boundingBox())!;
  const distanceBox = (await distances.boundingBox())!;
  expect(distanceBox.x).toBeCloseTo(metricBox.x, 0);
  expect(distanceBox.y).toBeGreaterThan(metricBox.y + metricBox.height);
  await page.screenshot({
    path: testInfo.outputPath("companion-distances-800x360.png"),
    style: "[data-fps-panel] { visibility: hidden !important; }",
  });

  await seed({ "fixture-ahead-near": null, "fixture-ahead-far": null });
  await expect(distances).toHaveText(/동행뒤\s+\d+m/);
  await seed({ "fixture-behind": null });
  await expect(distances).toBeHidden();

  await page.evaluate(async () => {
    const motionModule = "/src/lib/riderPrototype/overtakeThumbsRuntime.ts";
    const rigModule = "/src/lib/riderPrototype/rider15Rig.ts";
    const { subscribeOvertakeFrames, lateralSideOfPeer } = await import(motionModule) as typeof import("../src/lib/riderPrototype/overtakeThumbsRuntime");
    const { Rider15Rig } = await import(rigModule) as typeof import("../src/lib/riderPrototype/rider15Rig");
    let frame: import("../src/lib/riderPrototype/overtakeThumbsRuntime").OvertakeFrame | undefined;
    subscribeOvertakeFrames((next) => { frame = next; });
    const plays = new Map<string, { key: string; side: string | null }>();
    const setGesture = Rider15Rig.prototype.setThumbGesture;
    Rider15Rig.prototype.setThumbGesture = function (key, elapsed, id) {
      if ((key === "look-left" || key === "look-right") && id && !plays.has(id)) {
        plays.set(id, { key, side: lateralSideOfPeer("fixture-overtake") });
      }
      setGesture.call(this, key, elapsed, id);
    };
    Object.assign(window, { readOvertakeTest: () => ({ frame, plays: [...plays.values()] }) });
  });
  const readOvertake = () => page.evaluate(() => Reflect.get(window, "readOvertakeTest")());
  await page.keyboard.press("Shift");
  await setSpeedKmh(page, 20);
  await expect.poll(async () => (await readOvertake()).frame?.selfSpeedMps * 3.6, { timeout: 15_000 }).toBeCloseTo(20, 0);
  const { frame } = await readOvertake();
  const peerSpeedMps = 26 / 3.6;
  const peerStartM = frame.selfDistanceM + 0.6 * frame.selfSpeedMps - 12;
  while (Date.now() - frame.nowMs < 7_500) {
    const now = Date.now();
    await seed({ "fixture-overtake": { ...fixture(peerStartM + peerSpeedMps * (now - frame.nowMs) / 1000), v: peerSpeedMps, t: now } });
    await page.waitForTimeout(150);
  }
  await testInfo.attach("추월 판정 표본", {
    body: JSON.stringify(await readOvertake()),
    contentType: "application/json",
  });
  await expect.poll(async () => (await readOvertake()).plays, { timeout: 5_000 }).toHaveLength(1);
  const [look] = (await readOvertake()).plays;
  expect(["left", "right"]).toContain(look.side);
  expect(look.key).toBe(`look-${look.side}`);
  await seed({ "fixture-overtake": null });

  await page.keyboard.press("Shift");
  const camera = page.getByRole("group", { name: "Quick Camera" }).locator(".camera-view-menu__trigger");
  await camera.click();
  await page.getByRole("menu", { name: "카메라 선택" }).locator('[data-camera-slot="3"]').click();
  await expect(camera.locator(".camera-view-menu__item-num")).toHaveText("3");
  const aheadAfterLookM = (await readOvertake()).frame.selfDistanceM + 90;
  await seed({ "fixture-ahead-near": fixture(aheadAfterLookM) });
  await expect(distances).toContainText(/앞\s+\d+m/);

  await page.getByRole("button", { name: "일시정지", exact: true }).click();
  await expect(distances).toBeHidden();
  await expect(page.locator(".fps-panel__value")).toHaveText("정지", { timeout: 15_000 });
  await seed({ "fixture-ahead-near": fixture(aheadAfterLookM) });
  await page.getByRole("button", { name: "재개", exact: true }).click();
  await expect(camera.locator(".camera-view-menu__item-num")).toHaveText("3");
  await expect(distances).toContainText(/앞\s+\d+m/);
  await expect.poll(async () => Number.parseFloat(await page.locator(".fps-panel__value").innerText()) || 0).toBeGreaterThan(0);

  await page.keyboard.press("Shift");
  await setSpeedKmh(page, 45);
  await expect.poll(async () => Number.parseFloat(await page.getByLabel("주행 누적 거리", { exact: true }).innerText()),
    { timeout: 25_000 }).toBeGreaterThan(0.11);
  await seed({ "fixture-ahead-far": fixture((await readOvertake()).frame.selfDistanceM + 300) });
  await expect(distances).toBeVisible();
  await page.keyboard.press("Shift");
  await page.getByRole("button", { name: "주행 종료", exact: true }).click();
  await expect(page.getByRole("region", { name: "주행 결과", exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(distances).toBeHidden();
});

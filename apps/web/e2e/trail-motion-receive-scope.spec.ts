import { test, expect } from "./open-meteo-stub";
import { guestStart, loadIntroCourse, prepareManualRideInput } from "./rideEntryHelpers";
import { stubMapboxStyle } from "./mapbox-stub";

test("a crowded Trail closes the whole-motion listener and subscribes to at most 16 riders", async ({ page, request }) => {
  test.setTimeout(110_000);
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  if (!host || !/^(?:127\.0\.0\.1|localhost):\d+$/.test(host)) throw new Error("Firestore emulator required");
  const project = process.env.GCLOUD_PROJECT || "boxcycle-dc2df";
  const documents = `projects/${project}/databases/(default)/documents`;
  const commit = `http://${host}/v1/${documents}:commit`;
  const headers = { Authorization: "Bearer owner" };

  await page.setViewportSize({ width: 800, height: 360 });
  await stubMapboxStyle(page);
  await page.goto("/?fps=1");
  await page.addStyleTag({ content: ".fps-panel { pointer-events: none !important; }" });
  await guestStart(page);
  await loadIntroCourse(page, { pick: "longest" });
  await prepareManualRideInput(page);
  const countdown = await page.evaluateHandle(() => {
    const values: string[] = [];
    const observer = new MutationObserver(() => {
      const value = document.querySelector('[aria-label="출발 카운트다운"]')?.textContent?.match(/[321]/)?.[0];
      if (value && values.at(-1) !== value) values.push(value);
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    return { values, observer };
  });
  await page.getByRole("button", { name: "주행 시작", exact: true }).click();
  await expect.poll(() => countdown.evaluate(({ values }) => values), { timeout: 20_000 }).toEqual(["3", "2", "1"]);
  await countdown.evaluate(({ observer }) => observer.disconnect());
  await countdown.dispose();
  await expect(page.getByRole("button", { name: "일시정지", exact: true })).toBeVisible({ timeout: 20_000 });

  const trailId = new URL(page.url()).searchParams.get("trail");
  expect(trailId).toBeTruthy();
  const trailDoc = await request.get(`http://${host}/v1/${documents}/trails/${trailId}`, { headers });
  expect(trailDoc.ok()).toBe(true);
  const publicationId = (await trailDoc.json()).fields.publicationId.stringValue as string;
  expect(publicationId).toBeTruthy();
  const counts = () => page.evaluate(async () => {
    const debugModule = "/src/lib/debug/readSubscriptionMeters.ts";
    const { snapshotUnderlyingReadSubscriptions } = await import(debugModule) as typeof import("../src/lib/debug/readSubscriptionMeters");
    const data = snapshotUnderlyingReadSubscriptions();
    return [data.rtdbOnValue.open, data.rtdbRiderOnValue.open];
  });
  await expect.poll(counts).toEqual([1, 0]);

  const names = Array.from({ length: 20 }, (_, i) => `${documents}/trails/${trailId}/livePublicationRides/crowd-rider-${i}`);
  const stamp = new Date().toISOString();
  const response = await request.post(commit, {
    headers,
    data: { writes: names.map((name, i) => ({ update: { name, fields: {
      publicationId: { stringValue: publicationId },
      progressRatio: { doubleValue: (i + 1) / 100 },
      distMeters: { doubleValue: i * 10 + 10 },
      speedMps: { doubleValue: 0 },
      ridePhase: { stringValue: "live" },
      lastSeenAt: { timestampValue: stamp },
    } } })) },
  });
  expect(response.ok()).toBe(true);
  await expect.poll(counts, { timeout: 15_000 }).toEqual([0, 16]);
  await page.keyboard.press("Shift");
  const camera = page.getByRole("group", { name: "Quick Camera" }).locator(".camera-view-menu__trigger");
  await camera.click();
  await page.getByRole("menu", { name: "카메라 선택" }).locator('[data-camera-slot="3"]').click();
  await expect(camera.locator(".camera-view-menu__item-num")).toHaveText("3");
  await page.getByRole("button", { name: "일시정지", exact: true }).click();
  await expect(page.locator(".fps-panel__value")).toHaveText("정지", { timeout: 15_000 });
  await page.getByRole("button", { name: "재개", exact: true }).click();
  await expect.poll(async () => Number.parseFloat(await page.locator(".fps-panel__value").innerText()) || 0).toBeGreaterThan(0);

  const removal = await request.post(commit, { headers, data: { writes: names.map((name) => ({ delete: name })) } });
  expect(removal.ok()).toBe(true);
  await expect.poll(counts, { timeout: 15_000 }).toEqual([1, 0]);
  await page.keyboard.press("Shift");
  await page.getByRole("button", { name: "주행 종료", exact: true }).click();
  await expect(page.getByRole("button", { name: "일시정지", exact: true })).toBeHidden();
  await expect.poll(counts, { timeout: 15_000 }).toEqual([0, 0]);
});

import { test, expect } from "./open-meteo-stub";
import { guestStart, loadIntroCourse, prepareManualRideInput } from "./rideEntryHelpers";
import { stubMapboxStyle } from "./mapbox-stub";

test("a crowded Trail caps motion and keeps a warm Firestore backup for nearby riders", async ({ page, request }) => {
  test.setTimeout(140_000);
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  const motionHost = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
  if (!host || !/^(?:127\.0\.0\.1|localhost):\d+$/.test(host)) throw new Error("Firestore emulator required");
  if (!motionHost || !/^(?:127\.0\.0\.1|localhost):\d+$/.test(motionHost)) throw new Error("RTDB emulator required");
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

  const names = Array.from({ length: 30 }, (_, i) => `${documents}/trails/${trailId}/livePublicationRides/crowd-rider-${i}`);
  const seededDistance = (i: number) => i === 0 ? 10 : 500 + i * 10;
  const stamp = new Date().toISOString();
  const response = await request.post(commit, {
    headers,
    data: { writes: names.map((name, i) => ({ update: { name, fields: {
      publicationId: { stringValue: publicationId },
      progressRatio: { doubleValue: (i + 1) / 100 },
      distMeters: { doubleValue: seededDistance(i) },
      speedMps: { doubleValue: 0 },
      ridePhase: { stringValue: "live" },
      lastSeenAt: { timestampValue: stamp },
    } } })) },
  });
  expect(response.ok()).toBe(true);
  await expect.poll(counts, { timeout: 15_000 }).toEqual([0, 16]);
  const firestoreCounts = () => page.evaluate(async () => {
    const meters = "/src/lib/debug/readSubscriptionMeters.ts";
    const { snapshotUnderlyingReadSubscriptions } = await import(meters) as typeof import("../src/lib/debug/readSubscriptionMeters");
    const { trailOnSnapshot, trailRiderOnSnapshot, trailSpectatorSnapshot } = snapshotUnderlyingReadSubscriptions();
    return [trailOnSnapshot.open, trailRiderOnSnapshot.open, trailSpectatorSnapshot.open];
  });
  await expect.poll(firestoreCounts).toEqual([1, 0, 1]);
  const boardName = `${documents}/trails/${trailId}/trailSpectatorSnapshots/current`;
  const board = await request.post(commit, { headers, data: { writes: [{ update: { name: boardName, fields: {
    version: { integerValue: "1" },
    generatedAtMs: { doubleValue: Date.now() },
    rows: { arrayValue: { values: names.map((_, i) => ({ mapValue: { fields: {
      uid: { stringValue: `crowd-rider-${i}` },
      publicationId: { stringValue: publicationId },
      progressRatio: { doubleValue: (i + 1) / 100 },
      distMeters: { doubleValue: seededDistance(i) },
      speedMps: { doubleValue: 0 },
      ridePhase: { stringValue: "live" },
      lastSeenAtMs: { doubleValue: Date.parse(stamp) },
    } } })) } },
  } } }] } });
  expect(board.ok()).toBe(true);
  await expect.poll(firestoreCounts, { timeout: 15_000 }).toEqual([0, 16, 1]);

  const motionUrl = `http://${motionHost}/trails/${trailId}/motion/crowd-rider-0/test-ride.json?ns=${project}-default-rtdb`;
  const motionAt = Date.now();
  const motion = await request.put(motionUrl, {
    headers, data: { p: publicationId, d: 20, v: 0, ph: "live", t: motionAt, tSrv: motionAt },
  });
  expect(motion.ok()).toBe(true);
  const hasIngest = (source: "rtdb" | "fs", dist: number) => page.evaluate(({ source, dist }) => {
    const diag = Reflect.get(window, "__rtwPeerIngestDiag");
    const ingests = diag?.export({ liveRingOnly: true }).ingest as Array<{ uid: string; source: string; distM: number }> | undefined;
    return ingests?.some((row) => row.uid === "crowd-rider-0" && row.source === source && row.distM === dist) ?? false;
  }, { source, dist });
  await expect.poll(() => hasIngest("rtdb", 20), { timeout: 8_000 }).toBe(true);
  const setReceiverOnline = (online: boolean) => page.evaluate(async (online) => {
    const appModule = "/src/lib/firebase/app.ts";
    const rtdbModule = "/@id/firebase/database";
    const { getFirebaseDatabase } = await import(appModule) as typeof import("../src/lib/firebase/app");
    const { goOnline, goOffline } = await import(rtdbModule) as typeof import("firebase/database");
    (online ? goOnline : goOffline)(getFirebaseDatabase());
  }, online);
  await setReceiverOnline(false);
  try {
    await expect.poll(async () => (await request.get(motionUrl, { headers })).json()).toMatchObject({ d: 20 });
    // Wait past the RTDB freshness window, then update only the standalone Firestore document.
    await page.waitForTimeout(2_600);
    const changed = await request.post(commit, { headers, data: { writes: [{ update: {
      name: names[0],
      fields: { distMeters: { doubleValue: 42.25 }, lastSeenAt: { timestampValue: new Date().toISOString() } },
    }, updateMask: { fieldPaths: ["distMeters", "lastSeenAt"] } }] } });
    expect(changed.ok()).toBe(true);
    await expect.poll(() => hasIngest("fs", 42.25), { timeout: 8_000 }).toBe(true);
    await expect.poll(firestoreCounts).toEqual([0, 16, 1]);
  } finally {
    await setReceiverOnline(true);
  }
  await page.keyboard.press("Shift");
  const camera = page.getByRole("group", { name: "Quick Camera" }).locator(".camera-view-menu__trigger");
  await camera.click();
  await page.getByRole("menu", { name: "카메라 선택" }).locator('[data-camera-slot="3"]').click();
  await expect(camera.locator(".camera-view-menu__item-num")).toHaveText("3");
  await page.getByRole("button", { name: "일시정지", exact: true }).click();
  await expect(page.locator(".fps-panel__value")).toHaveText("정지", { timeout: 15_000 });
  await page.getByRole("button", { name: "재개", exact: true }).click();
  await expect.poll(async () => Number.parseFloat(await page.locator(".fps-panel__value").innerText()) || 0).toBeGreaterThan(0);

  const removal = await request.post(commit, { headers, data: { writes: [boardName, ...names].map((name) => ({ delete: name })) } });
  expect(removal.ok()).toBe(true);
  await expect.poll(counts, { timeout: 15_000 }).toEqual([1, 0]);
  await expect.poll(firestoreCounts, { timeout: 15_000 }).toEqual([1, 0, 0]);
  await page.keyboard.press("Shift");
  await page.getByRole("button", { name: "주행 종료", exact: true }).click();
  await expect(page.getByRole("button", { name: "일시정지", exact: true })).toBeHidden();
  await expect.poll(counts, { timeout: 15_000 }).toEqual([0, 0]);
  // The idle world overlay can independently open an original Trail query.
  await expect.poll(async () => (await firestoreCounts()).slice(1), { timeout: 15_000 }).toEqual([0, 0]);
});

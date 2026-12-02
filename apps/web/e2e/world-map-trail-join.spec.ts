import { expect, test } from "./open-meteo-stub";
import type { Map as MapboxMap } from "mapbox-gl";
import { guestStart } from "./rideEntryHelpers";
import { stubMapboxStyle } from "./mapbox-stub";

test("세계 지도에서 펄스를 눌러 Trail 정보를 보고 합류를 선택한다", async ({ page, request }) => {
  test.setTimeout(120_000);
  const host = process.env.FIRESTORE_EMULATOR_HOST ?? "";
  expect(host).toMatch(/^127\.0\.0\.1:\d+$/);
  const project = process.env.GCLOUD_PROJECT || "boxcycle-dc2df";
  const docs = `projects/${project}/databases/(default)/documents`;
  const commit = `http://${host}/v1/${docs}:commit`;
  const livePublication = "basic-intro-seoul-namsan";
  const recentPublication = "basic-intro-paris-pont-neuf";
  const stalePublication = "basic-intro-nyc-central-park";
  const livePoint: [number, number] = [126.99, 37.55];
  const recentPoint: [number, number] = [127.09, 37.55];
  const stalePoint: [number, number] = [127.03, 37.61];
  const liveLayer = "boxcycle-activity-pulse-dots-layer";
  const recentLayer = "boxcycle-activity-heat-dots-layer";
  const string = (stringValue: string) => ({ stringValue });
  const integer = (value: number) => ({ integerValue: String(value) });
  const point = (lngLat: number[]) => ({ arrayValue: { values: lngLat.map((doubleValue) => ({ doubleValue })) } });
  const at = { timestampValue: new Date().toISOString() };
  const activity = {
    [livePublication]: { liveNow: { booleanValue: true }, activeRiderCount: integer(2), liveAnchorLngLat: point(livePoint) },
    [recentPublication]: { liveNow: { booleanValue: false }, lastCompletedRideAt: at, liveAnchorLngLat: point(recentPoint) },
    [stalePublication]: { liveNow: { booleanValue: true }, activeRiderCount: integer(1), liveAnchorLngLat: point(stalePoint) },
  };

  const setup = await request.post(commit, {
    headers: { Authorization: "Bearer owner" },
    data: { writes: [
      ...[341, 342, 343].flatMap((number) => {
        const id = `map-trail-${number}`;
        const fields = {
          publicationId: string(livePublication),
          hostUid: string(`map-host-${number}`),
          displayNumber: integer(number),
          regionLabel: string("서울 남산"),
          distanceKm: { doubleValue: 2.1 },
          status: string("open"),
          visibility: string("open"),
        };
        const riderPath = number === 343 ? "members" : "livePublicationRides";
        return [
          { update: { name: `${docs}/trails/${id}`, fields } },
          { update: { name: `${docs}/trails/${id}/${riderPath}/${fields.hostUid.stringValue}`, fields: {
            publicationId: fields.publicationId, progressRatio: { doubleValue: 0.1 }, lastSeenAt: at, ridePhase: string("live"),
          } } },
          { update: { name: `${docs}/openTrailListings/${id}`, fields: {
            ...fields, riderCount: integer(1), updatedAt: at,
          } } },
        ];
      }),
      ...Object.entries(activity).map(([id, fields]) => ({ update: { name: `${docs}/routeActivity/${id}`, fields } })),
      // Read the complete initial fixture even when a previous spec populated this snapshot.
      { update: { name: `${docs}/catalogSnapshots/routeActivity`, fields: {
        schemaVersion: integer(1), complete: { booleanValue: true }, builtAt: at,
        items: { mapValue: { fields: Object.fromEntries(Object.entries(activity).map(([id, fields]) => [id, { mapValue: { fields } }])) } },
      } } },
    ] },
  });
  expect(setup.ok()).toBe(true);

  await page.setViewportSize({ width: 800, height: 360 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await stubMapboxStyle(page);
  await page.goto("/");
  await guestStart(page);
  await page.waitForFunction(() => Boolean((window as Window & { __RTW_MAP__?: MapboxMap }).__RTW_MAP__));
  await page.evaluate(() => {
    (window as Window & { __RTW_MAP__?: MapboxMap }).__RTW_MAP__?.jumpTo({
      center: [127.03, 37.55], zoom: 10, bearing: 0, pitch: 0,
    });
  });
  const dot = (layer: string, publicationId: string) => page.evaluate(({ layer, publicationId }) => {
    const map = (window as Window & { __RTW_MAP__?: MapboxMap }).__RTW_MAP__;
    if (!map?.getLayer(layer)) return null;
    const marker = map.queryRenderedFeatures(undefined, { layers: [layer] }).find((feature) =>
      feature.properties?.publicationId === publicationId,
    );
    if (marker?.geometry.type !== "Point") return null;
    const projected = map.project(marker.geometry.coordinates as [number, number]);
    const rect = map.getCanvas().getBoundingClientRect();
    return { x: projected.x + rect.left, y: projected.y + rect.top, color: map.getPaintProperty(layer, "circle-stroke-color") };
  }, { layer, publicationId });
  await expect.poll(() => dot(liveLayer, livePublication), { timeout: 25_000 }).toMatchObject({ color: "#ffffff" });
  await expect.poll(() => dot(recentLayer, recentPublication), { timeout: 25_000 }).toMatchObject({ color: "#ffffff" });
  await expect.poll(() => dot(liveLayer, stalePublication), { timeout: 25_000 }).toMatchObject({ color: "#ffffff" });
  const pulse = (publicationId: string) => page.locator(`.map-view__trail-pulse[data-publication-id="${publicationId}"]`);
  await expect(pulse(livePublication)).toBeVisible();
  await expect(pulse(recentPublication)).toHaveCount(0);
  await expect(pulse(stalePublication)).toHaveCount(0);
  expect(await pulse(livePublication).evaluate((el) => getComputedStyle(el, "::after").animationName)).toBe("map-view-trail-pulse");

  const popup = page.locator(".map-view__activity-popup");
  const stale = (await dot(liveLayer, stalePublication))!;
  await page.mouse.click(stale.x, stale.y);
  await expect(popup).toContainText("현재 확인된 주행 Trail이 없습니다.");
  await expect(popup.getByRole("button", { name: /합류/ })).toHaveCount(0);

  const recent = (await dot(recentLayer, recentPublication))!;
  await page.mouse.click(recent.x, recent.y);
  await expect(popup).toContainText("최근 활동");
  await expect(popup.getByRole("button", { name: /합류/ })).toHaveCount(0);

  await pulse(livePublication).click({ position: { x: 39, y: 22 } });
  await expect(popup).toContainText("서울 남산");
  await expect(popup).toContainText("2.1 km");
  expect(new URL(page.url()).searchParams.get("trail")).toBeNull();
  await expect(popup.getByRole("button", { name: "Trail 341 합류" })).toBeVisible();
  await expect(popup.getByRole("button", { name: "Trail 343 합류" })).toHaveCount(0);
  await popup.getByRole("button", { name: "Trail 342 합류" }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get("trail")).toBe("map-trail-342");
  await expect(popup).toHaveCount(0);
  await expect(page.getByRole("button", { name: "주행 시작", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "일시정지", exact: true })).toHaveCount(0);

  const finished = await request.post(commit, {
    headers: { Authorization: "Bearer owner" },
    data: { writes: [341, 342].map((number) => ({
      update: {
        name: `${docs}/trails/map-trail-${number}/livePublicationRides/map-host-${number}`,
        fields: { ridePhase: string("completed") },
      },
      updateMask: { fieldPaths: ["ridePhase"] },
    })) },
  });
  expect(finished.ok()).toBe(true);
  await expect(pulse(livePublication)).toHaveCount(0);
});

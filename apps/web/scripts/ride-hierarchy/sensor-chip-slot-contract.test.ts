import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { sensorChipSlot } from "../../src/lib/route/sensorChipSlot.ts";
import type { RideUiStage } from "../../src/hooks/useRideUiStage.ts";

const source = (file: string) => readFileSync(new URL("../../src/" + file, import.meta.url), "utf8");
const dock = source("components/route-dock/RouteDock.tsx");
const hud = source("components/maphud/MapHud.tsx");
const bar = source("components/ride/RideControlBar.tsx");
const app = source("App.tsx");

// Chief 11-02 v4(B단계): 센서 LED·RPM 은 계기판 맨 앞 칸 한 곳(RouteDock 에서 이동).
describe("센서 단일 위치 — 계기판 맨 앞 칸", () => {
  for (const stage of ["idle", "setup", "ready-to-start", "riding", "paused"] as RideUiStage[]) {
    it(stage + ": 경로·접힘과 관계없이 센서 접근이 하나다", () => {
      assert.equal(sensorChipSlot({ stage, hasCadence: true }), "hud");
      assert.equal(sensorChipSlot({ stage, hasCadence: false }), "none");
    });
  }
  for (const stage of ["gate", "gate-nickname", "summary"] as RideUiStage[]) {
    it(stage + ": 센서 및 주행 조작 숨김", () => {
      assert.equal(sensorChipSlot({ stage, hasCadence: true }), "none");
    });
  }
  it("계기판이 센서 칸을 sensorChipSlot 로 판정하고, RouteDock 은 센서를 그리지 않는다", () => {
    assert.match(hud, /sensorChipSlot\(\{/);
    assert.match(hud, /<CadenceMetricCell/);
    assert.doesNotMatch(dock, /sensorChipSlot\(|<Cadence|cadence\??:/);
    assert.match(dock, /route-dock__handle/);
    assert.match(dock, /RouteOverviewFoldToggle/);
    assert.match(dock, /kind="route"/);
    assert.doesNotMatch(dock, /onStartRide|onPauseRide|onEndRide/);
  });
  it("주행바는 센서를 그리지 않고 주행 조작만 담당한다", () => {
    assert.doesNotMatch(bar, /sensorChipSlot|CadenceMetricCell/);
    assert.match(bar, /aria-label="주행 제어"/);
    assert.match(app, /<RideControlBar/);
    assert.match(app, /canStartRide=\{canStartRideWithInput\}/);
    assert.match(app, /cadence: rideSensorCell/);
    assert.match(app, /const rideSensorCell = \{ \.\.\.cadenceHud, attention:/);
  });
  it("시작·일시정지·종료·재개 연결과 준비·주행별 노출이 보존된다", () => {
    for (const method of ["onStartRide", "onPauseRide", "onResumeRide", "onEndRide"]) {
      assert.ok(bar.includes("props." + method));
    }
    assert.match(bar, /aria-label=\{paused \? "재개" : "주행 시작"\}/);
    assert.match(bar, /aria-label="일시정지"/);
    assert.match(bar, /aria-label="주행 종료"/);
    assert.match(bar, /riding \?/);
    assert.match(bar, /disabled=\{ready && startDisabled\}/);
    assert.match(bar, /stage === "summary"/);
  });
  it("이어달리기·처음부터·포기를 보존한다", () => {
    assert.match(bar, /resumeRatio != null && resumeOpen/);
    assert.match(bar, /props\.onStartRide\(restartFromZero\)/);
    assert.match(bar, /props\.onAbandonResume\?\.\(\)/);
    assert.match(bar, /처음부터/);
  });
  it("주소·미니맵 스택 밖에 주행 조작을 둔다", () => {
    const start = app.indexOf("<MapBottomLeftStack>"),
      end = app.indexOf("</MapBottomLeftStack>", start);
    assert.ok(start >= 0 && end > start);
    const stack = app.slice(start, end);
    assert.match(stack, /\{routeDockPanel\}/);
    assert.doesNotMatch(stack, /rideControlPanel|nextRideCard/);
    // Chief 11-02 v4: 주행 버튼은 오른쪽 2열 묶음(MapHud controlGroup)의 4-1·4-2 칸 — RouteDock 안이 아니다.
    assert.match(app, /transport: rideControlPanel/);
    assert.doesNotMatch(app, /rideControls=\{rideControlPanel\}/);
    // Chief 12-17: 다음 주행 카드는 지도 마커 오른쪽(MapView markerAside)에 붙는다
    assert.match(app, /markerAside: nextRideCard && nextRideView \? \{ lngLat: nextRideView\.target\.anchorLngLat, content: nextRideCard \}/);
  });
});

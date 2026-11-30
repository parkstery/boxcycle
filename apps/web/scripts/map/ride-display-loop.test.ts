import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import { resolveRideDisplayFps, shouldPauseRideDisplay, shouldStopContinuousRideDisplay, startRideDisplayLoop, type RideDisplayLoopHost } from "../../src/lib/map/rideDisplayLoop.ts";
import { getCompanionDistances, publishCompanionDistances } from "../../src/lib/peerMotion/companionDistanceStore.ts";

function fixture(fps = 30, failFirst = false, initialPaused = false) {
  let callback: ((now: number) => void) | null = null;
  let visibility = () => {};
  let viewport = (_visible: boolean) => {};
  let hidden = false, resumed = 0, released = 0;
  const ticks: number[] = [];
  const host: RideDisplayLoopHost = {
    request: (fn) => { assert.equal(callback, null, "중복 rAF 예약"); callback = fn; return 1; },
    cancel: () => { callback = null; }, hidden: () => hidden,
    onVisibility: (fn) => { visibility = fn; return () => { released++; }; },
    onViewport: (fn) => { viewport = fn; return () => { released++; }; },
  };
  const stop = startRideDisplayLoop(host, fps, (now) => {
    ticks.push(now);
    if (failFirst && ticks.length === 1) throw new Error("one frame");
  }, () => { resumed++; }, initialPaused);
  return {
    ticks, stop, pause: stop.setPaused,
    frame(now: number) { const fn = callback; callback = null; fn?.(now); },
    hide(value: boolean) { hidden = value; visibility(); },
    viewport(value: boolean) { viewport(value); },
    pending: () => callback != null, resumed: () => resumed, released: () => released,
  };
}

test("PC·스마트폰 모두30, 과거 비교 쿼리도 상한을 올리지 못한다", () => {
  assert.equal(resolveRideDisplayFps("", true), 30);
  assert.equal(resolveRideDisplayFps("", false), 30);
  assert.equal(resolveRideDisplayFps("?ridefps=60", true), 30);
  assert.equal(resolveRideDisplayFps("?ridefps=60", false), 30);
  assert.equal(resolveRideDisplayFps("?ridefps=30", false), 30);
  for (const value of ["0", "120", "NaN", ""]) assert.equal(resolveRideDisplayFps(`?ridefps=${value}`, true), 30);
});

for (const hz of [60, 90, 120]) test(`${hz}Hz에서 10초 동안 표시300회, 밀린 프레임 몰아 실행 없음`, () => {
  const f = fixture();
  for (let i = 0; i < hz * 10; i++) f.frame(i * 1000 / hz);
  assert.equal(f.ticks.length, 300);
  f.frame(60_000);
  assert.equal(f.ticks.length, 301);
  f.stop();
});

test("탭/화면밖 중지는 rAF 취소, 두 조건 모두 복귀해야 최신 프레임 1회부터 재개", () => {
  const f = fixture();
  f.frame(0);
  f.hide(true);
  assert.equal(f.pending(), false);
  f.viewport(false);
  f.hide(false);
  assert.equal(f.pending(), false);
  f.viewport(true);
  assert.equal(f.pending(), true);
  assert.equal(f.resumed(), 2);
  f.frame(900_000);
  assert.deepEqual(f.ticks, [0, 900_000]);
  f.stop();
  assert.equal(f.pending(), false);
  assert.equal(f.released(), 2);
  f.viewport(true);
  f.hide(false);
  assert.equal(f.pending(), false);
});

test("프레임 예외 뒤 다음 프레임 예약 유지", () => {
  const f = fixture(30, true);
  assert.throws(() => f.frame(0), /one frame/);
  assert.equal(f.pending(), true);
  f.frame(34);
  assert.equal(f.ticks.length, 2);
  f.stop();
});

test("일시정지는 예약 자체 취소, 탭/지도 복귀로 재시작되지 않고 재개 때 한 프레임부터", () => {
  const f = fixture();
  f.frame(0);
  f.pause(true);
  assert.equal(f.pending(), false);
  f.hide(true); f.hide(false);
  f.viewport(false); f.viewport(true);
  assert.equal(f.pending(), false, "가시성 복귀로 일시정지를 해제하지 않는다");
  f.frame(50_000);
  assert.deepEqual(f.ticks, [0]);
  f.pause(false);
  assert.equal(f.pending(), true);
  assert.equal(f.resumed(), 2, "초기와 재개만 시간축 초기화");
  f.pause(false);
  assert.equal(f.resumed(), 2);
  f.frame(90_000);
  assert.deepEqual(f.ticks, [0, 90_000], "숨긴 프레임을 몰아 실행하지 않는다");
  f.stop();
  f.pause(true); f.pause(false);
  assert.equal(f.pending(), false, "종료 후 재시작 금지");
});

test("처음부터 paused이면 예약0, 화면 숨김 중 재개도 보일 때까지 예약0", () => {
  const f = fixture(30, false, true);
  assert.equal(f.pending(), false);
  assert.equal(f.resumed(), 0);
  f.hide(true);
  f.pause(false);
  assert.equal(f.pending(), false);
  f.hide(false);
  assert.equal(f.pending(), true);
  assert.equal(f.resumed(), 1);
  f.stop();
});

test("제품 MapView 효과가 실제 paused 전환을 구독하고 표시 루프를 멈췄다 재개한다", () => {
  const ts = createRequire(import.meta.url)("typescript") as typeof import("typescript");
  const text = readFileSync(new URL("../../src/components/map/MapView.tsx", import.meta.url), "utf8");
  const source = ts.createSourceFile("MapView.tsx", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let effect: import("typescript").CallExpression | undefined;
  let overlaysEffect: import("typescript").CallExpression | undefined;
  function visit(node: import("typescript").Node) {
    if (ts.isCallExpression(node) && node.expression.getText(source) === "useEffect") {
      const body = node.arguments[0]?.getText(source) ?? "";
      if (body.includes("setPaused")) effect = node;
      if (body.includes("const syncOverlays")) overlaysEffect = node;
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(effect, "실제 MapView의 pause 구독 효과가 필요하다");
  const f = fixture();
  let stops = 0;
  const context = {
    liveRiderMotion: { sessionStatus: "paused" }, mapLoaded: true, rideStartStaging: true,
    shouldPauseRideDisplay, shouldStopContinuousRideDisplay, publishCompanionDistances,
    rideDisplayLoopRef: { current: { setPaused: f.pause } },
    mapRef: { current: { stop: () => { stops++; } } },
    useEffect: (_run: () => void, _deps: unknown[]) => {},
  };
  let previous: unknown[] = [];
  context.useEffect = (run, deps) => {
    if (deps.some((dep, i) => !Object.is(dep, previous[i]))) { previous = deps; run(); }
  };
  const code = ts.transpileModule(effect.getText(source), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const commit = () => runInNewContext(code, context);
  commit();
  f.frame(0);
  assert.equal(stops, 0, "출발 준비도 paused이지만 모델/카메라 준비 루프를 멈추면 안 된다");
  assert.equal(f.pending(), true);
  publishCompanionDistances({ aheadM: 24, behindM: null });
  context.rideStartStaging = false; commit();
  assert.equal(f.pending(), false);
  assert.equal(stops, 1);
  assert.equal(getCompanionDistances(), null);
  f.frame(30_000);
  assert.deepEqual(f.ticks, [0]);
  context.liveRiderMotion = { sessionStatus: "running" }; commit();
  assert.equal(f.pending(), true);
  f.frame(40_000);
  assert.deepEqual(f.ticks, [0, 40_000]);
  f.stop();

  assert.ok(overlaysEffect);
  const updates: unknown[] = [];
  const overlayContext = {
    mapLoaded: true, liveRiderMotion: { sessionStatus: "paused" },
    liveRiderMotionRef: { current: { sessionStatus: "paused" } },
    rideStartStaging: false, rideStartStagingRef: { current: false }, shouldPauseRideDisplay, shouldStopContinuousRideDisplay,
    mapRef: { current: { isStyleLoaded: () => true, on() {}, off() {} } },
    trailSpectatorDots: [{ id: "peer", distance: 1 }], trailSpectatorRoutes: [], globalPresenceDots: [],
    syncLiveOverlayLayersOnMap: (_map: unknown, dots: unknown) => { updates.push(dots); },
    useEffect: (_run: () => void, _deps: unknown[]) => {},
  };
  let overlayDeps: unknown[] = [];
  overlayContext.useEffect = (run, deps) => {
    if (deps.some((dep, i) => !Object.is(dep, overlayDeps[i]))) { overlayDeps = deps; run(); }
  };
  const overlayCode = ts.transpileModule(overlaysEffect.getText(source), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  runInNewContext(overlayCode, overlayContext);
  overlayContext.trailSpectatorDots = [{ id: "peer", distance: 100 }];
  runInNewContext(overlayCode, overlayContext);
  assert.equal(updates.length, 0, "pause 중 새 동행 데이터로 지도 source를 계속 갱신하지 않는다");
  overlayContext.liveRiderMotion = { sessionStatus: "running" };
  overlayContext.liveRiderMotionRef.current = overlayContext.liveRiderMotion;
  runInNewContext(overlayCode, overlayContext);
  assert.deepEqual(updates, [overlayContext.trailSpectatorDots], "resume 시 밀린 표본 대신 최신 snapshot을 적용한다");
});

test("시작 준비의 paused와 실제 사용자 일시정지를 구별한다", () => {
  assert.equal(shouldPauseRideDisplay("paused", true), false);
  assert.equal(shouldPauseRideDisplay("paused", false), true);
  for (const status of ["running", null, undefined] as const) {
    assert.equal(shouldPauseRideDisplay(status, false), false);
    assert.equal(shouldPauseRideDisplay(status, true), false);
  }
});

test("대기·결과의 반복 표시는 중단하고 데이터 이벤트용 pause 조건은 유지한다", () => {
  for (const status of [null, undefined, "paused"] as const) {
    const f = fixture(30, false, shouldStopContinuousRideDisplay(status, false));
    for (let frame = 0; frame < 3600; frame++) f.frame(frame * 1000 / 60);
    assert.equal(f.pending(), false);
    assert.equal(f.ticks.length, 0);
    assert.equal(shouldStopContinuousRideDisplay(status, true), false, "출발 준비 허용");
    f.pause(shouldStopContinuousRideDisplay("running", false));
    f.frame(60_000);
    assert.deepEqual(f.ticks, [60_000]);
    f.stop();
  }
  assert.equal(shouldPauseRideDisplay(null, false), false, "비주행 데이터 이벤트는 차단하지 않음");
});

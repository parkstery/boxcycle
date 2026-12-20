import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import { createGhostTrackRecorder, finishGhostTrack, noteGhostTrack } from "../../src/lib/ride/ghost/ghostTrack.ts";

const ts = createRequire(import.meta.url)("typescript") as typeof import("typescript");
function source(file: string) {
  return ts.createSourceFile(file, readFileSync(new URL(`../../src/hooks/${file}`, import.meta.url), "utf8"), ts.ScriptTarget.Latest, true);
}
function compile(code: string) {
  return ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
}

test("주행 적분120회 동안 UI 좌표 계산은 공개 시점에만 실행한다", () => {
  const file = source("useVirtualRideSession.ts");
  const declaration = file.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "useVirtualRideSession");
  assert.ok(declaration && ts.isFunctionDeclaration(declaration) && declaration.body);
  const effects: (() => unknown)[] = [];
  let stateIndex = 0, pointCalls = 0;
  let frame: ((time: number) => void) | null = null;
  const context = {
    useState: (initial: unknown) => [stateIndex++ === 0 ? "running" : initial, () => {}],
    useRef: (current: unknown) => ({ current }), useCallback: (fn: unknown) => fn,
    useEffect: (fn: () => unknown) => effects.push(fn), METRICS_UI_MS: 200, RIDE_BACKGROUND_STEP_MS: 250,
    requestAnimationFrame: (fn: (time: number) => void) => { frame = fn; return 1; }, cancelAnimationFrame() {},
    setBackgroundSafeInterval: () => () => {}, registerPeerSyncDistanceSamplers() {},
    lineStringLengthMeters: () => 10000, rideDistanceAlongRoute: (distance: number) => distance,
    stepRideSpeedKmh: (_previous: number, target: number) => target,
    getPointOnRouteByDistance: () => { pointCalls++; return [0, 0]; },
    createGhostTrackRecorder, noteGhostTrack, finishGhostTrack,
  };
  const hook = runInNewContext(compile(`(function(options) ${declaration.body.getText(file)})`), context);
  const result = hook({ targetSpeedKmh: 36, routeGeometry: {}, routeDistanceMeters: 10000 });
  for (const effect of effects) effect();
  for (let i = 0; i < 120; i++) {
    const callback = frame; frame = null;
    assert.ok(callback); (callback as (time: number) => void)(i * 1000 / 60);
  }
  assert.ok(pointCalls >= 8 && pointCalls <= 10, `좌표 계산 ${pointCalls}회`);
  assert.ok(Math.abs(result.sampleVirtualDistanceM() - 119 / 6) < 1e-8, "거리 적분 보존");
});

test("presence 폴링은 느린 요청을 중복 실행하지 않고 완료 뒤 재시도한다", async () => {
  const file = source("useWorldPublicationPresenceOverlay.ts");
  let effect: import("typescript").Expression | undefined;
  function visit(node: import("typescript").Node) {
    if (ts.isCallExpression(node) && node.expression.getText(file) === "useEffect" &&
      node.arguments[0]?.getText(file).includes("let fetching")) effect = node.arguments[0];
    ts.forEachChild(node, visit);
  }
  visit(file); assert.ok(effect);
  let tick = async () => {}, calls = 0;
  let resolveRequest: (value: unknown) => void = () => {};
  const context = {
    enabled: true, PUBLICATION_PRESENCE_POLL_MS: 1000,
    window: { setInterval: (fn: () => Promise<void>) => { tick = fn; return 1; }, clearInterval() {} },
    fetchPublicPublicationPresencesDetailed: () => { calls++; return new Promise((resolve) => { resolveRequest = resolve; }); },
    startTransition: (fn: () => void) => fn(), setRows() {}, setLastFetchError() {},
  };
  const code = effect.getText(file).replaceAll("import.meta.env.DEV", "false");
  const cleanup = runInNewContext(compile(`(${code})`), context)();
  await tick(); await tick(); assert.equal(calls, 1);
  resolveRequest({ rows: [], activeQueryError: null, closedQueryError: null });
  await Promise.resolve(); await Promise.resolve();
  const pending = tick(); assert.equal(calls, 2);
  cleanup(); resolveRequest({ rows: [], activeQueryError: null, closedQueryError: null });
  await pending; await tick(); assert.equal(calls, 2, "정리 뒤 요청 금지");
});

test("지도 idle의 동일 중심 보고는 React 상태 배열을 교체하지 않는다", () => {
  const file = ts.createSourceFile("camera.ts", readFileSync(new URL("../../src/app/useAppMapCameraState.ts", import.meta.url), "utf8"), ts.ScriptTarget.Latest, true);
  let callback: import("typescript").Expression | undefined;
  function visit(node: import("typescript").Node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(file) === "onMapViewport" &&
      node.initializer && ts.isCallExpression(node.initializer)) callback = node.initializer.arguments[0];
    ts.forEachChild(node, visit);
  }
  visit(file); assert.ok(callback);
  let center = [0, 0];
  const update = runInNewContext(compile(`(${callback.getText(file)})`), {
    setMapViewportSpanKm() {},
    setMapViewportCenterLngLat: (value: (previous: number[]) => number[]) => { center = value(center); },
  });
  const viewport = { west: 1, east: 3, south: 2, north: 4 };
  update(viewport, 1); const first = center;
  update(viewport, 1); assert.equal(center, first, "idle 뒤 동일 상태로 재렌더하지 않음");
  update({ ...viewport, east: 5 }, 1); assert.notEqual(center, first);
  assert.equal(center[0], 3);
  const moved = center;
  update({ ...viewport, east: NaN }, 1); assert.equal(center, moved);
});

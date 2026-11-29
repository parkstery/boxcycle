import assert from "node:assert/strict";
import test from "node:test";
import { RiderRepaintGate } from "../../src/lib/map/riderRepaint.ts";
import type { RiderGlbModelSpec } from "../../src/lib/riderPrototype/iso2dMarker.ts";
import { cameraFramesEqual } from "../../src/lib/camera/cameraFrameEquality.ts";

const rider = (): RiderGlbModelSpec => ({ id: "self", kind: "self", lngLat: [127, 37], bearingDeg: 90, phaseRev: 0 });

test("정지 후 감쇠 여유를 준 뒤 반복 재그리기 중지, 이동/위상/키트/자세/제거는 즉시 반영", () => {
  const gate = new RiderRepaintGate();
  const spec = rider();
  assert.equal(gate.needsRepaint([spec], 0, false), true);
  assert.equal(gate.needsRepaint([{ ...spec }], 2400, false), true);
  for (let t = 2500; t < 10_000; t += 33) assert.equal(gate.needsRepaint([spec], t, false), false);
  for (const change of [{ phaseRev: 0.1 }, { kind: "peer" as const }, { ridePosture: "Ride_Aero" as const },
    { lngLat: [127.001, 37] as [number, number] }]) {
    assert.equal(gate.needsRepaint([{ ...spec, ...change }], 10_000, false), true);
  }
  assert.equal(gate.needsRepaint([], 11_000, false), true);
  assert.equal(gate.needsRepaint([], 11_033, false), false);
});

test("입력 좌표가 제자리에서 바뀌어도 검출하고 아주 작은 이동의 누적도 버리지 않는다", () => {
  const gate = new RiderRepaintGate(), spec = rider();
  gate.needsRepaint([spec], 0, false);
  spec.lngLat[0] += 0.001;
  assert.equal(gate.needsRepaint([spec], 3000, false), true);
  const settled = { ...spec, lngLat: [...spec.lngLat] as [number, number] };
  assert.equal(gate.needsRepaint([settled], 6000, false), false);
  settled.lngLat[0] += 0.6e-10;
  assert.equal(gate.needsRepaint([settled], 6033, false), false);
  settled.lngLat[0] += 0.6e-10;
  assert.equal(gate.needsRepaint([settled], 6066, false), true);
});

test("정지 상태 제스처는 끝날 때 기본 자세 복귀 프레임까지 그린다", () => {
  const gate = new RiderRepaintGate(), specs = [rider()];
  gate.needsRepaint(specs, 0, false);
  assert.equal(gate.needsRepaint(specs, 5000, true), true);
  assert.equal(gate.needsRepaint(specs, 7000, true), true);
  assert.equal(gate.needsRepaint(specs, 8000, false), true);
  assert.equal(gate.needsRepaint(specs, 8033, false), false);
});

test("카메라 정지 비교는 방위각 wrap 허용, 이동·줌·pitch는 보존", () => {
  const camera = { center: [127, 37] as const, bearing: 0, pitch: 70, zoom: 18 };
  assert.equal(cameraFramesEqual(camera, { ...camera, bearing: 360 }), true);
  for (const changed of [{ center: [127.00001, 37] as const }, { bearing: 0.01 }, { pitch: 70.01 }, { zoom: 18.01 }]) {
    assert.equal(cameraFramesEqual(camera, { ...camera, ...changed }), false);
  }
});

import assert from "node:assert/strict";
import test from "node:test";
import { milestoneStepKm, newRoadMilestone, NEW_ROAD_FX, pickHeroSpot } from "../../src/lib/ride/newRoadCelebration.ts";

test("이정표 간격은 내 도로망 크기에 맞춰 커진다", () => {
  assert.equal(milestoneStepKm(0.4), 1);
  assert.equal(milestoneStepKm(42), 10);
  assert.equal(milestoneStepKm(347), 50);
  assert.equal(milestoneStepKm(1234), 100);
});

test("시안 그대로 — 346.56 + 0.44 km → 350 km 까지 3.00 km", () => {
  const m = newRoadMilestone(346_560, 440);
  assert.equal(m.nextKm, 350);
  assert.ok(Math.abs(m.leftKm - 3) < 1e-9);
  assert.ok(Math.abs(m.fromRatio - 46.56 / 50) < 1e-9);
  assert.ok(Math.abs(m.toRatio - 47 / 50) < 1e-9);
});

test("이정표를 넘으면 막대는 새 구간 0에서 시작한다", () => {
  const m = newRoadMilestone(9_800, 400);
  assert.equal(m.nextKm, 20);
  assert.equal(m.fromRatio, 0);
  assert.ok(Math.abs(m.toRatio - 0.02) < 1e-9);
});

test("첫 주행 — 0 km 에서 0.44 km", () => {
  const m = newRoadMilestone(0, 440);
  assert.equal(m.nextKm, 1);
  assert.ok(Math.abs(m.leftKm - 0.56) < 1e-9);
  assert.equal(m.fromRatio, 0);
});

test("정확히 이정표에 닿으면 다음 이정표를 가리킨다", () => {
  const m = newRoadMilestone(349_000, 1_000);
  assert.equal(m.nextKm, 400);
  assert.equal(m.toRatio, 0);
});

test("순서: 불 → 섬광 → 숫자 → 도장 → 막대 → 끝", () => {
  const t = NEW_ROAD_FX;
  assert.ok(t.drawStart < t.drawEnd && t.drawEnd <= t.burst && t.burst < t.hero && t.hero < t.stamp && t.stamp < t.bar && t.bar < t.fadeStart && t.fadeStart < t.done);
});

test("큰 숫자는 새 도로를 가리지 않는 쪽에 — 가운데쯤 도로면 오른쪽, 오른쪽 도로면 왼쪽", () => {
  const center = [[{ x: 330, y: 160 }, { x: 420, y: 180 }]];
  assert.equal(pickHeroSpot(center, 800, 360), "right");
  const right = [[{ x: 560, y: 100 }, { x: 760, y: 300 }]];
  assert.equal(pickHeroSpot(right, 800, 360), "left");
  assert.equal(pickHeroSpot([], 800, 360), "center");
});

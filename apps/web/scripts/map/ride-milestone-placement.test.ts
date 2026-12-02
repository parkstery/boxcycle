import assert from "node:assert/strict";
import { test } from "node:test";
import {
  resolveMilestoneRoadWidth, resolveMilestoneSides, RIDE_MILESTONE_GUIDE_OFFSETS_M,
} from "../../src/lib/map/rideMilestonePlacement.ts";

const alongNorth = (east: number, halfWidth: number) => ({
  a: [east, -20] as const, b: [east, 20] as const, halfWidth,
});
const roundedSides = (...args: Parameters<typeof resolveMilestoneSides>) =>
  resolveMilestoneSides(...args).map(({ offset, elevated }) => ({
    offset: Math.round(offset * 100) / 100, elevated,
  }));

test("¼·¾ 깃발은 오른쪽 하나, HALF 깃발과 FINISH 기둥은 양쪽에 배치한다", () => {
  const road = { roads: [alongNorth(0, 6)], dividedRoads: [] };
  for (const label of ["¼", "¾"] as const) {
    assert.deepEqual(roundedSides(road, 0, 12, label), [{ offset: 6.78, elevated: false }]);
  }
  for (const label of ["HALF", "FINISH"] as const) {
    const sides = resolveMilestoneSides(road, 0, 12, label);
    assert.equal(sides.length, 2);
    assert.ok(sides[0].offset < -6.7 && sides[1].offset > 6.7);
    assert.ok(sides.every((side) => !side.elevated));
  }
});

test("나란한 차도가 우측을 차지하면 단일 깃발은 왼쪽으로 옮기고 HALF의 둘째 깃발은 띄운다", () => {
  const road = {
    roads: [alongNorth(0, 3), alongNorth(20, 3)],
    dividedRoads: [[[0, -20], [0, 20], [20, 20], [20, -20]]] as const,
  };
  assert.deepEqual(roundedSides(road, 0, 6, "¼"), [{ offset: -3.78, elevated: false }]);
  assert.deepEqual(roundedSides(road, 0, 6, "HALF"), [
    { offset: -3.78, elevated: false }, { offset: 2.82, elevated: true },
  ]);
});

test("교차로에서 바닥 받침 자리가 없으면 FINISH 양쪽 기둥을 주행 공간 위로 올린다", () => {
  const intersection = {
    roads: [alongNorth(0, 3), { a: [-25, 0] as const, b: [25, 0] as const, halfWidth: 4 }],
    dividedRoads: [],
  };
  assert.deepEqual(resolveMilestoneSides(intersection, 0, 6, "FINISH"), [
    { offset: -2.82, elevated: true }, { offset: 2.82, elevated: true },
  ]);
});

test("건물에 막힌 쪽의 기둥 받침만 올리고 반대쪽 받침은 지면에 둔다", () => {
  const road = {
    roads: [alongNorth(0, 2)],
    dividedRoads: [],
    buildings: [[[2.5, -15], [13, -15], [13, 15], [2.5, 15]]] as const,
  };
  assert.deepEqual(resolveMilestoneSides(road, 0, 4, "FINISH"), [
    { offset: -3.2, elevated: false }, { offset: 2.4, elevated: true },
  ]);
});

test("접근 화살표는 각 이정표 50·40·30·20·10m 전에 표시한다", () => {
  assert.deepEqual(RIDE_MILESTONE_GUIDE_OFFSETS_M, [-50, -40, -30, -20, -10]);
});

test("접근 표시 폭은 주행 방향에 맞는 인접 차도를 사용한다", () => {
  const road = {
    roads: [alongNorth(0, 2.3), { ...alongNorth(0.5, 1.4), mapped: true },
      { a: [-10, 0] as const, b: [10, 0] as const, halfWidth: 6, mapped: true }],
    dividedRoads: [],
  };
  assert.equal(resolveMilestoneRoadWidth(road, 0), 2.8);
  assert.equal(resolveMilestoneRoadWidth(road, 90), 12);
});

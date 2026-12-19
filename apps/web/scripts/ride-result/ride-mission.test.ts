import assert from "node:assert/strict";
import test from "node:test";
import {
  addRideMissionFlags,
  canStartRideMission,
  EMPTY_RIDE_MISSIONS,
  parseRideMissionState,
  rideMissionChoice,
  rideMissionDaysLeft,
  rideMissionFlagDays,
  rideMissionPeriod,
  rideMissionProgress,
  rideMissionSteps,
  rideMissionTitle,
  serializeRideMissionState,
  startRideMission,
  stopRideMission,
  type RideMissionState,
} from "../../src/lib/ride/rideMission.ts";

const at = (y: number, m: number, d: number, h = 20) => new Date(y, m - 1, d, h, 0, 0).toISOString();
const ride = (iso: string, km: number, newRoadMeters?: number) => ({ endedAt: iso, distanceMeters: km * 1000, newRoadMeters });
// 2026-12-17 은 목요일 — 그 주는 12-14(월) ~ 12-20(일)
const THU = new Date(2026, 11, 17, 21);

test("기간: 주는 월~일(달력 한 줄), 달은 1일~말일", () => {
  const w = rideMissionPeriod("weekKm", THU);
  assert.equal(w.key, "2026-12-14");
  assert.equal(w.start.getDate(), 14);
  assert.equal(w.endExclusive.getDate(), 21);
  const sun = rideMissionPeriod("weekDays", new Date(2026, 11, 20, 23));
  assert.equal(sun.key, "2026-12-14", "일요일은 그 주의 끝");
  assert.equal(rideMissionPeriod("monthKm", THU).key, "2026-12");
  assert.equal(rideMissionDaysLeft("weekDays", THU), 4, "목·금·토·일");
  assert.equal(rideMissionDaysLeft("monthKm", THU), 15);
});

test("진행: 5일 달리기는 달린 날 수(하루 여러 번은 하루), 거리는 이번 기간 합", () => {
  const rides = [
    ride(at(2026, 12, 13), 30), // 지난주 일요일 — 세지 않음
    ride(at(2026, 12, 14, 8), 5), ride(at(2026, 12, 14, 19), 6),
    ride(at(2026, 12, 16), 9),
    ride(at(2026, 12, 17), 6.2, 1200),
  ];
  assert.equal(rideMissionProgress("weekDays", rides, THU), 3);
  assert.equal(rideMissionProgress("weekKm", rides, THU), 26.2);
  assert.equal(rideMissionProgress("monthKm", rides, THU), 56.2);
  assert.equal(rideMissionProgress("monthNewRoad", rides, THU), 1.2);
});

test("고르기: 종류마다 하나, 동시에 3개까지 · 그만두면 다시 고를 수 있다", () => {
  let s: RideMissionState = EMPTY_RIDE_MISSIONS;
  s = startRideMission(s, "weekDays", 5, THU, "a");
  s = startRideMission(s, "weekKm", 50, THU, "b");
  assert.equal(canStartRideMission(s, "weekKm"), false, "같은 종류 둘은 안 됨");
  s = startRideMission(s, "weekKm", 60, THU, "dup");
  assert.equal(s.active.length, 2);
  s = startRideMission(s, "monthKm", 200, THU, "c");
  assert.equal(canStartRideMission(s, "monthNewRoad"), false, "3개까지");
  s = stopRideMission(s, "a");
  assert.equal(canStartRideMission(s, "monthNewRoad"), true);
  assert.equal(s.active[0].startedDay, "2026-12-17");
});

test("깃발: 이 주행으로 처음 목표를 넘기면 하나, 같은 기간에 두 번은 없고 그만둬도 남는다", () => {
  let s = startRideMission(EMPTY_RIDE_MISSIONS, "weekKm", 50, THU, "b");
  const before = [ride(at(2026, 12, 14), 11), ride(at(2026, 12, 16), 15.2)];
  const sun = new Date(2026, 11, 20, 18);
  const after = [...before, ride(at(2026, 12, 20, 18), 24)];
  const steps = rideMissionSteps(s, before, after, sun);
  assert.equal(steps.length, 1);
  assert.equal(steps[0].before, 26.2);
  assert.equal(steps[0].after, 50.2);
  assert.equal(steps[0].doneNow, true);
  assert.equal(steps[0].title, "이번 주 50 km");
  s = addRideMissionFlags(s, steps, sun);
  assert.deepEqual(s.flags, [{ missionId: "b", kind: "weekKm", target: 50, period: "2026-12-14", day: "2026-12-20" }]);
  // 같은 날 한 번 더 달려도 이번 주 깃발은 이미 받음
  const again = rideMissionSteps(s, after, [...after, ride(at(2026, 12, 20, 21), 5)], new Date(2026, 11, 20, 21));
  assert.equal(again[0].doneNow, false);
  assert.equal(again[0].doneBefore, true);
  assert.equal(addRideMissionFlags(s, again, sun), s, "바뀐 것이 없으면 같은 상태");
  // 다음 주는 다시 0에서
  const nextMon = new Date(2026, 11, 21, 20);
  assert.equal(rideMissionProgress("weekKm", after, nextMon), 0);
  s = stopRideMission(s, "b");
  assert.equal(s.flags.length, 1);
  assert.deepEqual([...rideMissionFlagDays(s)], ["2026-12-20"]);
});

test("추천: 내 지난 4주(주)·3달(달) 평균에서 쉬움 < 추천 < 도전, 기록이 없으면 기본값", () => {
  const rides = [];
  for (const d of [16, 23, 30]) rides.push(ride(at(2026, 11, d), 42)); // 11-16·23·30 주
  rides.push(ride(at(2026, 12, 7), 42)); // 12-07 주 → 지난 4주 모두 42 km
  const w = rideMissionChoice("weekKm", rides, THU);
  assert.equal(w.base, 42);
  assert.deepEqual(w.targets, [35, 50, 65]);
  const empty = rideMissionChoice("monthKm", [], THU);
  assert.equal(empty.base, null);
  assert.deepEqual(empty.targets, [60, 100, 150]);
  const days = rideMissionChoice("weekDays", rides, THU);
  assert.deepEqual(days.targets, [5, 5, 5]);
  for (const kind of ["weekKm", "monthKm", "monthNewRoad"] as const) {
    const c = rideMissionChoice(kind, [ride(at(2026, 11, 30), 0.4, 100)], THU);
    assert.ok(c.targets[0] < c.targets[1] && c.targets[1] < c.targets[2], `${kind} ${c.targets}`);
  }
});

test("저장: 직렬화 왕복 · 어긋난 항목은 버린다", () => {
  let s = startRideMission(EMPTY_RIDE_MISSIONS, "monthNewRoad", 15, THU, "r");
  s = { ...s, flags: [{ missionId: "x", kind: "weekDays", target: 5, period: "2026-12-07", day: "2026-12-12" }] };
  assert.deepEqual(parseRideMissionState(JSON.parse(JSON.stringify(serializeRideMissionState(s)))), s);
  const broken = parseRideMissionState({
    active: [{ id: "a", kind: "weekKm", target: 50, startedDay: "2026-12-17" }, { id: "b", kind: "weekKm", target: 9, startedDay: "2026-12-17" }, { id: "c", kind: "nope", target: 1, startedDay: "2026-12-17" }],
    flags: [{ missionId: "a", kind: "weekKm", target: 50, period: "bad", day: "2026-12-20" }],
  });
  assert.equal(broken.active.length, 1, "같은 종류 둘째·모르는 종류는 버림");
  assert.equal(broken.flags.length, 0);
  assert.deepEqual(parseRideMissionState(null), EMPTY_RIDE_MISSIONS);
  assert.equal(rideMissionTitle({ kind: "monthNewRoad", target: 15 }), "이번 달 새 도로 15 km");
});

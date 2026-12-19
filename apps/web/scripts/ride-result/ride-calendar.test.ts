import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRideCalendarMonth,
  rideCalendarLoadRange,
  rideCalendarStampKind,
  RIDE_CALENDAR_FX,
} from "../../src/lib/ride/rideCalendar.ts";
import { isSameRideAsResult, rideCalendarBeforeAfter } from "../../src/lib/ride/rideCalendarResult.ts";
import type { RideEndResult } from "../../src/lib/ride/rideEndResult.ts";
import type { StoredRideSession } from "../../src/lib/ride/rideSessionsStorage.ts";

const at = (y: number, m: number, d: number, h = 20) => new Date(y, m - 1, d, h, 0, 0).toISOString();
const ride = (iso: string, km: number, newRoadMeters?: number) => ({ endedAt: iso, distanceMeters: km * 1000, newRoadMeters });

test("도장: 기준 미만 스마일 · 이상 땀 · 1.5배 이상 열정 불꽃", () => {
  assert.equal(rideCalendarStampKind(6, 10), "smile");
  assert.equal(rideCalendarStampKind(10, 10), "sweat");
  assert.equal(rideCalendarStampKind(14.9, 10), "sweat");
  assert.equal(rideCalendarStampKind(15, 10), "fire");
  assert.equal(rideCalendarStampKind(0, 10), null);
});

test("시안 그대로 — 2026년 12월, 월요일 시작이라 1일(화)은 둘째 칸, 쉰 날은 빈칸", () => {
  const now = new Date(2026, 11, 19, 21);
  const m = buildRideCalendarMonth([ride(at(2026, 12, 1), 8.2), ride(at(2026, 12, 5), 15.8), ride(at(2026, 11, 20), 10)], now);
  assert.equal(m.year, 2026);
  assert.equal(m.month, 12);
  assert.equal(m.cells.length % 7, 0);
  assert.equal(m.cells[0].day, null);
  assert.equal(m.cells[1].day, 1);
  assert.equal(m.cells[1].kind, "smile");
  const d5 = m.cells.find((c) => c.day === 5)!;
  assert.equal(d5.kind, "fire");
  const d3 = m.cells.find((c) => c.day === 3)!;
  assert.equal(d3.kind, null);
  assert.equal(m.cells.find((c) => c.day === 19)!.today, true);
  assert.equal(m.cells.find((c) => c.day === 20)!.future, true);
});

test("기준 = 그 달 1일 이전 30일 중 달린 날의 평균(달 안의 기록은 기준을 바꾸지 않는다)", () => {
  const now = new Date(2026, 11, 19, 21);
  const rides = [
    ride(at(2026, 11, 10), 8), ride(at(2026, 11, 10, 22), 4), // 같은 날 두 번 = 12
    ride(at(2026, 11, 25), 8),
    ride(at(2026, 10, 1), 100), // 30일 밖
    ride(at(2026, 12, 2), 40), // 이번 달
  ];
  const m = buildRideCalendarMonth(rides, now);
  assert.equal(m.baselineKm, 10);
  assert.equal(m.cells.find((c) => c.day === 2)!.kind, "fire");
});

test("지난 30일 기록이 없으면 이번 달 첫 주행 거리가 기준", () => {
  const m = buildRideCalendarMonth([ride(at(2026, 12, 3), 6), ride(at(2026, 12, 4), 5)], new Date(2026, 11, 19));
  assert.equal(m.baselineKm, 6);
  assert.equal(m.cells.find((c) => c.day === 3)!.kind, "sweat");
  assert.equal(m.cells.find((c) => c.day === 4)!.kind, "smile");
});

test("하루 여러 번은 합쳐 도장 하나, 새 도로 10 m 이상이면 분홍 별, 합계·달린 날", () => {
  const m = buildRideCalendarMonth([
    ride(at(2026, 12, 7, 8), 3, 4), ride(at(2026, 12, 7, 19), 4.4, 30), ride(at(2026, 12, 8), 5),
  ], new Date(2026, 11, 19));
  const d7 = m.cells.find((c) => c.day === 7)!;
  assert.equal(d7.km, 7.4);
  assert.equal(d7.star, true);
  assert.equal(m.cells.find((c) => c.day === 8)!.star, false);
  assert.equal(m.rideDays, 2);
  assert.equal(m.totalKm, 12.4);
});

test("읽는 범위는 그 달 1일 30일 전부터 다음 달 1일 전까지", () => {
  const r = rideCalendarLoadRange(new Date(2026, 11, 19));
  assert.equal(r.start.getTime(), new Date(2026, 10, 1).getTime());
  assert.equal(r.endExclusive.getTime(), new Date(2027, 0, 1).getTime());
});

const result = (over: Partial<RideEndResult> = {}): RideEndResult => ({
  recordId: "local-1", endedAtIso: at(2026, 12, 19), sessionDistanceMeters: 12400, elapsedSec: 2052, avgSpeedKmh: 21.8,
  caloriesEstimate: null, savedRouteId: null, routeName: null, hasRoute: true, previousProgressRatio: 0, progressRatio: 1,
  routeCompleted: true, anchorLngLat: null, anchorPlaceLabel: null, profile: "cycling", routeDistanceMeters: 12400,
  hudSnapshot: { cumulativeDistanceMeters: 12400, speedKmh: 0, newRoadMeters: 1300 }, ...over,
});
const stored = (id: string, iso: string, meters: number, extra: Partial<StoredRideSession> = {}): StoredRideSession => ({
  id, endedAt: iso, elapsedSec: 600, distanceMeters: meters, avgSpeedKmh: 20, caloriesEstimate: null,
  routeDistanceMeters: meters, routeDurationSec: 600, ...extra,
} as StoredRideSession);

test("방금 주행은 로컬판·서버판(아직 이어지지 않은 쓰기 직후)이 있어도 한 번만 센다", () => {
  const r = result();
  const rows = [
    stored("local-1", r.endedAtIso, 12400),
    stored("srv-9", new Date(new Date(r.endedAtIso).getTime() + 800).toISOString(), 12400.4),
    stored("srv-2", at(2026, 12, 18), 4300),
  ];
  assert.equal(isSameRideAsResult(rows[0], r), true);
  assert.equal(isSameRideAsResult(rows[1], r), true);
  assert.equal(isSameRideAsResult(rows[2], r), false);
  const { before, after } = rideCalendarBeforeAfter(rows, r);
  assert.equal(before.rideDays, 1);
  assert.equal(after.rideDays, 2);
  assert.equal(before.totalKm, 4.3);
  assert.equal(after.totalKm, 16.7);
  const today = after.cells.find((c) => c.day === 19)!;
  assert.equal(today.km, 12.4);
  assert.equal(today.star, true);
  assert.equal(before.cells.find((c) => c.day === 19)!.kind, null);
});

test("시간표: 낙하 → 쾅 → 별(닫기는 사용자 몫)", () => {
  const fx = RIDE_CALENDAR_FX;
  assert.ok(fx.drop < fx.stamp && fx.stamp < fx.star);
});

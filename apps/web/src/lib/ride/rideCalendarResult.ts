import { buildRideCalendarMonth, type RideCalendarMonth, type RideCalendarRide } from "./rideCalendar";
import type { RideEndResult } from "./rideEndResult";
import type { StoredRideSession } from "./rideSessionsStorage";

/** 주행 기록 → 달력 재료 */
export function toCalendarRides(rows: readonly StoredRideSession[]): RideCalendarRide[] {
  return rows.map((r) => ({ endedAt: r.endedAt, distanceMeters: r.distanceMeters, newRoadMeters: r.newRoadMeters ?? null }));
}

/** 방금 끝난 주행과 같은 기록인가 — 서버판이 아직 로컬판과 이어지지 않았어도(쓰기 직후) 시각·거리로 알아본다 */
export function isSameRideAsResult(row: StoredRideSession, result: RideEndResult): boolean {
  if (row.id === result.recordId) return true;
  if (result.serverRideId && (row.id === result.serverRideId || row.serverRideId === result.serverRideId)) return true;
  const dt = Math.abs(new Date(row.endedAt).getTime() - new Date(result.endedAtIso).getTime());
  return Number.isFinite(dt) && dt <= 5000 && Math.abs(row.distanceMeters - result.sessionDistanceMeters) <= 5;
}

export function rideCalendarBeforeAfter(rows: readonly StoredRideSession[], result: RideEndResult): {
  before: RideCalendarMonth;
  after: RideCalendarMonth;
  /** 이번 주행을 뺀/넣은 주행 목록 — 미션 진행 전후 계산용 */
  beforeRides: RideCalendarRide[];
  afterRides: RideCalendarRide[];
} {
  const now = new Date(result.endedAtIso);
  const others = toCalendarRides(rows.filter((r) => !isSameRideAsResult(r, result)));
  const current: RideCalendarRide = {
    endedAt: result.endedAtIso,
    distanceMeters: result.sessionDistanceMeters,
    newRoadMeters: result.hudSnapshot?.newRoadMeters ?? null,
  };
  const afterRides = [...others, current];
  return { before: buildRideCalendarMonth(others, now), after: buildRideCalendarMonth(afterRides, now), beforeRides: others, afterRides };
}


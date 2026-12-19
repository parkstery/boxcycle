/**
 * 주행 달력(Chief 2026-12-19, 시안 A안) — 한 달 칸마다 그날 탄 거리로 도장 하나.
 *
 * - 하루 = 기기 시간대의 자정~자정. 하루에 여러 번 타면 거리를 더해 도장 하나.
 * - 기준 거리 = 그 달 1일 이전 30일 중 **달린 날**의 하루 평균. 매월 1일에 고정된다
 *   (달 중간에 실력이 늘어도 지난 도장이 작아지지 않게). 지난 30일 기록이 없으면 그 달 첫 주행일의 거리.
 * - 도장: 기준 미만 스마일 · 기준 이상 땀 · 기준의 1.5배 이상 열정 불꽃. 쉰 날은 빈칸(벌칙 표시 없음).
 * - 새 도로(10 m 이상)를 달린 날은 분홍 별.
 * - 주는 월요일에 시작한다(「이번 주」 순위와 같은 기준).
 */

export type RideCalendarStampKind = "smile" | "sweat" | "fire";

export type RideCalendarRide = {
  /** 종료 시각(ISO) — 이 시각이 속한 기기 시간대의 날에 도장이 찍힌다 */
  endedAt: string;
  distanceMeters: number;
  /** 모르면 null(서버 집계 전·로컬판) */
  newRoadMeters?: number | null;
};

export type RideCalendarCell = {
  /** 달의 날짜(1..31). 앞뒤 빈칸은 null */
  day: number | null;
  km: number;
  kind: RideCalendarStampKind | null;
  star: boolean;
  today: boolean;
  future: boolean;
};

export type RideCalendarMonth = {
  year: number;
  /** 1..12 */
  month: number;
  /** 도장 기준 거리(km) — 기록이 하나도 없으면 null */
  baselineKm: number | null;
  totalKm: number;
  rideDays: number;
  /** 월요일 시작, 7의 배수 칸 */
  cells: RideCalendarCell[];
};

const RIDE_CALENDAR_STAR_MIN_METERS = 10;

export const RIDE_CALENDAR_STAMP_NAME: Record<RideCalendarStampKind, string> = { smile: "스마일", sweat: "땀", fire: "열정 불꽃" };

/** 결과 카드를 닫은 뒤 달력 팝업 시간표(ms) — 뜸 → 도장 낙하 → 쾅 → 별 → (미션 완수면) 깃발. 내려가는 것은 사용자가 닫을 때 */
export const RIDE_CALENDAR_FX = { drop: 600, stamp: 1000, star: 1350, countMs: 900, flag: 2100 } as const;
const BASELINE_WINDOW_DAYS = 30;

/** 기기 시간대 기준 날짜 열쇠 YYYY-MM-DD */
function rideCalendarDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** 달력에 필요한 기록 범위: 그 달 1일 이전 30일 ~ 다음 달 1일(미포함) */
export function rideCalendarLoadRange(now: Date): { start: Date; endExclusive: Date } {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const start = new Date(monthStart);
  start.setDate(start.getDate() - BASELINE_WINDOW_DAYS);
  return { start, endExclusive: new Date(now.getFullYear(), now.getMonth() + 1, 1) };
}

export function rideCalendarStampKind(km: number, baselineKm: number | null): RideCalendarStampKind | null {
  if (!(km > 0)) return null;
  if (baselineKm == null || !(baselineKm > 0)) return "sweat";
  if (km >= baselineKm * 1.5) return "fire";
  if (km >= baselineKm) return "sweat";
  return "smile";
}

type DayTotal = { meters: number; star: boolean };

function dailyTotals(rides: readonly RideCalendarRide[]): Map<string, DayTotal> {
  const byDay = new Map<string, DayTotal>();
  for (const r of rides) {
    const t = new Date(r.endedAt);
    const meters = Number(r.distanceMeters);
    if (!Number.isFinite(t.getTime()) || !(meters > 0)) continue;
    const key = rideCalendarDayKey(t);
    const cur = byDay.get(key) ?? { meters: 0, star: false };
    cur.meters += meters;
    if ((r.newRoadMeters ?? 0) >= RIDE_CALENDAR_STAR_MIN_METERS) cur.star = true;
    byDay.set(key, cur);
  }
  return byDay;
}

/** 소수 첫째 자리 km — 표시와 도장 판정이 같은 숫자를 보게 한다 */
function roundKm(meters: number): number {
  return Math.round(meters / 100) / 10;
}

export function buildRideCalendarMonth(rides: readonly RideCalendarRide[], now: Date): RideCalendarMonth {
  const year = now.getFullYear();
  const monthIndex = now.getMonth();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const byDay = dailyTotals(rides);
  const monthStart = new Date(year, monthIndex, 1);

  const windowStart = new Date(monthStart);
  windowStart.setDate(windowStart.getDate() - BASELINE_WINDOW_DAYS);
  const windowStartKey = rideCalendarDayKey(windowStart);
  const monthStartKey = rideCalendarDayKey(monthStart);
  let windowMeters = 0;
  let windowDays = 0;
  for (const [key, v] of byDay) {
    if (key >= windowStartKey && key < monthStartKey) {
      windowMeters += v.meters;
      windowDays += 1;
    }
  }

  const monthDays: { day: number; total: DayTotal | undefined }[] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    monthDays.push({ day, total: byDay.get(rideCalendarDayKey(new Date(year, monthIndex, day))) });
  }
  const firstRide = monthDays.find((d) => d.total);
  const baselineKm = windowDays > 0
    ? roundKm(windowMeters / windowDays)
    : firstRide?.total ? roundKm(firstRide.total.meters) : null;

  const today = now.getDate();
  // 월요일 시작: getDay() 0=일 → 6칸 앞, 1=월 → 0칸
  const lead = (monthStart.getDay() + 6) % 7;
  const cells: RideCalendarCell[] = [];
  for (let i = 0; i < lead; i++) cells.push({ day: null, km: 0, kind: null, star: false, today: false, future: false });
  let totalMeters = 0;
  let rideDays = 0;
  for (const { day, total } of monthDays) {
    const km = total ? roundKm(total.meters) : 0;
    if (total) {
      totalMeters += total.meters;
      rideDays += 1;
    }
    cells.push({
      day,
      km,
      kind: total ? rideCalendarStampKind(km, baselineKm) : null,
      star: Boolean(total?.star),
      today: day === today,
      future: day > today,
    });
  }
  while (cells.length % 7 !== 0) cells.push({ day: null, km: 0, kind: null, star: false, today: false, future: false });

  return { year, month: monthIndex + 1, baselineKm, totalKm: roundKm(totalMeters), rideDays, cells };
}

/** 표시용 km 한 자리 */
export function formatCalendarKm(km: number): string {
  return (Math.round(km * 10) / 10).toFixed(1);
}

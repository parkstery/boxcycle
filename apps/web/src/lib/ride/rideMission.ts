/**
 * 주행 미션(Chief 2026-12-19 「시안대로 진행」, 시안 https://claude.ai/artifact/YWARtg8wRnw3dREo7vW2GA).
 *
 * - 목표 = 경로 + **사용자가 고른 미션**(10-07 C1 개정). 시스템이 날마다 숙제를 내지 않는다.
 * - 1차 종류: 이번 주 5일 달리기 · 이번 주 거리 · 이번 달 거리 · 이번 달 새 도로. 종류마다 하나, 동시에 3개까지.
 * - 고른 미션은 그만둘 때까지 주·달마다 다시 시작한다. 기간 안에 목표를 넘으면 그 기간에 깃발 하나.
 * - 주는 월요일~일요일(달력 한 줄과 같다), 달은 1일~말일. 하루 = 기기 시간대 자정~자정.
 * - 세는 주행 = 달력 도장과 같은 기준(기록이 남는 주행, 센서 유무 무관). 기간 안의 주행은 고른 날 이전 것도 센다.
 * - 깃발은 미션을 그만둬도 남는다. 깃발이 꽂힌 날 = 목표를 넘긴 주행의 날.
 */
import type { RideCalendarRide } from "./rideCalendar";

export type RideMissionKind = "weekDays" | "weekKm" | "monthKm" | "monthNewRoad";

export type RideMission = {
  id: string;
  kind: RideMissionKind;
  /** weekDays 는 날 수(5), 나머지는 km */
  target: number;
  /** 고른 날 YYYY-MM-DD */
  startedDay: string;
};

export type RideMissionFlag = {
  missionId: string;
  kind: RideMissionKind;
  target: number;
  /** 기간 열쇠 — 주: 그 주 월요일 YYYY-MM-DD, 달: YYYY-MM */
  period: string;
  /** 깃발이 꽂힌 날 YYYY-MM-DD */
  day: string;
};

export type RideMissionState = { active: RideMission[]; flags: RideMissionFlag[] };

export const RIDE_MISSION_MAX_ACTIVE = 3;
export const RIDE_MISSION_WEEK_DAYS = 5;
/** 문서가 끝없이 커지지 않게 — 오래된 깃발부터 버린다(주 2개씩 4년 남짓) */
const RIDE_MISSION_MAX_FLAGS = 500;

export const RIDE_MISSION_KINDS: readonly RideMissionKind[] = ["weekDays", "weekKm", "monthKm", "monthNewRoad"];

export const EMPTY_RIDE_MISSIONS: RideMissionState = { active: [], flags: [] };

export function rideMissionDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function isWeekKind(kind: RideMissionKind): boolean {
  return kind === "weekDays" || kind === "weekKm";
}

/** 기간 [start, endExclusive) — 기기 시간대 */
export function rideMissionPeriod(kind: RideMissionKind, now: Date): { key: string; start: Date; endExclusive: Date } {
  if (isWeekKind(kind)) {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const endExclusive = new Date(start);
    endExclusive.setDate(endExclusive.getDate() + 7);
    return { key: rideMissionDayKey(start), start, endExclusive };
  }
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const key = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}`;
  return { key, start, endExclusive: new Date(now.getFullYear(), now.getMonth() + 1, 1) };
}

function ridesIn(rides: readonly RideCalendarRide[], start: Date, endExclusive: Date): RideCalendarRide[] {
  return rides.filter((r) => {
    const t = new Date(r.endedAt).getTime();
    return Number.isFinite(t) && t >= start.getTime() && t < endExclusive.getTime() && r.distanceMeters > 0;
  });
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function measure(kind: RideMissionKind, rides: readonly RideCalendarRide[]): number {
  if (kind === "weekDays") return new Set(rides.map((r) => rideMissionDayKey(new Date(r.endedAt)))).size;
  if (kind === "monthNewRoad") return round1(rides.reduce((s, r) => s + Math.max(0, r.newRoadMeters ?? 0), 0) / 1000);
  return round1(rides.reduce((s, r) => s + r.distanceMeters, 0) / 1000);
}

/** 이번 기간의 진행값(날 수 또는 km 한 자리) */
export function rideMissionProgress(kind: RideMissionKind, rides: readonly RideCalendarRide[], now: Date): number {
  const p = rideMissionPeriod(kind, now);
  return measure(kind, ridesIn(rides, p.start, p.endExclusive));
}

export function rideMissionTitle(m: Pick<RideMission, "kind" | "target">): string {
  switch (m.kind) {
    case "weekDays":
      return `이번 주 ${m.target}일 달리기`;
    case "weekKm":
      return `이번 주 ${m.target} km`;
    case "monthKm":
      return `이번 달 ${m.target} km`;
    case "monthNewRoad":
      return `이번 달 새 도로 ${m.target} km`;
  }
}

/** 마감 안내 — 주는 일요일, 달은 말일 */
export function rideMissionDeadlineLabel(kind: RideMissionKind, now: Date): string {
  if (isWeekKind(kind)) return "일요일 마감";
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return `${last.getMonth() + 1}월 ${last.getDate()}일 마감`;
}

/** 기간에 남은 날(오늘 포함) */
export function rideMissionDaysLeft(kind: RideMissionKind, now: Date): number {
  const p = rideMissionPeriod(kind, now);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((p.endExclusive.getTime() - today.getTime()) / 86_400_000);
}

export type RideMissionChoice = { kind: RideMissionKind; base: number | null; targets: [number, number, number] };

const DEFAULT_TARGETS: Record<Exclude<RideMissionKind, "weekDays">, [number, number, number]> = {
  weekKm: [20, 30, 50],
  monthKm: [60, 100, 150],
  monthNewRoad: [5, 10, 20],
};
const TARGET_STEP: Record<Exclude<RideMissionKind, "weekDays">, number> = { weekKm: 5, monthKm: 10, monthNewRoad: 5 };

/**
 * 고르기 추천 — 내 지난 기록의 평균에서(Chief 12-19 「본인 평균」). 주: 지난 4주(이번 주 제외), 달: 지난 3달.
 * 쉬움 ≈ 평균 85% · 추천 ≈ 115% · 도전 ≈ 150%, 단위에 맞춰 반올림. 기록이 없으면 정한 기본값.
 */
export function rideMissionChoice(kind: RideMissionKind, rides: readonly RideCalendarRide[], now: Date): RideMissionChoice {
  if (kind === "weekDays") return { kind, base: null, targets: [RIDE_MISSION_WEEK_DAYS, RIDE_MISSION_WEEK_DAYS, RIDE_MISSION_WEEK_DAYS] };
  const cur = rideMissionPeriod(kind, now);
  const periods: { start: Date; endExclusive: Date }[] = [];
  if (isWeekKind(kind)) {
    for (let i = 1; i <= 4; i++) {
      const start = new Date(cur.start);
      start.setDate(start.getDate() - 7 * i);
      const endExclusive = new Date(start);
      endExclusive.setDate(endExclusive.getDate() + 7);
      periods.push({ start, endExclusive });
    }
  } else {
    for (let i = 1; i <= 3; i++) {
      periods.push({
        start: new Date(cur.start.getFullYear(), cur.start.getMonth() - i, 1),
        endExclusive: new Date(cur.start.getFullYear(), cur.start.getMonth() - i + 1, 1),
      });
    }
  }
  const values = periods.map((p) => measure(kind, ridesIn(rides, p.start, p.endExclusive)));
  const sum = values.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) return { kind, base: null, targets: DEFAULT_TARGETS[kind] };
  const base = round1(sum / values.length);
  const step = TARGET_STEP[kind];
  const near = (v: number) => Math.max(step, Math.round(v / step) * step);
  const easy = near(base * 0.85);
  const rec = Math.max(easy + step, Math.ceil((base * 1.15) / step) * step);
  const hard = Math.max(rec + step, near(base * 1.5));
  return { kind, base, targets: [easy, rec, hard] };
}

/** 미션을 고를 수 있나 — 종류마다 하나, 동시에 3개까지 */
export function canStartRideMission(state: RideMissionState, kind: RideMissionKind): boolean {
  return state.active.length < RIDE_MISSION_MAX_ACTIVE && !state.active.some((m) => m.kind === kind);
}

export function startRideMission(state: RideMissionState, kind: RideMissionKind, target: number, now: Date, id: string): RideMissionState {
  if (!canStartRideMission(state, kind) || !(target > 0)) return state;
  return { ...state, active: [...state.active, { id, kind, target, startedDay: rideMissionDayKey(now) }] };
}

export function stopRideMission(state: RideMissionState, id: string): RideMissionState {
  return { ...state, active: state.active.filter((m) => m.id !== id) };
}

/** 이번 기간에 이미 깃발을 받았나 */
export function rideMissionFlagged(state: RideMissionState, mission: RideMission, now: Date): boolean {
  const period = rideMissionPeriod(mission.kind, now).key;
  return state.flags.some((f) => f.missionId === mission.id && f.period === period);
}

export type RideMissionStep = {
  mission: RideMission;
  title: string;
  before: number;
  after: number;
  /** 이 주행으로 이번 기간 목표를 처음 넘겼다 → 깃발 */
  doneNow: boolean;
  /** 이미 이번 기간 깃발을 받았다 */
  doneBefore: boolean;
};

/** 주행 하나 전후의 미션 진행 — 결과 카드를 닫은 뒤 달력 아래에 보인다 */
export function rideMissionSteps(
  state: RideMissionState,
  before: readonly RideCalendarRide[],
  after: readonly RideCalendarRide[],
  now: Date,
): RideMissionStep[] {
  return state.active.map((mission) => {
    const b = rideMissionProgress(mission.kind, before, now);
    const a = rideMissionProgress(mission.kind, after, now);
    const doneBefore = rideMissionFlagged(state, mission, now);
    return { mission, title: rideMissionTitle(mission), before: b, after: a, doneNow: !doneBefore && a >= mission.target, doneBefore };
  });
}

export function addRideMissionFlags(state: RideMissionState, steps: readonly RideMissionStep[], now: Date): RideMissionState {
  const fresh = steps.filter((s) => s.doneNow && !rideMissionFlagged(state, s.mission, now)).map((s) => ({
    missionId: s.mission.id,
    kind: s.mission.kind,
    target: s.mission.target,
    period: rideMissionPeriod(s.mission.kind, now).key,
    day: rideMissionDayKey(now),
  }));
  if (fresh.length === 0) return state;
  return { ...state, flags: [...state.flags, ...fresh].slice(-RIDE_MISSION_MAX_FLAGS) };
}

/** 달력 칸에 깃발을 꽂을 날(YYYY-MM-DD) */
export function rideMissionFlagDays(state: RideMissionState): Set<string> {
  return new Set(state.flags.map((f) => f.day));
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const PERIOD_RE = /^\d{4}-\d{2}(-\d{2})?$/;

function isKind(v: unknown): v is RideMissionKind {
  return typeof v === "string" && (RIDE_MISSION_KINDS as readonly string[]).includes(v);
}

/** 저장된 값 → 상태. 모양이 어긋난 항목은 버린다(다른 판 앱이 쓴 값이 화면을 깨지 않게). */
export function parseRideMissionState(raw: unknown): RideMissionState {
  if (!raw || typeof raw !== "object") return EMPTY_RIDE_MISSIONS;
  const o = raw as { active?: unknown; flags?: unknown };
  const active: RideMission[] = [];
  for (const m of Array.isArray(o.active) ? o.active : []) {
    const x = m as Partial<RideMission>;
    if (typeof x?.id !== "string" || !isKind(x.kind) || typeof x.target !== "number" || !(x.target > 0)) continue;
    if (typeof x.startedDay !== "string" || !DAY_RE.test(x.startedDay)) continue;
    if (active.some((a) => a.kind === x.kind) || active.length >= RIDE_MISSION_MAX_ACTIVE) continue;
    active.push({ id: x.id, kind: x.kind, target: x.target, startedDay: x.startedDay });
  }
  const flags: RideMissionFlag[] = [];
  for (const f of Array.isArray(o.flags) ? o.flags : []) {
    const x = f as Partial<RideMissionFlag>;
    if (typeof x?.missionId !== "string" || !isKind(x.kind) || typeof x.target !== "number") continue;
    if (typeof x.period !== "string" || !PERIOD_RE.test(x.period) || typeof x.day !== "string" || !DAY_RE.test(x.day)) continue;
    flags.push({ missionId: x.missionId, kind: x.kind, target: x.target, period: x.period, day: x.day });
  }
  return { active, flags: flags.slice(-RIDE_MISSION_MAX_FLAGS) };
}

export function serializeRideMissionState(state: RideMissionState): { v: 1; active: RideMission[]; flags: RideMissionFlag[] } {
  return { v: 1, active: state.active.map((m) => ({ ...m })), flags: state.flags.map((f) => ({ ...f })) };
}

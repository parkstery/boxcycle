import type { User } from "firebase/auth";
import { useEffect, useId, useMemo, useState } from "react";
import { loadRideSessionsWindow } from "../../hooks/useRideCalendarRides";
import type { RideMissionsApi } from "../../hooks/useRideMissions";
import { formatCalendarKm, type RideCalendarRide } from "../../lib/ride/rideCalendar";
import { toCalendarRides } from "../../lib/ride/rideCalendarResult";
import {
  canStartRideMission,
  rideMissionChoice,
  rideMissionDayKey,
  rideMissionDaysLeft,
  rideMissionDeadlineLabel,
  rideMissionFlagged,
  rideMissionPeriod,
  rideMissionProgress,
  rideMissionTitle,
  RIDE_MISSION_KINDS,
  RIDE_MISSION_MAX_ACTIVE,
  RIDE_MISSION_WEEK_DAYS,
  type RideMission,
  type RideMissionKind,
} from "../../lib/ride/rideMission";
import { useEscapeKeyClose } from "../ui/useEscapeKeyClose";
import { RideMissionFlagIcon } from "./RideCalendarBoard";
import "./RideMission.css";

const KIND_NAME: Record<RideMissionKind, string> = {
  weekDays: "이번 주 5일 달리기",
  weekKm: "이번 주 거리",
  monthKm: "이번 달 거리",
  monthNewRoad: "이번 달 새 도로",
};
const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"];

/** 추천에 지난 3달, 진행에 이번 달·이번 주가 들어가도록 — 3달 전 1일 ~ 다음 달 1일 */
function missionLoadRange(now: Date): { start: Date; endExclusive: Date } {
  const start = new Date(now.getFullYear(), now.getMonth() - 3, 1);
  const weekStart = rideMissionPeriod("weekKm", now).start;
  weekStart.setDate(weekStart.getDate() - 28);
  return { start: weekStart < start ? weekStart : start, endExclusive: new Date(now.getFullYear(), now.getMonth() + 1, 1) };
}

function useMissionRides(open: boolean, user: User | null, configured: boolean): RideCalendarRide[] | null {
  const [state, setState] = useState<{ key: string; rides: RideCalendarRide[] } | null>(null);
  const key = `${user?.uid ?? "-"}:${open ? "open" : "closed"}`;
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const { start, endExclusive } = missionLoadRange(new Date());
    void loadRideSessionsWindow(user, configured, start, endExclusive).then((data) => {
      if (!cancelled) setState({ key, rides: toCalendarRides(data.rows) });
    });
    return () => {
      cancelled = true;
    };
  }, [open, user, configured, key]);
  return open && state?.key === key ? state.rides : null;
}

function chooseDesc(kind: RideMissionKind, base: number | null): string {
  if (kind === "weekDays") return "월~일 7일 중 5일 · 쉬는 날 2일";
  if (base == null) return "기록이 적어 기본 추천";
  if (kind === "weekKm") return `지난 4주 평균 주 ${formatCalendarKm(base)} km`;
  if (kind === "monthKm") return `지난 3달 평균 달 ${formatCalendarKm(base)} km`;
  return `처음 달리는 길만 · 지난 3달 평균 ${formatCalendarKm(base)} km`;
}

function ActiveCard(props: { mission: RideMission; rides: RideCalendarRide[]; now: Date; flagged: boolean; onStop: () => void }) {
  const { mission, rides, now, flagged, onStop } = props;
  const value = rideMissionProgress(mission.kind, rides, now);
  const daysLeft = rideMissionDaysLeft(mission.kind, now);
  const isDays = mission.kind === "weekDays";
  const remain = Math.max(0, Math.round((mission.target - value) * 10) / 10);
  const note = flagged
    ? "이번 기간 완수 · 깃발 받음"
    : isDays
      ? `일요일까지 ${remain}일 더 · 남은 날 ${daysLeft}일`
      : `남은 ${formatCalendarKm(remain)} km · ${rideMissionDeadlineLabel(mission.kind, now)}`;
  const week = useMemo(() => {
    if (!isDays) return [];
    const start = rideMissionPeriod("weekDays", now).start;
    const ridden = new Set(rides.map((r) => rideMissionDayKey(new Date(r.endedAt))));
    const todayKey = rideMissionDayKey(now);
    return WEEKDAYS.map((label, i) => {
      const d = new Date(start);
      d.setDate(d.getDate() + i);
      const key = rideMissionDayKey(d);
      return { label, on: ridden.has(key), today: key === todayKey };
    });
  }, [isDays, rides, now]);
  return (
    <div className="ride-mission__card" data-kind={mission.kind} aria-label={`${rideMissionTitle(mission)} ${isDays ? value : formatCalendarKm(value)} / ${mission.target}`}>
      <div className="ride-mission__card-head">
        <span className="ride-mission__card-title">{rideMissionTitle(mission)}</span>
        {flagged ? <RideMissionFlagIcon size={16} /> : null}
        <span className="ride-mission__card-val">{isDays ? value : formatCalendarKm(value)}</span>
        <span className="ride-mission__card-of">/ {mission.target}{isDays ? "일" : " km"}</span>
      </div>
      {isDays ? (
        <div className="ride-mission__week" aria-hidden="true">
          {week.map((d) => (
            <span key={d.label} className="ride-mission__day">
              <i className={`${d.on ? "is-on" : ""}${d.today ? " is-today" : ""}`}>{d.on ? "✓" : ""}</i>
              {d.label}
            </span>
          ))}
        </div>
      ) : (
        <div className="ride-mission__bar" aria-hidden="true">
          <div style={{ width: `${Math.min(100, (value / mission.target) * 100)}%` }} />
        </div>
      )}
      <div className="ride-mission__card-foot">
        <span>{note}</span>
        <button type="button" className="ride-mission__stop" onClick={onStop}>그만두기</button>
      </div>
    </div>
  );
}

/**
 * 미션 창(시안 YWARtg8w 1번) — 「사용자 정보」의 「미션」에서 연다.
 * 왼쪽: 진행 중(이번 기간 진행·그만두기), 오른쪽: 새로 고르기(쉬움·추천·도전, 내 평균에서).
 */
export function RideMissionSheet(props: { open: boolean; user: User | null; configured: boolean; missions: RideMissionsApi; onClose: () => void }) {
  const { open, user, configured, missions, onClose } = props;
  const titleId = useId();
  const rides = useMissionRides(open, user, configured);
  const [picked, setPicked] = useState<Partial<Record<RideMissionKind, number>>>({});
  useEscapeKeyClose(open, onClose);
  const now = new Date();
  if (!open) return null;
  const { state } = missions;
  const full = state.active.length >= RIDE_MISSION_MAX_ACTIVE;
  return (
    <div className="ride-mission-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <button type="button" className="ride-mission-sheet__scrim" onClick={onClose} aria-label="미션 닫기" tabIndex={-1} />
      <div className="ride-mission">
        <div className="ride-mission__head">
          <h2 id={titleId} className="ride-mission__title">미션</h2>
          <span className="ride-mission__sub">내가 고른 목표만 셉니다 · {RIDE_MISSION_MAX_ACTIVE}개까지</span>
          <button type="button" className="ride-mission__close" onClick={onClose} aria-label="미션 닫기">
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        {rides == null ? (
          <p className="ride-mission__loading">주행 기록을 불러오는 중이에요</p>
        ) : (
          <div className="ride-mission__body">
            <section className="ride-mission__col ride-mission__col--active" aria-label="진행 중">
              <span className="ride-mission__section">진행 중 {state.active.length}</span>
              {state.active.length === 0 ? <p className="ride-mission__empty">아직 고른 미션이 없어요. 오른쪽에서 골라 보세요.</p> : null}
              {state.active.map((m) => (
                <ActiveCard key={m.id} mission={m} rides={rides} now={now} flagged={rideMissionFlagged(state, m, now)} onStop={() => missions.stop(m.id)} />
              ))}
              <p className="ride-mission__reward">
                <RideMissionFlagIcon size={17} />
                <span>완수하면 달력 그날 칸에 깃발 · 지금까지 <b data-testid="ride-mission-flag-count">{state.flags.length}</b></span>
              </p>
            </section>
            <section className="ride-mission__col ride-mission__col--choose" aria-label="새로 고르기">
              <span className="ride-mission__section">새로 고르기 · 추천은 내 지난 기록 평균에서</span>
              {RIDE_MISSION_KINDS.map((kind) => {
                const active = state.active.some((m) => m.kind === kind);
                const choice = rideMissionChoice(kind, rides, now);
                const idx = picked[kind] ?? 1;
                const target = choice.targets[idx];
                const canStart = canStartRideMission(state, kind);
                return (
                  <div key={kind} className={`ride-mission__row${kind === "monthNewRoad" ? " ride-mission__row--road" : ""}${active ? " is-active" : ""}`} data-kind={kind}>
                    <div className="ride-mission__row-text">
                      <span className="ride-mission__row-title">{KIND_NAME[kind]}</span>
                      <span className="ride-mission__row-desc">{chooseDesc(kind, choice.base)}</span>
                    </div>
                    {active ? (
                      <span className="ride-mission__row-state">진행 중</span>
                    ) : (
                      <>
                        {kind === "weekDays" ? null : (
                          <div className="ride-mission__chips" role="group" aria-label={`${KIND_NAME[kind]} 목표`}>
                            {choice.targets.map((v, i) => (
                              <button
                                key={i}
                                type="button"
                                className="ride-mission__chip"
                                aria-pressed={idx === i}
                                aria-label={`${v} km${i === 1 ? " 추천" : ""}`}
                                onClick={() => setPicked((p) => ({ ...p, [kind]: i }))}
                              >
                                <b>{v}</b>
                                <span>{i === 0 ? "쉬움" : i === 1 ? "추천" : "도전"}</span>
                              </button>
                            ))}
                          </div>
                        )}
                        <button
                          type="button"
                          className="ride-mission__go"
                          disabled={!canStart}
                          title={full ? `${RIDE_MISSION_MAX_ACTIVE}개까지 고를 수 있어요` : undefined}
                          aria-label={`${rideMissionTitle({ kind, target: kind === "weekDays" ? RIDE_MISSION_WEEK_DAYS : target })} 시작`}
                          onClick={() => missions.start(kind, kind === "weekDays" ? RIDE_MISSION_WEEK_DAYS : target)}
                        >
                          시작
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

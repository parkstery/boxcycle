import type { User } from "firebase/auth";
import { useCallback, useEffect, useState } from "react";
import { loadLocalRideCalendarSessions, loadRideCalendarSessions } from "../../hooks/useRideCalendarRides";
import type { RideCalendarMonth } from "../../lib/ride/rideCalendar";
import { rideMissionFlagDays, rideMissionSteps, type RideMissionState, type RideMissionStep } from "../../lib/ride/rideMission";
import { rideCalendarBeforeAfter } from "../../lib/ride/rideCalendarResult";
import type { RideEndResult } from "../../lib/ride/rideEndResult";
import { isDiscardableRideRecord } from "../../lib/ride/rideRecordPolicy";
import type { StoredRideSession } from "../../lib/ride/rideSessionsStorage";
import { RideCalendarCelebration } from "./RideCalendarCelebration";

/** 결과 카드를 닫은 뒤 기록이 아직 안 왔을 때 기다리는 최대 시간 — 넘으면 이 기기 기록만으로 그린다 */
const LOAD_WAIT_MS = 1500;

function calendarEligible(result: RideEndResult | null): result is RideEndResult {
  return Boolean(result && result.rideSaveStatus !== "n/a" && result.sessionDistanceMeters > 0
    && !isDiscardableRideRecord(result.sessionDistanceMeters, result.elapsedSec, result.intervalWorkouts));
}

/**
 * 결과 카드를 닫으면 주행 달력을 띄운다(Chief 2026-12-19 순서 변경: 결과 먼저 → 닫으면 달력).
 * 결과 카드가 떠 있는 동안 그 주행을 기억해 두고 기록을 미리 읽는다. 사용자가 카드를 닫은 주행
 * (`closedRecordId`)일 때만 한 번 띄운다 — 로그아웃·다음 주행 시작으로 결과가 지워질 때는 띄우지 않는다.
 * 기록이 남지 않는 짧은 주행(폐기)은 달력이 없다. 달력은 사용자가 닫을 때까지 머문다.
 */
export function RideCalendarStage(props: {
  result: RideEndResult | null;
  closedRecordId: string | null;
  user: User | null;
  configured: boolean;
  soundEnabled: boolean;
  /** 고른 미션 — 달력 아래 진행 줄, 목표를 넘기면 깃발(시안 YWARtg8w) */
  missions: RideMissionState;
  onMissionFlags: (steps: readonly RideMissionStep[], now: Date) => void;
}) {
  const { result, closedRecordId, user, configured, missions, onMissionFlags } = props;
  const [pending, setPending] = useState<RideEndResult | null>(null);
  const [loaded, setLoaded] = useState<{ recordId: string; rows: StoredRideSession[] } | null>(null);
  const [waitExpired, setWaitExpired] = useState<string | null>(null);
  const [seen, setSeen] = useState<{
    recordId: string;
    before: RideCalendarMonth;
    after: RideCalendarMonth;
    done: boolean;
    endedAt: Date;
    steps: RideMissionStep[];
    flagDays: ReadonlySet<string>;
    flagCount: number;
  } | null>(null);

  // 결과 카드의 주행을 기억한다 — 카드를 닫으면 result 는 null 이 된다.
  if (calendarEligible(result) && pending?.recordId !== result.recordId) setPending(result);

  const recordId = pending?.recordId ?? null;
  const endedAtIso = pending?.endedAtIso ?? null;
  useEffect(() => {
    if (!recordId || !endedAtIso) return;
    let cancelled = false;
    void loadRideCalendarSessions(user, configured, new Date(endedAtIso)).then((data) => {
      if (!cancelled) setLoaded({ recordId, rows: data.rows });
    });
    return () => {
      cancelled = true;
    };
  }, [recordId, endedAtIso, user, configured]);

  const due = pending != null && closedRecordId === recordId && result == null;
  const started = recordId != null && seen?.recordId === recordId;
  const haveRows = loaded?.recordId === recordId;
  const waiting = due && !started && !haveRows && waitExpired !== recordId;
  useEffect(() => {
    if (!waiting || !recordId) return;
    const t = window.setTimeout(() => setWaitExpired(recordId), LOAD_WAIT_MS);
    return () => window.clearTimeout(t);
  }, [waiting, recordId]);
  if (due && pending && recordId && !started && !waiting) {
    const rows = haveRows && loaded ? loaded.rows : loadLocalRideCalendarSessions(user, new Date(pending.endedAtIso));
    const ba = rideCalendarBeforeAfter(rows, pending);
    const endedAt = new Date(pending.endedAtIso);
    const steps = rideMissionSteps(missions, ba.beforeRides, ba.afterRides, endedAt);
    setSeen({
      recordId, before: ba.before, after: ba.after, done: false, endedAt, steps,
      flagDays: rideMissionFlagDays(missions),
      flagCount: missions.flags.length + steps.filter((s) => s.doneNow).length,
    });
  }
  // 깃발은 달력이 뜰 때 한 번 저장한다(렌더 중에 App 상태를 바꾸지 않게 effect 에서)
  const awardedFor = seen?.recordId ?? null;
  const awardSteps = seen?.steps;
  const awardAt = seen?.endedAt;
  useEffect(() => {
    if (awardedFor && awardSteps?.some((s) => s.doneNow) && awardAt) onMissionFlags(awardSteps, awardAt);
  }, [awardedFor, awardSteps, awardAt, onMissionFlags]);
  const finish = useCallback(() => {
    setSeen((s) => (s ? { ...s, done: true } : s));
  }, []);
  const playing = started && seen != null && !seen.done;

  return playing && seen ? (
    <RideCalendarCelebration
      key={seen.recordId}
      before={seen.before}
      after={seen.after}
      soundEnabled={props.soundEnabled}
      onClose={finish}
      missions={{ steps: seen.steps, flagDays: seen.flagDays, flagCount: seen.flagCount }}
    />
  ) : null;
}

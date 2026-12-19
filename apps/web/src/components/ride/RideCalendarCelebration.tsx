import { useEffect, useId, useState } from "react";
import { playCelebrationSound } from "../../lib/ride/celebrationSound";
import { formatCalendarKm, RIDE_CALENDAR_FX, type RideCalendarMonth } from "../../lib/ride/rideCalendar";
import type { RideMissionStep } from "../../lib/ride/rideMission";
import { useEscapeKeyClose } from "../ui/useEscapeKeyClose";
import { RideCalendarBoard } from "./RideCalendarBoard";
import { RideMissionStrip } from "./RideMissionStrip";

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * 결과 카드를 닫으면 이번 달 달력이 뜨고 오늘 칸에 도장이 찍힌다(Chief 2026-12-19 시안 A안, 같은 날 순서 변경).
 * 이번 달 거리는 이번 주행 전 → 후로 올라가고, 달린 날 수는 도장이 찍히는 순간 바뀐다.
 * 사용자가 닫을 때까지 머문다(✕·바깥 누르기·Esc). 소리는 「효과음」을 켰을 때만(12-18 Chief).
 * 고른 미션이 있으면 달력 아래 미션 줄이 이번 주행만큼 늘고, 목표를 넘기면 완수 띠와 오늘 칸 깃발(시안 YWARtg8w).
 */
export function RideCalendarCelebration(props: {
  before: RideCalendarMonth;
  after: RideCalendarMonth;
  soundEnabled: boolean;
  onClose: () => void;
  missions?: { steps: readonly RideMissionStep[]; flagDays: ReadonlySet<string>; flagCount: number };
}) {
  const { before, after, soundEnabled, onClose, missions } = props;
  const completes = Boolean(missions?.steps.some((s) => s.doneNow));
  const titleId = useId();
  const [withSound] = useState(soundEnabled);
  const [reduced] = useState(prefersReducedMotion);
  const [total, setTotal] = useState(() => (reduced ? after.totalKm : before.totalKm));
  const [stamped, setStamped] = useState(reduced);
  const [flagged, setFlagged] = useState(reduced);

  useEffect(() => {
    const stopSound = withSound ? playCelebrationSound("calendarStamp") : () => {};
    const timers: number[] = [];
    let raf = 0;
    if (!reduced) {
      timers.push(window.setTimeout(() => {
        setStamped(true);
        try {
          navigator.vibrate?.(40);
        } catch {
          /* 진동 미지원 */
        }
        const t0 = performance.now();
        const step = (now: number) => {
          const k = Math.min(1, (now - t0) / RIDE_CALENDAR_FX.countMs);
          const e = 1 - Math.pow(1 - k, 3);
          setTotal(before.totalKm + (after.totalKm - before.totalKm) * e);
          if (k < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      }, RIDE_CALENDAR_FX.stamp));
      if (completes) {
        timers.push(window.setTimeout(() => {
          setFlagged(true);
          try {
            navigator.vibrate?.([30, 40, 30]);
          } catch {
            /* 진동 미지원 */
          }
        }, RIDE_CALENDAR_FX.flag));
      }
    }
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      cancelAnimationFrame(raf);
      stopSound();
    };
  }, [withSound, reduced, before.totalKm, after.totalKm, completes]);
  useEscapeKeyClose(true, onClose);

  return (
    <div className="ride-cal-fx" role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid="ride-calendar-fx">
      <div className="ride-cal-fx__panel">
        <div className="ride-cal-fx__shake">
          <RideCalendarBoard
            month={after}
            totalLabel={formatCalendarKm(total)}
            rideDays={stamped ? after.rideDays : before.rideDays}
            stampToday
            titleId={titleId}
            onClose={onClose}
            flagDays={missions?.flagDays}
            plantToday={completes && flagged}
            footer={missions && missions.steps.length > 0 ? (
              <RideMissionStrip steps={missions.steps} grown={stamped} doneShown={flagged} flagCount={missions.flagCount} />
            ) : undefined}
          />
        </div>
      </div>
      <button type="button" className="ride-cal-fx__skip" onClick={onClose} aria-label="주행 달력 닫기" tabIndex={-1} />
    </div>
  );
}

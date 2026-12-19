import { useEffect, useId, useState } from "react";
import { playCelebrationSound } from "../../lib/ride/celebrationSound";
import { formatCalendarKm, RIDE_CALENDAR_FX, type RideCalendarMonth } from "../../lib/ride/rideCalendar";
import { useEscapeKeyClose } from "../ui/useEscapeKeyClose";
import { RideCalendarBoard } from "./RideCalendarBoard";

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * 결과 카드를 닫으면 이번 달 달력이 뜨고 오늘 칸에 도장이 찍힌다(Chief 2026-12-19 시안 A안, 같은 날 순서 변경).
 * 이번 달 거리는 이번 주행 전 → 후로 올라가고, 달린 날 수는 도장이 찍히는 순간 바뀐다.
 * 사용자가 닫을 때까지 머문다(✕·바깥 누르기·Esc). 소리는 「효과음」을 켰을 때만(12-18 Chief).
 */
export function RideCalendarCelebration(props: {
  before: RideCalendarMonth;
  after: RideCalendarMonth;
  soundEnabled: boolean;
  onClose: () => void;
}) {
  const { before, after, soundEnabled, onClose } = props;
  const titleId = useId();
  const [withSound] = useState(soundEnabled);
  const [reduced] = useState(prefersReducedMotion);
  const [total, setTotal] = useState(() => (reduced ? after.totalKm : before.totalKm));
  const [stamped, setStamped] = useState(reduced);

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
    }
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      cancelAnimationFrame(raf);
      stopSound();
    };
  }, [withSound, reduced, before.totalKm, after.totalKm]);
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
          />
        </div>
      </div>
      <button type="button" className="ride-cal-fx__skip" onClick={onClose} aria-label="주행 달력 닫기" tabIndex={-1} />
    </div>
  );
}

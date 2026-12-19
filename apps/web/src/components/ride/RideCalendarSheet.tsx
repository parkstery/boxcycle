import type { User } from "firebase/auth";
import { useId, useMemo } from "react";
import { useEscapeKeyClose } from "../ui/useEscapeKeyClose";
import { useRideCalendarSessions } from "../../hooks/useRideCalendarRides";
import { toCalendarRides } from "../../lib/ride/rideCalendarResult";
import { buildRideCalendarMonth } from "../../lib/ride/rideCalendar";
import { rideMissionFlagDays, type RideMissionState } from "../../lib/ride/rideMission";
import { RideCalendarBoard } from "./RideCalendarBoard";

/** 「사용자 정보」의 「주행 달력」 — 결과 카드 뒤에 떴던 것과 같은 판을 움직임 없이 연다(Chief 2026-12-19). Esc·바깥·✕로 닫는다. */
export function RideCalendarSheet(props: { open: boolean; user: User | null; configured: boolean; flags?: RideMissionState; onClose: () => void }) {
  const { open, user, configured, flags, onClose } = props;
  const flagDays = useMemo(() => (flags ? rideMissionFlagDays(flags) : undefined), [flags]);
  const titleId = useId();
  const data = useRideCalendarSessions({ open, user, configured });
  const month = useMemo(() => (data ? buildRideCalendarMonth(toCalendarRides(data.rows), new Date()) : null), [data]);
  useEscapeKeyClose(open, onClose);
  if (!open) return null;
  return (
    <div className="ride-cal-sheet" role="dialog" aria-modal="true" aria-labelledby={month ? titleId : undefined} aria-label={month ? undefined : "주행 달력"}>
      <button type="button" className="ride-cal-sheet__scrim" onClick={onClose} aria-label="주행 달력 닫기" tabIndex={-1} />
      <div className="ride-cal-sheet__panel">
        {month ? (
          <RideCalendarBoard month={month} titleId={titleId} onClose={onClose} flagDays={flagDays} />
        ) : (
          <p className="ride-cal-sheet__loading">주행 기록을 불러오는 중이에요</p>
        )}
      </div>
    </div>
  );
}

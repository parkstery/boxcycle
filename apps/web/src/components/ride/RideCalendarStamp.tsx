import type { RideCalendarStampKind } from "../../lib/ride/rideCalendar";

/** 주행 달력 도장(Chief 2026-12-19 시안): 스마일 · 땀 · 열정 불꽃(투지 표정). 장식이라 읽기 문구는 칸이 단다. */
export function RideCalendarStamp(props: { kind: RideCalendarStampKind; size: number; className?: string }) {
  const { kind, size, className } = props;
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false" data-stamp={kind}>
      {kind === "smile" ? (
        <>
          <circle cx="24" cy="24" r="20" fill="#fff" stroke="#2457d6" strokeWidth="3.5" />
          <circle cx="17" cy="20" r="2.6" fill="#2457d6" />
          <circle cx="31" cy="20" r="2.6" fill="#2457d6" />
          <path d="M15 27 Q24 36 33 27" fill="none" stroke="#2457d6" strokeWidth="3.5" strokeLinecap="round" />
        </>
      ) : kind === "sweat" ? (
        <>
          <circle cx="24" cy="24" r="20" fill="#2457d6" />
          <path d="M13 21 Q17 16 21 21 M27 21 Q31 16 35 21" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M15 27 Q24 38 33 27 Z" fill="#fff" />
          <path d="M39 4 C43 10 44 14 41 16.5 C38 18.5 34.5 16 36.5 11 Z" fill="#52C9FF" stroke="#fff" strokeWidth="1.6" />
        </>
      ) : (
        <>
          <path d="M24 2 C31 11 41 16 41 30 C41 40 33 46 24 46 C15 46 7 40 7 30 C7 22 12 18 15 11 C17 17 19 20 22 20 C21 13 22 8 24 2 Z" fill="#FF3DCE" />
          <circle cx="17.5" cy="28" r="3.6" fill="#fff" />
          <circle cx="30.5" cy="28" r="3.6" fill="#fff" />
          <circle cx="18.6" cy="28.6" r="1.8" fill="#121417" />
          <circle cx="29.4" cy="28.6" r="1.8" fill="#121417" />
          <path d="M17 34 L31 34 Q30 41 24 41 Q18 41 17 34 Z" fill="#fff" />
        </>
      )}
    </svg>
  );
}

/** 새 도로를 달린 날의 분홍 별 */
export function RideCalendarStar(props: { size: number; className?: string }) {
  return (
    <svg className={props.className} width={props.size} height={props.size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 1.5 L15 8.6 L22.6 9.2 L16.8 14.2 L18.6 21.6 L12 17.6 L5.4 21.6 L7.2 14.2 L1.4 9.2 L9 8.6 Z" fill="#FF3DCE" stroke="#fff" strokeWidth="1.4" />
    </svg>
  );
}

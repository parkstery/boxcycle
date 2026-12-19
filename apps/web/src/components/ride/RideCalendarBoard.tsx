import type { ReactNode } from "react";
import { formatCalendarKm, RIDE_CALENDAR_STAMP_NAME, type RideCalendarMonth } from "../../lib/ride/rideCalendar";
import { RideCalendarStamp, RideCalendarStar } from "./RideCalendarStamp";
import "./RideCalendar.css";

const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"];

/**
 * 주행 달력 판(시안 A안) — 왼쪽 요약판(이번 달 거리·달린 날·도장 기준·도장 뜻), 오른쪽 한 달 칸.
 * 주행 직후 팝업과 메뉴의 「주행 달력」이 같은 판을 쓴다.
 */
export function RideCalendarBoard(props: {
  month: RideCalendarMonth;
  /** 표시할 이번 달 거리(km 문자열) — 팝업은 올라가는 숫자를 준다 */
  totalLabel?: string;
  /** 표시할 달린 날 수 — 팝업은 도장이 찍히는 순간 바뀐다 */
  rideDays?: number;
  /** 오늘 칸 도장을 떨어뜨려 찍는다(주행 직후 팝업) */
  stampToday?: boolean;
  titleId?: string;
  onClose?: () => void;
  /** 미션 깃발이 꽂힌 날(YYYY-MM-DD) */
  flagDays?: ReadonlySet<string>;
  /** 오늘 칸 깃발을 꽂는 움직임(미션 완수 순간) */
  plantToday?: boolean;
  /** 판 아래 줄(주행 직후 미션 진행) — 있으면 칸을 조금 낮춰 폰 가로에 들어가게 한다 */
  footer?: ReactNode;
}) {
  const { month, stampToday, titleId, onClose, flagDays, plantToday, footer } = props;
  const dayKey = (day: number) => `${month.year}-${String(month.month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const total = props.totalLabel ?? formatCalendarKm(month.totalKm);
  const days = props.rideDays ?? month.rideDays;
  const board = (
    <div className={`ride-cal${footer ? " ride-cal--inner" : ""}`}>
      <div className="ride-cal__summary">
        <span className="ride-cal__label">{month.month}월 주행</span>
        <div className="ride-cal__total" data-testid="ride-calendar-total">
          <b>{total}</b>
          <span>km</span>
        </div>
        <div className="ride-cal__days" data-testid="ride-calendar-days">
          <b>{days}</b>
          <span>일 달림</span>
        </div>
        <p className="ride-cal__base">
          {month.baselineKm != null ? (
            <>
              도장 기준 {formatCalendarKm(month.baselineKm)} km
              <br />
              {month.month}월 1일에 고정
            </>
          ) : (
            <>첫 주행 거리가 도장 기준</>
          )}
        </p>
        <ul className="ride-cal__legend">
          <li>
            <RideCalendarStamp kind="smile" size={20} />
            기준 미만
          </li>
          <li>
            <RideCalendarStamp kind="sweat" size={20} />
            기준 이상
          </li>
          <li>
            <RideCalendarStamp kind="fire" size={20} />
            1.5배 이상
          </li>
        </ul>
      </div>
      <div className="ride-cal__main">
        <div className="ride-cal__head">
          <h2 id={titleId} className="ride-cal__title">
            {month.year}년 {month.month}월
          </h2>
          {onClose ? (
            <button type="button" className="ride-cal__close" onClick={onClose} aria-label="주행 달력 닫기" title="주행 달력 닫기">
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
              </svg>
            </button>
          ) : null}
        </div>
        <div className="ride-cal__week" aria-hidden="true">
          {WEEKDAYS.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        <ol className="ride-cal__grid">
          {month.cells.map((c, i) => {
            if (c.day == null) return <li key={`pad-${i}`} className="ride-cal__cell ride-cal__cell--pad" aria-hidden="true" />;
            const drop = stampToday && c.today;
            const flag = Boolean(flagDays?.has(dayKey(c.day)) || (plantToday && c.today));
            const label = `${month.month}월 ${c.day}일${c.kind ? ` ${formatCalendarKm(c.km)} km ${RIDE_CALENDAR_STAMP_NAME[c.kind]} 도장${c.star ? ", 새 도로" : ""}` : ""}${flag ? ", 미션 깃발" : ""}`;
            const rot = drop ? -8 : ((c.day * 37) % 17) - 8;
            return (
              <li
                key={c.day}
                className={`ride-cal__cell${c.today ? " ride-cal__cell--today" : ""}${c.future ? " ride-cal__cell--future" : ""}`}
                aria-label={label}
                data-day={c.day}
                data-stamp={c.kind ?? "none"}
                data-star={c.star ? "1" : "0"}
                data-flag={flag ? "1" : "0"}
              >
                <span className="ride-cal__date" aria-hidden="true">{c.day}</span>
                {drop ? <span className="ride-cal__ink" aria-hidden="true" /> : null}
                {c.kind ? (
                  <span className={`ride-cal__stamp${drop ? " ride-cal__stamp--drop" : ""}`} style={{ ["--rot" as string]: `${rot}deg` }}>
                    <RideCalendarStamp kind={c.kind} size={23} />
                  </span>
                ) : null}
                {c.star ? <RideCalendarStar size={12} className={`ride-cal__star${drop ? " ride-cal__star--pop" : ""}${flag ? " ride-cal__star--beside" : ""}`} /> : null}
                {flag ? <RideMissionFlagIcon size={13} className={`ride-cal__flag${plantToday && c.today ? " ride-cal__flag--plant" : ""}`} /> : null}
                {c.kind ? <span className="ride-cal__km" aria-hidden="true">{formatCalendarKm(c.km)}</span> : null}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
  return footer ? (
    <div className="ride-cal-box">
      {board}
      {footer}
    </div>
  ) : board;
}

/** 미션 깃발 — 파란 삼각기(Chief 12-19 「토큰보다 깃발」) */
export function RideMissionFlagIcon(props: { size: number; className?: string; color?: string }) {
  return (
    <svg className={props.className} width={props.size} height={props.size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 22V2" stroke="#121417" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M6 3H20L16.5 8L20 13H6Z" fill={props.color ?? "#2457d6"} />
    </svg>
  );
}

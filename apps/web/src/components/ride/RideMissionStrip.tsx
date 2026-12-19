import { formatCalendarKm } from "../../lib/ride/rideCalendar";
import type { RideMissionStep } from "../../lib/ride/rideMission";
import { RideMissionFlagIcon } from "./RideCalendarBoard";

function valueLabel(step: RideMissionStep, v: number): string {
  return step.mission.kind === "weekDays" ? String(v) : formatCalendarKm(v);
}

/**
 * 결과 카드를 닫은 뒤 달력 아래 미션 줄(시안 YWARtg8w 2번) — 이번 주행만큼 칸·막대가 늘고 「+6.2」.
 * 이 주행으로 목표를 넘긴 미션이 있으면 완수 띠(3번)로 바뀐다.
 */
export function RideMissionStrip(props: { steps: readonly RideMissionStep[]; grown: boolean; doneShown: boolean; flagCount: number }) {
  const { steps, grown, doneShown, flagCount } = props;
  const done = steps.find((s) => s.doneNow);
  if (doneShown && done) {
    return (
      <div className="ride-mission-done" role="status" data-testid="ride-mission-done">
        <RideMissionFlagIcon size={30} color="#fff" />
        <div className="ride-mission-done__text">
          <span className="ride-mission-done__label">미션 완수</span>
          <span className="ride-mission-done__title">{done.title}</span>
        </div>
        <span className="ride-mission-done__val">
          {valueLabel(done, done.after)}
          {done.mission.kind === "weekDays" ? "일" : " km"}
        </span>
        <span className="ride-mission-done__count">
          깃발
          <b>{flagCount}</b>
        </span>
      </div>
    );
  }
  return (
    <div className="ride-mission-strip" data-testid="ride-mission-strip">
      <span className="ride-mission-strip__label">미션</span>
      {steps.map((s) => {
        const v = grown ? s.after : s.before;
        const plus = Math.round((s.after - s.before) * 10) / 10;
        return (
          <div key={s.mission.id} className="ride-mission-strip__item" aria-label={`${s.title} ${valueLabel(s, s.after)} / ${s.mission.target}`}>
            <div className="ride-mission-strip__row">
              <span className="ride-mission-strip__title">{s.title}</span>
              {plus > 0 && s.mission.kind !== "weekDays" ? <span className="ride-mission-strip__plus">+{formatCalendarKm(plus)}</span> : null}
              <span className="ride-mission-strip__val">{valueLabel(s, v)}</span>
              <span className="ride-mission-strip__of">/ {s.mission.target}{s.mission.kind === "weekDays" ? "일" : ""}</span>
            </div>
            {s.mission.kind === "weekDays" ? (
              <div className="ride-mission-strip__segs" aria-hidden="true">
                {Array.from({ length: s.mission.target }, (_, i) => (
                  <span key={i} className={i < s.before ? "is-on" : grown && i < s.after ? "is-new" : undefined} />
                ))}
              </div>
            ) : (
              <div className="ride-mission-strip__bar" aria-hidden="true">
                <div className="ride-mission-strip__fill" style={{ width: `${Math.min(100, (v / s.mission.target) * 100)}%` }} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

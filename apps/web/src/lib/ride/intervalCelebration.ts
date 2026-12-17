import type { RideIntervalView } from "./rideInterval";

/**
 * 인터벌 성취 연출(Chief 2026-12-17 「인터벌 연출은 괜찮아 보인다. 구현해」).
 * 시안: https://claude.ai/artifact/YJzZMMm9L1fchXriCHJYRn (B. 인터벌 완주 · 라운드 완료)
 *
 * - `repeat` — 운동+회복 한 사이클을 마친 순간. 패널 도넛이 번쩍이고 「3/8회 완료」가 튄다(작게, 1초대).
 * - `complete` — 프로그램을 끝낸 순간. 화면 가운데 「인터벌 완주」 + 사실 한 줄 + 색종이(크게, 5초대).
 *
 * 두 view 를 비교하는 순수 함수다. 시간이 크게 건너뛴 경우(앱 복귀·새로고침 뒤 복원, 설정 변경)는
 * 연출하지 않는다 — 실제로 그 순간을 달린 사람에게만 축하한다.
 */
export type IntervalCelebration =
  | { kind: "repeat"; label: string }
  | { kind: "complete"; facts: string };

/** 한 화면 갱신 사이의 정상 간격 상한. 이보다 크게 뛰면 「그 순간을 달린」 게 아니다. */
const MAX_STEP_MS = 5_000;

function sameProgram(a: RideIntervalView, b: RideIntervalView): boolean {
  return a.totalSec === b.totalSec && a.totalRepeats === b.totalRepeats && a.totalRounds === b.totalRounds;
}

function isCycling(view: RideIntervalView): boolean {
  return view.phase === "work" || view.phase === "recovery";
}

function formatMinSec(totalSec: number): string {
  const sec = Math.max(0, Math.round(totalSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s}초`;
  return s === 0 ? `${m}분` : `${m}분 ${s}초`;
}

/** 완주 사실 한 줄 — 「20분 · 8회 · 고강도 합계 4분」. 모두 설정·진행에서 나온 사실이다(스토리 원칙 N1). */
export function intervalCompleteFacts(view: RideIntervalView): string {
  const repeats = view.totalRepeats * Math.max(1, view.totalRounds);
  const workSec = view.segments.reduce((sum, seg) => (seg.phase === "work" ? sum + seg.seconds : sum), 0);
  const parts = [formatMinSec(view.totalSec), `${repeats}회`];
  if (workSec > 0) parts.push(`고강도 합계 ${formatMinSec(workSec)}`);
  return parts.join(" · ");
}

export function detectIntervalCelebration(
  prev: RideIntervalView | null,
  next: RideIntervalView | null,
): IntervalCelebration | null {
  if (!prev || !next || !sameProgram(prev, next)) return null;
  const step = next.elapsedMs - prev.elapsedMs;
  if (step <= 0 || step > MAX_STEP_MS) return null;

  if (prev.phase !== "complete" && next.phase === "complete") {
    return { kind: "complete", facts: intervalCompleteFacts(next) };
  }
  if (!isCycling(prev)) return null;
  const cycleDone =
    (next.round === prev.round && next.repeat > prev.repeat) ||
    next.round > prev.round ||
    next.phase === "rest" ||
    next.phase === "cooldown";
  if (!cycleDone) return null;
  return { kind: "repeat", label: `${prev.repeat}/${prev.totalRepeats}회 완료` };
}

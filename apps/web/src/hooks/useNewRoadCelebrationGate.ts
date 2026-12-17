import { useCallback, useEffect, useState } from "react";
import type { LineStringGeometry } from "../lib/geo/geo";
import type { RideEndResult } from "../lib/ride/rideEndResult";
import { NEW_ROAD_FX_MIN_METERS } from "../lib/ride/newRoadCelebration";

export type NewRoadCelebrationView = {
  recordId: string;
  geometry: readonly LineStringGeometry[];
  newMeters: number;
  beforeTotalMeters: number | null;
};

/** 내 도로망 합계가 아직 도착하지 않았을 때 연출 시작을 기다리는 최대 시간 */
const TOTAL_WAIT_MS = 1500;

/**
 * 주행 결과 카드 앞에 새 도로 연출을 한 번 끼운다(Chief 2026-12-17).
 * - 주행 기록 하나당 한 번. 새 도로가 10 m 미만이면 연출 없이 바로 결과 카드.
 * - 수치는 종료 직후 손에 있는 HUD 스냅샷(낙관값)을 쓴다 — 서버 확정을 기다리면 순간이 식는다.
 * - 내 도로망 합계는 연출이 시작되는 순간의 요약값을 「이번 주행 전」으로 고정한다(서버 집계 전).
 *   요약이 아직 없으면 최대 1.5초 기다린다. 그래도 없으면 합계 줄 없이 연출한다.
 * - holding: 연출 대기·재생 중 — 결과 카드는 열어 두되 투명하게 둔다.
 */
export function useNewRoadCelebrationGate(input: {
  result: RideEndResult | null;
  ready: boolean;
  geometry: readonly LineStringGeometry[];
  totalMeters: number | null;
}): { view: NewRoadCelebrationView | null; holding: boolean; finish: () => void; beforeTotalMeters: number | null } {
  const { result, ready, geometry, totalMeters } = input;
  const [seen, setSeen] = useState<{ recordId: string; before: number | null; done: boolean } | null>(null);
  const [waitExpired, setWaitExpired] = useState<string | null>(null);
  const meters = result?.hudSnapshot?.newRoadMeters ?? 0;
  const recordId = result?.recordId ?? null;
  const eligible = Boolean(ready && recordId && meters >= NEW_ROAD_FX_MIN_METERS);
  const started = recordId != null && seen?.recordId === recordId;
  const waitingTotal = eligible && !started && totalMeters == null && waitExpired !== recordId;
  useEffect(() => {
    if (!waitingTotal || !recordId) return;
    const t = window.setTimeout(() => setWaitExpired(recordId), TOTAL_WAIT_MS);
    return () => window.clearTimeout(t);
  }, [waitingTotal, recordId]);
  if (eligible && recordId && !started && !waitingTotal) {
    setSeen({ recordId, before: totalMeters, done: false });
  }
  const finish = useCallback(() => {
    setSeen((s) => (s ? { ...s, done: true } : s));
  }, []);
  const playing = eligible && started && seen != null && !seen.done;
  const view = playing && recordId && seen
    ? { recordId, geometry, newMeters: meters, beforeTotalMeters: seen.before }
    : null;
  /** 결과 카드의 「내 도로망」 합계 기준(이번 주행 전) — 연출이 끝난 뒤에도 같은 기록이면 유지 */
  const beforeTotalMeters = started && seen ? seen.before : null;
  return { view, holding: waitingTotal || playing, finish, beforeTotalMeters };
}

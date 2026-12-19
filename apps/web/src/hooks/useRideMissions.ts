import type { User } from "firebase/auth";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  readRideMissionsLocal,
  subscribeRideMissionsCloud,
  writeRideMissionsCloud,
  writeRideMissionsLocal,
} from "../lib/ride/repo/rideMissionCloud";
import {
  addRideMissionFlags,
  startRideMission,
  stopRideMission,
  type RideMissionKind,
  type RideMissionState,
  type RideMissionStep,
} from "../lib/ride/rideMission";

export type RideMissionsApi = {
  state: RideMissionState;
  start: (kind: RideMissionKind, target: number) => void;
  stop: (id: string) => void;
  /** 주행 하나로 목표를 넘긴 미션에 깃발을 준다(결과 카드를 닫은 뒤 달력이 뜰 때) */
  award: (steps: readonly RideMissionStep[], now: Date) => void;
};

/**
 * 주행 미션 상태 — 서버(userPrivate.rideMissions)가 진실, 이 기기 사본은 즉시 표시용.
 * 서버에 아직 미션이 없고 이 기기에만 있으면 한 번 올린다(서버 연결 전 고른 미션).
 */
export function useRideMissions(user: User | null, configured: boolean): RideMissionsApi {
  const uid = user?.uid ?? null;
  const [held, setHeld] = useState<{ uid: string | null; state: RideMissionState }>(() => ({ uid, state: readRideMissionsLocal(uid) }));
  const state = held.uid === uid ? held.state : readRideMissionsLocal(uid);
  if (held.uid !== uid) setHeld({ uid, state });
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    if (!configured || !uid) return;
    return subscribeRideMissionsCloud(uid, (cloud) => {
      if (cloud == null) {
        const local = stateRef.current;
        if (local.active.length > 0 || local.flags.length > 0) void writeRideMissionsCloud(uid, local).catch(() => {});
        return;
      }
      writeRideMissionsLocal(uid, cloud);
      setHeld({ uid, state: cloud });
    }, () => {});
  }, [configured, uid]);

  const commit = useCallback((next: RideMissionState) => {
    if (next === stateRef.current) return;
    stateRef.current = next;
    setHeld({ uid, state: next });
    writeRideMissionsLocal(uid, next);
    if (configured && uid) void writeRideMissionsCloud(uid, next).catch(() => {});
  }, [configured, uid]);

  const start = useCallback((kind: RideMissionKind, target: number) => {
    const now = new Date();
    commit(startRideMission(stateRef.current, kind, target, now, `m${now.getTime().toString(36)}`));
  }, [commit]);
  const stop = useCallback((id: string) => commit(stopRideMission(stateRef.current, id)), [commit]);
  const award = useCallback((steps: readonly RideMissionStep[], now: Date) => {
    commit(addRideMissionFlags(stateRef.current, steps, now));
  }, [commit]);

  return { state, start, stop, award };
}

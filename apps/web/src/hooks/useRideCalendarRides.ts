import type { User } from "firebase/auth";
import { useEffect, useState } from "react";
import { loadRideSessionsInRangeFromFirestore } from "../lib/ride/repo/firestoreRides";
import { rideCalendarLoadRange } from "../lib/ride/rideCalendar";
import { isDiscardableRideRecord } from "../lib/ride/rideRecordPolicy";
import {
  loadRideSessions,
  mergeRecentRideSessions,
  rideSessionsVisibleTo,
  type StoredRideSession,
} from "../lib/ride/rideSessionsStorage";

/** 달력에 쓰는 기록(서버 + 이 기기). 서버가 실패하면 이 기기 기록만으로 그린다. */
export type RideCalendarSessions = { rows: StoredRideSession[]; fromServer: boolean };

const MERGE_LIMIT = 1000;

function localRows(uid: string | null, start: Date, endExclusive: Date): StoredRideSession[] {
  const all = loadRideSessions();
  const mine = uid ? rideSessionsVisibleTo(all, uid) : all.filter((r) => !r.ownerUid);
  return mine.filter((r) => {
    const t = new Date(r.endedAt).getTime();
    return Number.isFinite(t) && t >= start.getTime() && t < endExclusive.getTime();
  });
}

/** 서버를 기다리지 않고 이 기기 기록만으로 — 서버가 늦을 때의 대체 */
export function loadLocalRideCalendarSessions(user: User | null, now: Date): StoredRideSession[] {
  const { start, endExclusive } = rideCalendarLoadRange(now);
  return localRows(user?.uid ?? null, start, endExclusive)
    .filter((r) => !isDiscardableRideRecord(r.distanceMeters, r.elapsedSec, r.intervalWorkouts));
}

/**
 * 달력 한 달치 + 기준 거리용 지난 30일 기록을 한 번 읽는다(`userId`+`endedAt` 색인, 주행 통계와 같은 질의).
 * 주행 직후에는 서버 쓰기가 아직 끝나지 않았을 수 있어 이 기기 기록과 합친다.
 */
export async function loadRideCalendarSessions(user: User | null, configured: boolean, now: Date): Promise<RideCalendarSessions> {
  const { start, endExclusive } = rideCalendarLoadRange(now);
  return loadRideSessionsWindow(user, configured, start, endExclusive);
}

/** 기간 하나의 기록(서버 + 이 기기, 폐기 주행 제외) — 달력·미션 창이 같은 질의를 쓴다 */
export async function loadRideSessionsWindow(user: User | null, configured: boolean, start: Date, endExclusive: Date): Promise<RideCalendarSessions> {
  const uid = user?.uid ?? null;
  const local = localRows(uid, start, endExclusive);
  let server: StoredRideSession[] = [];
  let fromServer = false;
  if (configured && uid) {
    try {
      server = await loadRideSessionsInRangeFromFirestore(uid, start, endExclusive);
      fromServer = true;
    } catch {
      server = [];
    }
  }
  const rows = mergeRecentRideSessions(server, local, MERGE_LIMIT)
    .filter((r) => !isDiscardableRideRecord(r.distanceMeters, r.elapsedSec, r.intervalWorkouts));
  return { rows, fromServer };
}

/** 메뉴의 「주행 달력」 — 열 때마다 한 번 읽는다. */
export function useRideCalendarSessions(input: { open: boolean; user: User | null; configured: boolean }): RideCalendarSessions | null {
  const { open, user, configured } = input;
  const [state, setState] = useState<{ key: string; data: RideCalendarSessions } | null>(null);
  const key = `${user?.uid ?? "-"}:${open ? "open" : "closed"}`;
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void loadRideCalendarSessions(user, configured, new Date()).then((data) => {
      if (!cancelled) setState({ key, data });
    });
    return () => {
      cancelled = true;
    };
  }, [open, user, configured, key]);
  return open && state?.key === key ? state.data : null;
}

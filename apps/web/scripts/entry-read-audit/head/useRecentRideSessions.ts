import type { User } from "firebase/auth";
import { useCallback, useEffect, useState } from "react";
import {
  backfillRideSessionsToFirestore,
  loadRecentRideSessionsFromFirestore,
} from "../../../src/lib/ride/repo/firestoreRides";
import {
  loadRideSessions,
  mergeRecentRideSessions,
  rideSessionsToBackfill,
  rideSessionsVisibleTo,
  saveRideSessions,
  type StoredRideSession,
} from "../../../src/lib/ride/rideSessionsStorage";
import type { RouteProfile } from "../../../src/services/mapboxDirections";

export type UseRecentRideSessionsOptions = {
  configured: boolean;
  user: User | null;
  trailId: string;
  profile: RouteProfile;
};

/**
 * 최근 주행 세션 목록(로컬 + 로그인 시 Firestore 동기·백필).
 */
export function useRecentRideSessions(options: UseRecentRideSessionsOptions) {
  const { configured, user, trailId, profile } = options;

  const [recentSessions, setRecentSessions] = useState<StoredRideSession[]>(() => loadRideSessions());
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  // 첫 지도는 현재 계정의 서버 기록 병합이 끝난 뒤 목적지를 결정한다.
  const recentSessionsLoading = Boolean(configured && user && loadedUserId !== user.uid);

  const [prevUser, setPrevUser] = useState(user);
  if (user !== prevUser) {
    setPrevUser(user);
    if (!user) {
      setRecentSessions([]);
      setLoadedUserId(null);
    }
  }

  const reloadRecentSessionsFromLocalStorage = useCallback(() => {
    setRecentSessions(loadRideSessions());
  }, []);

  useEffect(() => {
    if (!user || !configured) return;
    let cancelled = false;
    const ownRows = (rows: StoredRideSession[]) => rows.map((r) => ({ ...r, ownerUid: user.uid }));
    void loadRecentRideSessionsFromFirestore(user.uid, 50)
      .then(async (rows) => {
        if (cancelled) return;
        if (rows.length > 0) {
          // 서버 응답이 로컬보다 한 세대 뒤일 수 있다(주행 종료 직후 Firestore 쓰기는
          // fire-and-forget). 덮어쓰지 않고 최신 우선으로 합친다 — 결함 ⑦.
          const merged = mergeRecentRideSessions(ownRows(rows), rideSessionsVisibleTo(loadRideSessions(), user.uid));
          saveRideSessions(merged, user);
          setRecentSessions(merged);
          return;
        }
        const localRows = rideSessionsVisibleTo(loadRideSessions(), user.uid);
        const toBackfill = rideSessionsToBackfill(localRows, user.uid);
        if (toBackfill.length > 0) {
          try {
            await backfillRideSessionsToFirestore({
              userId: user.uid,
              trailId,
              profile,
              sessions: toBackfill,
            });
            const synced = await loadRecentRideSessionsFromFirestore(user.uid, 50);
            if (!cancelled && synced.length > 0) {
              const merged = mergeRecentRideSessions(ownRows(synced), rideSessionsVisibleTo(loadRideSessions(), user.uid));
              saveRideSessions(merged, user);
              setRecentSessions(merged);
              return;
            }
          } catch {
            // 백필 실패 시 로컬 데이터를 유지한다.
          }
        }
        if (!cancelled) setRecentSessions(localRows);
      })
      .catch(() => {
        if (!cancelled) {
          setRecentSessions(loadRideSessions());
        }
      })
      .finally(() => {
        if (!cancelled) setLoadedUserId(user.uid);
      });
    return () => {
      cancelled = true;
    };
  }, [configured, user, trailId, profile]);

  return {
    recentSessions,
    recentSessionsLoading,
    setRecentSessions,
    reloadRecentSessionsFromLocalStorage,
  };
}

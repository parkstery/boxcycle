import type { User } from "firebase/auth";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  backfillRideSessionsToFirestore,
  loadRecentRideSessionsFromFirestore,
  loadRecentRideSessionsShared,
} from "../lib/ride/repo/firestoreRides";
import {
  loadRideSessions,
  mergeRecentRideSessions,
  rideSessionsToBackfill,
  rideSessionsVisibleTo,
  saveRideSessions,
  type StoredRideSession,
} from "../lib/ride/rideSessionsStorage";
import type { RouteProfile } from "../services/mapboxDirections";

export type UseRecentRideSessionsOptions = {
  configured: boolean;
  user: User | null;
  trailId: string;
  profile: RouteProfile;
};

/**
 * 최근 주행 세션 목록(로컬 + 로그인 시 Firestore 동기·백필).
 *
 * 조회 effect 의 deps 는 `[configured, uid]` 다 — **user 객체·trailId·profile 이 아니다.**
 *
 * 왜 (2026-11-30 · 07-entry-read-task B) —
 * `rides` 50건 조회는 접속 시 한 번이면 충분한데, 옛 deps 는 `trailId`·`profile` 을
 * 포함했다. 둘은 **백필(쓰기) 전용 값**이라 경로를 하나 불러오거나 Trail 에 합류할 때마다
 * 같은 계정·같은 조건의 `rides` 조회가 다시 서버를 친다(접속 봉우리).
 * `user` 객체도 dep 에 둘 필요가 없다 — 조회 대상은 uid 다.
 */
const ENTRY_RECENT_RIDES_LIMIT = 10;
const FULL_RECENT_RIDES_LIMIT = 50;

export function useRecentRideSessions(options: UseRecentRideSessionsOptions) {
  const { configured, user, trailId, profile } = options;
  const uid = user?.uid ?? null;

  const [recentSessions, setRecentSessions] = useState<StoredRideSession[]>(() => loadRideSessions());
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  // 첫 지도는 현재 계정의 서버 기록 병합이 끝난 뒤 목적지를 결정한다.
  const recentSessionsLoading = Boolean(configured && user && loadedUserId !== uid);

  const [prevUser, setPrevUser] = useState(user);
  if (user !== prevUser) {
    setPrevUser(user);
    if (!user) {
      setRecentSessions([]);
      setLoadedUserId(null);
    }
  }

  /**
   * 조회 effect 를 다시 돌리지 않으면서도 **최신 값**을 읽기 위한 ref.
   *
   * deps 를 uid 로 좁힌 만큼 trailId·profile 은 dep 이 아니다. 그런데 백필(쓰기)은
   * 최신 trailId·profile 을 써야 한다 → ref 로 읽는다(읽는 시점의 값이 곧 최신값).
   */
  const latestRef = useRef({ user, trailId, profile });
  useLayoutEffect(() => {
    latestRef.current = { user, trailId, profile };
  }, [user, trailId, profile]);

  const reloadRecentSessionsFromLocalStorage = useCallback(() => {
    setRecentSessions(loadRideSessions());
  }, []);

  useEffect(() => {
    if (!uid || !configured) return;
    let cancelled = false;
    const ownRows = (rows: StoredRideSession[]) => rows.map((r) => ({ ...r, ownerUid: uid }));
    // 2026-11-30: 접속 때는 최근 10건만(지난 위치·이어달리기 판정용). 50건 목록은 기록 화면을 열 때 채운다.
    void loadRecentRideSessionsShared(uid, ENTRY_RECENT_RIDES_LIMIT)
      .then(async (rows) => {
        if (cancelled) return;
        if (rows.length > 0) {
          // 서버 응답이 로컬보다 한 세대 뒤일 수 있다(주행 종료 직후 Firestore 쓰기는
          // fire-and-forget). 덮어쓰지 않고 최신 우선으로 합친다 — 결함 ⑦.
          const merged = mergeRecentRideSessions(ownRows(rows), rideSessionsVisibleTo(loadRideSessions(), uid));
          saveRideSessions(merged, latestRef.current.user);
          setRecentSessions(merged);
          return;
        }
        const localRows = rideSessionsVisibleTo(loadRideSessions(), uid);
        const toBackfill = rideSessionsToBackfill(localRows, uid);
        if (toBackfill.length > 0) {
          try {
            const latest = latestRef.current;
            await backfillRideSessionsToFirestore({
              userId: uid,
              trailId: latest.trailId,
              profile: latest.profile,
              sessions: toBackfill,
            });
            // 백필은 서버 상태를 바꿨으므로 **새로** 읽는다(위 in-flight 결과는 재사용하지 않는다).
            const synced = await loadRecentRideSessionsFromFirestore(uid, 50);
            if (!cancelled && synced.length > 0) {
              const merged = mergeRecentRideSessions(ownRows(synced), rideSessionsVisibleTo(loadRideSessions(), uid));
              saveRideSessions(merged, latest.user);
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
        if (!cancelled) setLoadedUserId(uid);
      });
    return () => {
      cancelled = true;
    };
  }, [configured, uid]);

  /** 기록 화면 첫 열기 — 계정당 1회 50건을 읽어 합친다(접속 read 절감의 대가로 미룬 몫). */
  const fullHistoryLoadedForRef = useRef<string | null>(null);
  const loadFullRecentHistory = useCallback(() => {
    if (!uid || !configured || fullHistoryLoadedForRef.current === uid) return;
    fullHistoryLoadedForRef.current = uid;
    void loadRecentRideSessionsShared(uid, FULL_RECENT_RIDES_LIMIT)
      .then((rows) => {
        if (rows.length === 0 || latestRef.current.user?.uid !== uid) return;
        const merged = mergeRecentRideSessions(
          rows.map((r) => ({ ...r, ownerUid: uid })),
          rideSessionsVisibleTo(loadRideSessions(), uid),
        );
        saveRideSessions(merged, latestRef.current.user);
        setRecentSessions(merged);
      })
      .catch(() => {
        fullHistoryLoadedForRef.current = null;
      });
  }, [configured, uid]);

  return {
    recentSessions,
    recentSessionsLoading,
    loadFullRecentHistory,
    setRecentSessions,
    reloadRecentSessionsFromLocalStorage,
  };
}

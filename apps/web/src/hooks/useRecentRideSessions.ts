import type { User } from "firebase/auth";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  loadRecentRideSessionsShared,
} from "../lib/ride/repo/firestoreRides";
import {
  loadRideSessions,
  mergeRecentRideSessions,
  rideSessionsVisibleTo,
  saveRideSessions,
  type StoredRideSession,
} from "../lib/ride/rideSessionsStorage";

export type UseRecentRideSessionsOptions = {
  configured: boolean;
  user: User | null;
};

/** 최근 주행 세션 목록 — 서버와 이 기기의 기록을 합친다. */
const ENTRY_RECENT_RIDES_LIMIT = 10;
const FULL_RECENT_RIDES_LIMIT = 50;

export function useRecentRideSessions(options: UseRecentRideSessionsOptions) {
  const { configured, user } = options;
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

  const latestRef = useRef({ user });
  useLayoutEffect(() => {
    latestRef.current = { user };
  }, [user]);

  const reloadRecentSessionsFromLocalStorage = useCallback(() => {
    setRecentSessions(loadRideSessions());
  }, []);

  useEffect(() => {
    if (!uid || !configured) return;
    let cancelled = false;
    const ownRows = (rows: StoredRideSession[]) => rows.map((r) => ({ ...r, ownerUid: uid }));
    // 2026-11-30: 접속 때는 최근 10건만(지난 위치·이어달리기 판정용). 50건 목록은 기록 화면을 열 때 채운다.
    void loadRecentRideSessionsShared(uid, ENTRY_RECENT_RIDES_LIMIT)
      .then((rows) => {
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

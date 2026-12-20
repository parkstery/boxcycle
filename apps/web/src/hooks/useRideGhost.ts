import type { User } from "firebase/auth";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MutableRefObject, type RefObject } from "react";
import { alignGhostRun, rideGhostKey, type GhostRun, type GhostTrack } from "../lib/ride/ghost/ghostTrack";
import { loadLatestRideGhost, type RideGhostForSave } from "../lib/ride/repo/rideGhostCloud";
import type { RideSessionStatus } from "./useVirtualRideSession";

type Options = {
  user: User | null;
  configured: boolean;
  rideStatus: RideSessionStatus;
  /** 주행마다 바뀌는 rides 문서 id — 지난 주행의 고스트가 새 주행에 남지 않게 묶는다 */
  activeRideId: string | null;
  routeDistanceMeters: number;
  loadedSavedRouteIdRef: MutableRefObject<string | null>;
  publicationIdRef: RefObject<string | null>;
  startOffsetMetersRef: MutableRefObject<number>;
  takeGhostTrack: () => GhostTrack | null;
  /** 저장 경로의 `lastRideId` — 경로를 저장하기 전에 달린 주행은 키 없이 저장돼 있다 */
  savedRouteLastRideId: (savedRouteId: string) => string | null;
};

/**
 * 고스트 — 주행이 시작되면 같은 경로(저장 경로·공개 코스)의 바로 지난 주행 기록을 불러와
 * 내 출발 지점에 맞춘다. 끝나면 이번 주행 기록을 같은 키로 넘긴다(키가 없으면 기록만).
 */
export function useRideGhost(options: Options): {
  run: GhostRun | null;
  takeRideGhost: () => RideGhostForSave | null;
} {
  const { user, configured, rideStatus, activeRideId, routeDistanceMeters, takeGhostTrack } = options;
  const { loadedSavedRouteIdRef, publicationIdRef, startOffsetMetersRef } = options;
  const lastRideIdRef = useRef(options.savedRouteLastRideId);
  useLayoutEffect(() => {
    lastRideIdRef.current = options.savedRouteLastRideId;
  });
  const [loaded, setLoaded] = useState<{ rideId: string; run: GhostRun } | null>(null);
  const sessionRef = useRef<{ rideId: string; key: string | null } | null>(null);
  const running = rideStatus !== "idle";
  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!running || !activeRideId || !uid) return;
    const savedRouteId = loadedSavedRouteIdRef.current;
    const key = rideGhostKey(savedRouteId, publicationIdRef.current);
    sessionRef.current = { rideId: activeRideId, key };
    if (!key || !configured) return;
    const startM = startOffsetMetersRef.current;
    const fallbackRideId = savedRouteId && key.startsWith("r:") ? lastRideIdRef.current(savedRouteId) : null;
    let alive = true;
    loadLatestRideGhost(uid, key, routeDistanceMeters, { fallbackRideId, usable: (t) => alignGhostRun(t, startM) != null })
      .then((track) => {
        const run = track ? alignGhostRun(track, startM) : null;
        if (alive && run) setLoaded({ rideId: activeRideId, run });
      })
      .catch(() => {
        /* 색인 준비 전·오프라인 — 고스트 없이 달린다 */
      });
    return () => {
      alive = false;
    };
  }, [running, activeRideId, uid, configured, routeDistanceMeters, loadedSavedRouteIdRef, publicationIdRef, startOffsetMetersRef]);

  const takeRideGhost = useCallback((): RideGhostForSave | null => {
    // 시작 때 키가 없던 주행(저장 전 경로)도 기록은 남긴다 — 결과 카드에서 저장하면 키가 붙는다
    const key = sessionRef.current?.key ?? rideGhostKey(loadedSavedRouteIdRef.current, publicationIdRef.current);
    const track = takeGhostTrack();
    return track ? { key, track } : null;
  }, [takeGhostTrack, loadedSavedRouteIdRef, publicationIdRef]);

  const run = running && loaded && loaded.rideId === activeRideId ? loaded.run : null;
  return { run, takeRideGhost };
}

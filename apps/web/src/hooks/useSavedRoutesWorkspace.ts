import type { User } from "firebase/auth";
import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { assertCanPersistAppData, canPersistAppData } from "../lib/storage/clientPersistencePolicy";
import {
  deleteSavedRouteFromFirestore,
  loadSavedRoutesFromFirestoreShared,
  migrateLocalRoutesToFirestore,
  promoteSavedRouteInFirestore,
  renameSavedRouteInFirestore,
  saveRouteToFirestore,
  updateSavedRouteProgressInFirestore,
  type SavedRoute,
} from "../lib/route/repo/firestoreSavedRoutes";
import type { LineStringGeometry, LngLat } from "../lib/geo/geo";
import { MAX_ROUTE_WAYPOINTS } from "../lib/geo/routeWaypoints";
import { resolveAdhocSaveServerAction } from "../lib/route/adhocSaveAsUserRoutePolicy";
import { rideGhostKey } from "../lib/ride/ghost/ghostTrack";
import { adoptUnkeyedRideGhost } from "../lib/ride/repo/rideGhostCloud";
import { lockRouteWorkspaceDuringRide } from "../lib/route/routeWorkspaceLock";
import {
  clearSavedRoutesLocal,
  deleteSavedRouteFromLocal,
  exportLocalRoutesForMigration,
  loadSavedRoutesFromLocal,
  renameSavedRouteInLocal,
} from "../lib/route/repo/savedRoutesLocal";
import { formatDuration, type RouteProfile } from "../services/mapboxDirections";
import type { PublishedRouteLink } from "../lib/route/routePublicationResolve";
import type { RideSessionStatus } from "./useVirtualRideSession";

export type LastEndedAdhocState = {
  distanceMeters: number;
  durationSec: number;
  geometry: LineStringGeometry;
  startLngLat: LngLat;
  endLngLat: LngLat;
  waypoints: LngLat[];
  profile: RouteProfile;
  rideId: string | null;
  /** 종료 시점 `progressToSave`(0..1) — 새 계산 금지 */
  progressRatio: number;
  /** 종료 시점 `rideCompletedRoute`(≥98%) */
  completedRoute: boolean;
};

export type UseSavedRoutesWorkspaceOptions = {
  configured: boolean;
  user: User | null;
  rideStatus: RideSessionStatus;
  routeGeometry: LineStringGeometry | null;
  startLngLat: LngLat | null;
  endLngLat: LngLat | null;
  routeWaypoints: LngLat[];
  profile: RouteProfile;
  routeDistanceMeters: number;
  routeDurationSec: number;
  setRouteSummary: Dispatch<SetStateAction<string>>;
  setStartLngLat: Dispatch<SetStateAction<LngLat | null>>;
  setEndLngLat: Dispatch<SetStateAction<LngLat | null>>;
  setRouteWaypoints: Dispatch<SetStateAction<LngLat[]>>;
  setProfile: Dispatch<SetStateAction<RouteProfile>>;
  setRouteGeometry: Dispatch<SetStateAction<LineStringGeometry | null>>;
  setRouteDistanceMeters: Dispatch<SetStateAction<number>>;
  setRouteDurationSec: Dispatch<SetStateAction<number>>;
  resetRide: () => void;
  setActiveOfficialCourseId: Dispatch<SetStateAction<string | null>>;
  setPlaceSearchMarkerLngLat: Dispatch<SetStateAction<LngLat | null>>;
  /** 내 경로 로드 시 퍼블릭 출판과 동일 routeId면 courseId 연동 */
  resolvePublishedLinkForSavedRouteRef?: MutableRefObject<
    ((route: SavedRoute) => Promise<PublishedRouteLink | null>) | null
  >;
  /** 저장 경로 로드 직후 호출 — 주행 입구 마킹·이어 달리기 재개 후보 세팅용 */
  onSavedRouteRideEntry?: (route: SavedRoute) => void;
};

/**
 * 저장 경로 목록(Firestore/로컬), 로드·마이그레이션·TTL 백필, CRUD, 지도에 올린 저장 경로 ref, ad-hoc 저장 컨텍스트.
 */
export function useSavedRoutesWorkspace(options: UseSavedRoutesWorkspaceOptions) {
  const {
    configured,
    user,
    rideStatus,
    routeGeometry,
    startLngLat,
    endLngLat,
    routeWaypoints,
    profile,
    routeDistanceMeters,
    routeDurationSec,
    setRouteSummary,
    setStartLngLat,
    setEndLngLat,
    setRouteWaypoints,
    setProfile,
    setRouteGeometry,
    setRouteDistanceMeters,
    setRouteDurationSec,
    resetRide,
    setActiveOfficialCourseId,
    setPlaceSearchMarkerLngLat,
    resolvePublishedLinkForSavedRouteRef,
    onSavedRouteRideEntry,
  } = options;

  const [savedRoutes, setSavedRoutes] = useState<SavedRoute[]>([]);
  const [savedRoutesLoading, setSavedRoutesLoading] = useState(false);
  /**
   * 첫 로드가 끝났는가 — 「다음 주행」 후보 해석의 전제(§3.1).
   * `savedRoutesLoading` 은 effect 가 돌기 전엔 false 라, 그 짧은 창에서 빈 목록으로
   * 후보를 잘못 해석(재개 가능한 Route 를 놓치고 「새 경로」로 표시)할 수 있다.
   */
  const [savedRoutesLoaded, setSavedRoutesLoaded] = useState(false);
  const loadedSavedRouteIdRef = useRef<string | null>(null);
  const loadedSavedRouteNameRef = useRef<string | null>(null);
  /**
   * 로드 시점의 저장 진행률(0..1) — 종료 시 진행률 저장의 max(기존, 신규) 기준(§9.5.5 단위7).
   * "처음부터 다시" 주행을 중간 종료해도 최대 도달점을 잃지 않게 한다.
   */
  const loadedSavedRouteProgressRef = useRef(0);
  const [lastEndedWasAdhoc, setLastEndedWasAdhoc] = useState<LastEndedAdhocState | null>(null);
  /** 로드·백필 apply 가드 — 로그아웃 렌더 직후 effect cleanup 전 경합 방지 */
  const activeSavedRoutesUidRef = useRef<string | null>(user?.uid ?? null);
  /**
   * 마이그레이션(쓰기)에 쓰는 현재 user 객체 — 조회 effect 의 dep 에서는 뺀다.
   *
   * 왜 (2026-11-30 · 07-entry-read-task B) —
   * 조회 대상은 uid 다. `user` **객체**를 dep 에 두면 같은 계정인데도 객체가 새로
   * 만들어질 때마다 `savedRoutes` 50건 조회가 다시 서버를 친다.
   */
  const currentUserRef = useRef(user);

  const uid = user?.uid ?? null;

  /**
   * uid 기준 in-flight 공유 — 같은 계정의 **동시** 조회는 서버를 한 번만 친다.
   *
   * 끝난 요청은 지운다 — 「저장·삭제 뒤의 갱신」이 막히면 안 된다.
   */
  const clearLoadedRouteAndAdhoc = useCallback(() => {
    loadedSavedRouteIdRef.current = null;
    loadedSavedRouteNameRef.current = null;
    loadedSavedRouteProgressRef.current = 0;
    setLastEndedWasAdhoc(null);
  }, []);

  // 로그아웃 시 목록 비움 — effect 대신 이전 user 비교(set-state-in-effect 회피).
  const [prevUser, setPrevUser] = useState(user);
  if (user !== prevUser) {
    setPrevUser(user);
    if (!user) setSavedRoutes([]);
  }

  // 렌더 직후·passive effect 전에 uid 가드 동기화(로드 apply 경합 방지).
  useLayoutEffect(() => {
    activeSavedRoutesUidRef.current = user?.uid ?? null;
    currentUserRef.current = user;
  }, [user]);

  useEffect(() => {
    if (!configured || !uid) {
      return;
    }
    let cancelled = false;
    const stillActive = () => !cancelled && activeSavedRoutesUidRef.current === uid;
    void (async () => {
      setSavedRoutesLoading(true);
      try {
        const authUser = currentUserRef.current;
        const localPending = exportLocalRoutesForMigration();
        console.info(
          `[savedRoutes] 마이그레이션·로드 시작 uid=${uid} isAnonymous=${authUser?.isAnonymous} 로컬보류=${localPending.length}건`,
        );
        if (localPending.length > 0 && authUser) {
          await migrateLocalRoutesToFirestore({
            userId: uid,
            authUser,
            routes: localPending.map((r) => ({ ...r, userId: uid })),
          });
          clearSavedRoutesLocal();
        }
        const rows = await loadSavedRoutesFromFirestoreShared(uid);
        if (stillActive()) setSavedRoutes(rows);
      } catch (e) {
        console.error("[savedRoutes] 로드/마이그레이션 실패 → localStorage 폴백", e);
        if (stillActive()) setSavedRoutes(loadSavedRoutesFromLocal());
      } finally {
        if (stillActive()) {
          setSavedRoutesLoading(false);
          setSavedRoutesLoaded(true);
        }
      }
      // 2026-11-30: 접속 시 expiresAt 일회성 백필(최대 500건 검사) 제거.
      //   05-13 도입 이관 작업이며 이후 저장분은 생성 시 expiresAt 을 갖는다. 플래그가 기기별이라
      //   새 브라우저·Guest 접속마다 다시 읽어 접속 read 봉우리를 키웠다. 남은 옛 문서는 TTL 미적용(보존)일 뿐 손실 없음.
    })();
    return () => {
      cancelled = true;
    };
  }, [configured, uid]);

  const handleSaveCurrentRoute = useCallback(
    async (name: string, confirmUpdate = false) => {
      if (!routeGeometry || routeGeometry.coordinates.length < 2) {
        throw new Error("저장할 경로가 없습니다. 경로 생성 후 다시 시도하세요.");
      }
      if (!startLngLat || !endLngLat) {
        throw new Error("출발지·도착지가 설정되지 않았습니다.");
      }
      const baseInput = {
        name,
        profile,
        startLngLat,
        endLngLat,
        waypoints: routeWaypoints.slice(0, MAX_ROUTE_WAYPOINTS),
        geometry: routeGeometry,
        distanceMeters: routeDistanceMeters,
        durationSec: routeDurationSec,
      };
      assertCanPersistAppData(user);
      const uid = user!.uid;
      if (!configured) {
        throw new Error("Firebase 설정이 필요합니다.");
      }
      const saved = await saveRouteToFirestore({ ...baseInput, userId: uid, confirmUpdate }, user!);
      // 갱신(중복)이면 목록에 새 항목을 추가하지 않고 기존 항목을 최신 데이터로 교체한다.
      setSavedRoutes((prev) =>
        saved.deduped
          ? prev.map((r) => (r.id === saved.id ? { ...r, ...saved } : r))
          : [saved, ...prev],
      );
      loadedSavedRouteIdRef.current = saved.id;
      loadedSavedRouteNameRef.current = saved.name;
      loadedSavedRouteProgressRef.current = saved.lastProgressRatio ?? 0;
      setRouteSummary(
        saved.deduped
          ? "이미 저장된 경로입니다 — 기존 항목의 주행 기록을 갱신했어요."
          : "내 경로에 저장했습니다.",
      );
      setLastEndedWasAdhoc(null);
    },
    [
      configured,
      user,
      routeGeometry,
      startLngLat,
      endLngLat,
      routeWaypoints,
      profile,
      routeDistanceMeters,
      routeDurationSec,
      setRouteSummary,
      setSavedRoutes,
    ],
  );

  const handleSaveAdhocAsUserRoute = useCallback(
    async (name: string, confirmUpdate = false): Promise<SavedRoute> => {
      if (!lastEndedWasAdhoc) {
        throw new Error("저장 대상 경로 정보가 없습니다.");
      }
      const base = {
        name,
        profile: lastEndedWasAdhoc.profile,
        startLngLat: lastEndedWasAdhoc.startLngLat,
        endLngLat: lastEndedWasAdhoc.endLngLat,
        waypoints: lastEndedWasAdhoc.waypoints,
        geometry: lastEndedWasAdhoc.geometry,
        distanceMeters: lastEndedWasAdhoc.distanceMeters,
        durationSec: lastEndedWasAdhoc.durationSec,
        confirmUpdate,
      };
      const rideId = lastEndedWasAdhoc.rideId;
      const intent = {
        completedRoute: lastEndedWasAdhoc.completedRoute,
        progressRatio: lastEndedWasAdhoc.progressRatio,
      };
      const serverAction = resolveAdhocSaveServerAction(intent);
      assertCanPersistAppData(user);
      const uid = user!.uid;
      if (!configured) {
        throw new Error("Firebase 설정이 필요합니다.");
      }
      const saved = await saveRouteToFirestore({ ...base, userId: uid }, user!);
      const ghostKey = rideGhostKey(saved.id, null);
      if (rideId && ghostKey) adoptUnkeyedRideGhost(uid, rideId, ghostKey, saved.distanceMeters);
      // rideId null: 진행률·promote 는 기록하되 lastRideId 는 "" 로 전달(promote 와 동일).
      // updateSavedRouteProgress 가 shouldWrite 일 때만 lastRideId 를 덮는다.
      const rideIdForWrite = rideId ?? "";
      const nowIso = new Date().toISOString();
      let applied: SavedRoute = saved;
      if (serverAction.action === "promote") {
        let promotedOnServer = false;
        try {
          await promoteSavedRouteInFirestore({
            userId: uid,
            routeId: saved.id,
            rideId: rideIdForWrite,
          });
          promotedOnServer = true;
        } catch {
          /* 격상 실패 시 로컬 completed=1 로 표시하지 않음 */
        }
        if (promotedOnServer) {
          applied = {
            ...saved,
            completed: 1,
            completedAtIso: nowIso,
            expiresAtIso: null,
            lastRideId: rideId ?? null,
            lastProgressRatio: 1,
            updatedAtIso: nowIso,
          };
        }
      } else {
        try {
          const server = await updateSavedRouteProgressInFirestore({
            userId: uid,
            routeId: saved.id,
            rideId: rideIdForWrite,
            progressRatio: serverAction.progressRatio,
          });
          // 서버 반환값 기준(§5 패턴) — 기존 완주·더 높은 진행률은 transaction 이 유지
          const prevRatio = saved.lastProgressRatio ?? 0;
          applied = {
            ...saved,
            completed: server.completed,
            lastProgressRatio: server.progressRatio,
            lastRideId:
              server.completed === 1
                ? (saved.lastRideId ?? rideId)
                : server.progressRatio > prevRatio
                  ? (rideId ?? saved.lastRideId)
                  : saved.lastRideId,
            updatedAtIso: nowIso,
            ...(server.completed === 1
              ? {
                  completedAtIso: saved.completedAtIso ?? nowIso,
                  expiresAtIso: null,
                }
              : {}),
          };
        } catch {
          /* 진행률 기록 실패 시 save 결과만 목록에 반영 */
        }
      }
      setSavedRoutes((prev) =>
        saved.deduped
          ? prev.map((r) => (r.id === applied.id ? { ...r, ...applied } : r))
          : [applied, ...prev],
      );
      const incompletePct = Math.round(
        Math.max(0, Math.min(1, applied.lastProgressRatio ?? 0)) * 100,
      );
      const incompleteSummary = `내 경로에 저장했습니다 — 미완주 ${incompletePct}%, 다음에 이어 달릴 수 있어요.`;
      setRouteSummary(
        applied.completed === 1
          ? saved.deduped
            ? "이미 저장된 경로입니다 — 기존 항목의 주행 기록을 갱신했어요."
            : "내 경로에 저장했습니다."
          : incompleteSummary,
      );
      setLastEndedWasAdhoc(null);
      return applied;
    },
    [configured, user, lastEndedWasAdhoc, setRouteSummary, setSavedRoutes],
  );

  const handleLoadSavedRoute = useCallback(
    (route: SavedRoute) => {
      if (lockRouteWorkspaceDuringRide(rideStatus !== "idle")) {
        setRouteSummary("주행 중에는 경로를 바꿀 수 없습니다. 세션 종료 후 다시 시도하세요.");
        return;
      }
      setStartLngLat(route.startLngLat);
      setEndLngLat(route.endLngLat);
      setRouteWaypoints(route.waypoints ?? []);
      setProfile(route.profile);
      setRouteGeometry(route.geometry);
      setRouteDistanceMeters(route.distanceMeters);
      setRouteDurationSec(route.durationSec);
      resetRide();
      loadedSavedRouteIdRef.current = route.id;
      loadedSavedRouteNameRef.current = route.name;
      // 미완주 경로의 저장 진행률 — 재개 오프셋·max(기존,신규) 저장의 기준값
      loadedSavedRouteProgressRef.current =
        route.completed !== 1 && Number.isFinite(route.lastProgressRatio)
          ? Math.max(0, Math.min(1, route.lastProgressRatio))
          : 0;
      setLastEndedWasAdhoc(null);
      setActiveOfficialCourseId(null);
      onSavedRouteRideEntry?.(route);
      setPlaceSearchMarkerLngLat(null);
      const summaryBase = `「${route.name}」 불러옴 · 거리 ${(route.distanceMeters / 1000).toFixed(2)} km / 예상 ${formatDuration(route.durationSec)}`;
      setRouteSummary(summaryBase);
      const resolveLink = resolvePublishedLinkForSavedRouteRef?.current;
      if (resolveLink) {
        void resolveLink(route).then((link) => {
          if (!link) return;
          setActiveOfficialCourseId(link.publicationId);
          setRouteSummary(
            `${summaryBase} · 퍼블릭 「${link.publicTitle}」과 동일 경로(주행·활동 집계 연동)`,
          );
        });
      }
    },
    [
      rideStatus,
      resetRide,
      setRouteSummary,
      setStartLngLat,
      setEndLngLat,
      setRouteWaypoints,
      setProfile,
      setRouteGeometry,
      setRouteDistanceMeters,
      setRouteDurationSec,
      setActiveOfficialCourseId,
      setPlaceSearchMarkerLngLat,
      resolvePublishedLinkForSavedRouteRef,
      onSavedRouteRideEntry,
    ],
  );

  const handleRenameSavedRoute = useCallback(
    async (route: SavedRoute, newName: string) => {
      const isFirestore = !route.id.startsWith("local-");
      let name: string;
      if (isFirestore) {
        if (!configured || !user) {
          throw new Error("이 경로를 수정하려면 로그인이 필요합니다.");
        }
        name = await renameSavedRouteInFirestore(user.uid, route.id, newName);
      } else if (!canPersistAppData(user)) {
        throw new Error("이 경로를 수정하려면 로그인이 필요합니다.");
      } else {
        name = renameSavedRouteInLocal(route.id, newName);
      }
      setSavedRoutes((prev) =>
        prev.map((r) =>
          r.id === route.id ? { ...r, name, updatedAtIso: new Date().toISOString() } : r,
        ),
      );
      if (loadedSavedRouteIdRef.current === route.id) {
        loadedSavedRouteNameRef.current = name;
      }
    },
    [configured, user],
  );

  const handleDeleteSavedRoute = useCallback(
    async (route: SavedRoute) => {
      const isFirestore = !route.id.startsWith("local-");
      if (isFirestore) {
        if (!configured || !user) {
          throw new Error("이 경로를 삭제하려면 로그인이 필요합니다.");
        }
        await deleteSavedRouteFromFirestore(route.id);
      } else if (!canPersistAppData(user)) {
        throw new Error("이 경로를 삭제하려면 로그인이 필요합니다.");
      } else {
        deleteSavedRouteFromLocal(route.id);
      }
      setSavedRoutes((prev) => prev.filter((r) => r.id !== route.id));
      if (loadedSavedRouteIdRef.current === route.id) {
        loadedSavedRouteIdRef.current = null;
        loadedSavedRouteNameRef.current = null;
        loadedSavedRouteProgressRef.current = 0;
        setLastEndedWasAdhoc(null);
      }
    },
    [configured, user],
  );

  return {
    savedRoutes,
    setSavedRoutes,
    savedRoutesLoading,
    savedRoutesLoaded,
    loadedSavedRouteIdRef,
    loadedSavedRouteNameRef,
    loadedSavedRouteProgressRef,
    lastEndedWasAdhoc,
    setLastEndedWasAdhoc,
    clearLoadedRouteAndAdhoc,
    handleSaveCurrentRoute,
    handleSaveAdhocAsUserRoute,
    handleLoadSavedRoute,
    handleRenameSavedRoute,
    handleDeleteSavedRoute,
  };
}

import { useCallback, useEffect, useRef, useState } from "react";
import type { LineStringGeometry, LngLat } from "../lib/geo/geo";
import { getPointOnRouteByDistance, lineStringLengthMeters } from "../lib/geo/geo";
import { projectRideDistToFramePerfMs } from "../lib/ride/frameDistProject";
import { rideDistanceAlongRoute } from "../lib/ride/liveLocationSnapshot";
import { stepRideSpeedKmh } from "../lib/ride/rideSpeedRamp";
import { setBackgroundSafeInterval } from "../lib/ride/backgroundSafeInterval";
import { registerPeerSyncDistanceSamplers } from "../lib/peerMotion/peerSyncDistanceSamplers";
import {
  createGhostTrackRecorder,
  finishGhostTrack,
  noteGhostTrack,
  type GhostTrack,
} from "../lib/ride/ghost/ghostTrack";
import {
  advanceSelfDisplayRenderTimeMs,
  companionDisplayDelayMs,
  isDisplayRenderCatchingUp,
  resetCommonDisplayClock,
  sampleSelfDisplayDistM,
  resetSelfDisplayBuffer,
} from "../lib/peerMotion";

export type RideSessionStatus = "idle" | "running" | "paused";

type UseVirtualRideSessionOptions = {
  /** 목표 속도(km/h). BLE·슬라이더 등 입력 수단은 알지 않는다 — 램핑해 적용 속도를 만든다. */
  targetSpeedKmh: number;
  routeGeometry: LineStringGeometry | null;
  routeDistanceMeters: number;
};

export type RideMetricsUi = {
  virtualDistanceMeters: number;
  accumulatedMs: number;
  liveLngLat: LngLat | null;
  appliedSpeedKmh: number;
};

const METRICS_UI_MS = 200;
/** 화면이 가려졌을 때 주행 한 걸음 간격 — 송신 스로틀(200ms)보다 촘촘하지 않아도 된다 */
const RIDE_BACKGROUND_STEP_MS = 250;

export function useVirtualRideSession(options: UseVirtualRideSessionOptions) {
  const [status, setStatus] = useState<RideSessionStatus>("idle");
  const [metricsUi, setMetricsUi] = useState<RideMetricsUi>({
    virtualDistanceMeters: 0,
    accumulatedMs: 0,
    liveLngLat: null,
    appliedSpeedKmh: 0,
  });

  const statusRef = useRef(status);
  const speedRef = useRef(options.targetSpeedKmh);
  const appliedSpeedRef = useRef(0);
  const routeGeometryRef = useRef(options.routeGeometry);
  const routeDistanceRef = useRef(options.routeDistanceMeters);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    speedRef.current = options.targetSpeedKmh;
  }, [options.targetSpeedKmh]);

  const virtualDistanceRef = useRef(0);
  /**
   * 이어 달리기(§9.5.5 단위7) — 이번 세션의 경로상 시작 오프셋(m).
   * virtualDistance 는 「경로상 위치(누적)」, 이번 세션 실주행은 virtualDistance − startOffset.
   * 운동 인정·Claim 페이로드 분리는 종료 측(useRideEndAndPersistence)이 이 값을 읽어 수행한다.
   */
  const startOffsetMetersRef = useRef(0);
  const accumulatedMsRef = useRef(0);
  /** 고스트 기록 — 50 m 마다 지난 주행 초 */
  const ghostRecorderRef = useRef(createGhostTrackRecorder(0));
  const lastAnimTsRef = useRef<number | null>(null);
  const lastUiTsRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    routeGeometryRef.current = options.routeGeometry;
    routeDistanceRef.current = options.routeDistanceMeters;
  }, [options.routeGeometry, options.routeDistanceMeters]);

  /** rAF마다 setState 금지 — METRICS_UI_MS 간격으로만 React 상태 갱신 (무한 렌더 방지) */
  const flushUi = useCallback((ts: number, live: LngLat | null, forceFull: boolean) => {
    const shouldFlush =
      forceFull ||
      lastUiTsRef.current == null ||
      ts - lastUiTsRef.current >= METRICS_UI_MS;
    if (!shouldFlush) return;
    lastUiTsRef.current = ts;
    setMetricsUi({
      virtualDistanceMeters: virtualDistanceRef.current,
      accumulatedMs: accumulatedMsRef.current,
      liveLngLat: live,
      appliedSpeedKmh: appliedSpeedRef.current,
    });
  }, []);

  useEffect(() => {
    if (status !== "running") {
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastAnimTsRef.current = null;
      lastUiTsRef.current = null;
      appliedSpeedRef.current = 0;
      return;
    }

    /** 목적지 도달로 멈췄으면 rAF·배경 박자 어느 쪽도 더 진행하지 않는다 */
    let ended = false;

    /** 한 걸음 — 계속 달리면 true. rAF(보일 때)와 배경 박자(가려졌을 때)가 함께 쓴다. */
    const step = (ts: number): boolean => {
      if (ended || statusRef.current !== "running") return false;

      if (lastAnimTsRef.current == null) {
        lastAnimTsRef.current = ts;
        lastUiTsRef.current = ts;
      }

      const deltaMs = Math.max(0, ts - lastAnimTsRef.current);
      lastAnimTsRef.current = ts;

      appliedSpeedRef.current = stepRideSpeedKmh(appliedSpeedRef.current, speedRef.current, deltaMs);
      const virtualSpeedMetersPerSec = (appliedSpeedRef.current * 1000) / 3600;
      accumulatedMsRef.current += deltaMs;
      virtualDistanceRef.current += virtualSpeedMetersPerSec * (deltaMs / 1000);
      noteGhostTrack(
        ghostRecorderRef.current,
        accumulatedMsRef.current,
        routeDistanceRef.current > 0
          ? Math.min(virtualDistanceRef.current, routeDistanceRef.current)
          : virtualDistanceRef.current,
      );

      const geom = routeGeometryRef.current;
      const routeLen = routeDistanceRef.current;
      const geoLen = geom ? lineStringLengthMeters(geom) : 0;

      /**
       * 목적지 도달: 거리 캡 + 최종 flush 후 RAF 정지(다음 프레임 예약 안 함).
       * 상태(running) 전환은 호출 측(App.tsx)에서 메트릭 변화 useEffect로 마무리한다.
       */
      const capDist = rideDistanceAlongRoute(virtualDistanceRef.current, routeLen, geoLen);
      if (routeLen > 0 && virtualDistanceRef.current >= routeLen) {
        virtualDistanceRef.current = routeLen;
        const liveAtEnd = geom ? getPointOnRouteByDistance(geom, capDist) : null;
        flushUi(ts, liveAtEnd, true);
        ended = true;
        return false;
      }

      const forceFull =
        lastUiTsRef.current == null || ts - lastUiTsRef.current >= METRICS_UI_MS;
      // UI용 좌표는200ms 공개 시점에만 필요하다. 거리·속도 적분은 매 프레임 유지한다.
      if (forceFull) {
        const live = geom ? getPointOnRouteByDistance(geom, capDist) : null;
        flushUi(ts, live, true);
      }
      return true;
    };

    const loop = (ts: number) => {
      if (!step(ts)) {
        rafRef.current = null;
        return;
      }
      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    /*
     * 화면이 가려지면 rAF 가 멈춰 주행이 **실제로** 멈췄다 — 동행 화면에서 뒤로 밀리다가,
     * 다시 보이는 첫 프레임에 가려진 시간이 한꺼번에 더해져 앞으로 튀었다(2026-10-08 Chief).
     * 가려진 동안은 배경 박자로 같은 걸음을 잇는다. 보일 때는 rAF 만 쓴다(이중 전진 없음).
     */
    const stopBackgroundStep = setBackgroundSafeInterval(() => {
      if (typeof document === "undefined" || document.visibilityState !== "hidden") return;
      step(performance.now());
    }, RIDE_BACKGROUND_STEP_MS);
    return () => {
      stopBackgroundStep();
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      lastAnimTsRef.current = null;
      lastUiTsRef.current = null;
    };
  }, [status, flushUi]);

  /**
   * 거리 리셋. `startOffsetMeters` 를 주면 이어 달리기 — 경로상 offset 지점에서 시작한다.
   * 위치·도착판정·completionRatio(누적)는 시드된 virtualDistance 로 그대로 작동.
   */
  const resetDistances = useCallback((startOffsetMeters = 0) => {
    const offset = Math.max(0, startOffsetMeters);
    startOffsetMetersRef.current = offset;
    virtualDistanceRef.current = offset;
    accumulatedMsRef.current = 0;
    ghostRecorderRef.current = createGhostTrackRecorder(offset);
    lastAnimTsRef.current = null;
    lastUiTsRef.current = null;
    appliedSpeedRef.current = 0;
    resetSelfDisplayBuffer();
    resetCommonDisplayClock();
    setMetricsUi({
      virtualDistanceMeters: offset,
      accumulatedMs: 0,
      liveLngLat: null,
      appliedSpeedKmh: 0,
    });
  }, []);

  /** 일시정지 직후 등, 마지막 위치만 반영 */
  const syncLiveFromDistance = useCallback(() => {
    const geom = routeGeometryRef.current;
    const routeLen = routeDistanceRef.current;
    const geoLen = geom ? lineStringLengthMeters(geom) : 0;
    const dist = rideDistanceAlongRoute(virtualDistanceRef.current, routeLen, geoLen);
    const live = geom ? getPointOnRouteByDistance(geom, dist) : null;
    setMetricsUi((prev) => ({ ...prev, liveLngLat: live }));
  }, []);

  /**
   * 같은 프레임 epoch 로 `sampleLiveLngLat` 과 `sampleLiveDistM` 이 둘 다 불리도
   * 표시 시계는 한 번만 전진한다. 페이서 거리가 내 마커와 같은 dist 를 쓰게 하려고다.
   */
  const liveDistSampleCacheRef = useRef<{ now: number; dist: number } | null>(null);

  /**
   * rAF 용 경로 거리. `sampleLiveLngLat` 과 같은 dist 계산.
   * idle 이면 null. HUD `metricsUi.virtualDistanceMeters` 는 즉시 실제값 유지.
   * `frameEpochMs` 는 MapView 틱이 넘긴 시각. 틱 밖은 Date.now().
   */
  const sampleLiveDistM = useCallback((frameEpochMs?: number): number | null => {
    if (statusRef.current === "idle") return null;
    const hasFrame = typeof frameEpochMs === "number" && Number.isFinite(frameEpochMs);
    const now = hasFrame ? frameEpochMs : Date.now();
    const cached = liveDistSampleCacheRef.current;
    if (cached && cached.now === now) return cached.dist;
    const geom = routeGeometryRef.current;
    const routeLen = routeDistanceRef.current;
    const geoLen = geom ? lineStringLengthMeters(geom) : 0;
    const renderTime = advanceSelfDisplayRenderTimeMs(now);
    const delayed = sampleSelfDisplayDistM(renderTime);
    const delayMs = companionDisplayDelayMs();
    const catchingUp = isDisplayRenderCatchingUp(now);
    let distSource = virtualDistanceRef.current;
    // 지도 틱이 세션 rAF 보다 먼저 읽는다. 이번 프레임 perf 까지 읽어 화면 속도가
    // rAF 간격과 맞게 한다. 숨은 탭 250ms 걸음은 이 인자를 넘기지 않는다.
    if (
      typeof frameEpochMs === "number" &&
      Number.isFinite(frameEpochMs) &&
      statusRef.current === "running"
    ) {
      const origin = performance.timeOrigin;
      if (Number.isFinite(origin)) {
        distSource = projectRideDistToFramePerfMs(
          distSource,
          appliedSpeedRef.current,
          speedRef.current,
          lastAnimTsRef.current,
          frameEpochMs - origin,
        );
      }
    }
    if (delayed != null && (delayMs > 0 || catchingUp)) {
      distSource = delayed;
    }
    const dist = rideDistanceAlongRoute(distSource, routeLen, geoLen);
    liveDistSampleCacheRef.current = { now, dist };
    return dist;
  }, []);

  /**
   * rAF 맵·카메라용 위치. 동행이면 송신과 같은 motion 표본 버퍼를 공통 frame renderTime 으로 보간.
   * delay=0(solo/leave) 이어도 시계를 전진시켜 D600→0 catch-up 이 끊기지 않게 한다.
   */
  const sampleLiveLngLat = useCallback((frameEpochMs?: number): LngLat | null => {
    const dist = sampleLiveDistM(frameEpochMs);
    if (dist == null) return null;
    const geom = routeGeometryRef.current;
    return geom ? getPointOnRouteByDistance(geom, dist) : null;
  }, [sampleLiveDistM]);

  /**
   * 주행 시계(일시정지 제외, ms) — 고스트가 같은 주행 시간의 자리를 찾는다.
   * 지도 틱이 세션 rAF 보다 먼저 읽으면 이번 프레임까지 앞당긴다(거리 투영과 같은 이유).
   */
  const sampleRideClockMs = useCallback((frameEpochMs?: number): number => {
    const base = accumulatedMsRef.current;
    if (statusRef.current !== "running" || lastAnimTsRef.current == null) return base;
    if (typeof frameEpochMs !== "number" || !Number.isFinite(frameEpochMs)) return base;
    const ahead = frameEpochMs - performance.timeOrigin - lastAnimTsRef.current;
    return base + Math.max(0, Math.min(250, ahead));
  }, []);

  /** 이번 주행의 고스트 기록(종료 시 한 번). 50 m 미만이면 null */
  const takeGhostTrack = useCallback((): GhostTrack | null => finishGhostTrack(ghostRecorderRef.current), []);

  /** rAF 원본 거리(m) — METRICS_UI_MS 상태와 무관. S3-DIAG ① */
  const sampleVirtualDistanceM = useCallback((): number => virtualDistanceRef.current, []);

  /** rAF 적용속도(km/h) — ① 로그용 */
  const sampleAppliedSpeedKmh = useCallback((): number => appliedSpeedRef.current, []);

  const sampleMotionSnapshot = useCallback(() => ({
    distM: virtualDistanceRef.current,
    speedKmh: appliedSpeedRef.current,
    // 송신 Worker 는 rAF 사이에도 돈다. 오래된 거리에 새 송신 시각을 붙이면
    // 5km/h·프레임 나이40ms만으로도 상대거리 약5.6cm 오차가 생긴다.
    capturedAtLocalMs:
      statusRef.current === "running" && lastAnimTsRef.current != null
        ? performance.timeOrigin + lastAnimTsRef.current
        : Date.now(),
  }), []);

  useEffect(() => {
    registerPeerSyncDistanceSamplers({
      sampleVirtualDistanceM,
      sampleAppliedSpeedKmh,
      sampleMotionSnapshot,
      sampleTargetSpeedKmh: () => speedRef.current,
      sampleRouteLens: () => {
        const geom = routeGeometryRef.current;
        return {
          routeLen: routeDistanceRef.current,
          geoLen: geom ? lineStringLengthMeters(geom) : 0,
        };
      },
    });
    return () =>
      registerPeerSyncDistanceSamplers({
        sampleVirtualDistanceM: null,
        sampleAppliedSpeedKmh: null,
        sampleMotionSnapshot: null,
        sampleTargetSpeedKmh: null,
        sampleRouteLens: null,
      });
  }, [sampleVirtualDistanceM, sampleAppliedSpeedKmh, sampleMotionSnapshot]);

  return {
    status,
    setStatus,
    metrics: metricsUi,
    resetDistances,
    syncLiveFromDistance,
    sampleLiveLngLat,
    sampleLiveDistM,
    sampleVirtualDistanceM,
    sampleAppliedSpeedKmh,
    sampleRideClockMs,
    takeGhostTrack,
    startOffsetMetersRef,
  };
}

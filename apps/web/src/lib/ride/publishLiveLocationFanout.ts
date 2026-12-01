import type { User } from "firebase/auth";
import { deleteGlobalLivePresence, mergeGlobalLivePresence } from "./repo/firestoreGlobalLivePresence";
import { sanitizeTrailId } from "../trail/trailId";
// 조립 지점 — 전송 계층이 선언한 포트에 Trail 구현을 끼운다(D6).
import { deleteRideLiveRow, firestoreTrailLiveRideSink } from "../trail/trailLiveRideSink";
import type { LiveLocationSnapshot } from "./liveLocationSnapshot";
import { isMotionTransportConfigured } from "../peerMotion";
import { enqueueMotionPublish, peekMotionPublishEpoch } from "../peerMotion/motionPublishFlight";
import { enqueueRoutePublish } from "../peerMotion/routePublishFlight";
import type { LiveLocationPublishThrottleState } from "./liveLocationSnapshot";
import { markPeerMotionPublished, markRouteProgressPublished } from "./liveLocationSnapshot";
import { pushSelfDisplaySample } from "../peerMotion/selfDisplayBuffer";

export type LiveLocationFanoutResult = {
  global: boolean;
  route: boolean;
  motion: boolean;
  motionOk?: boolean;
  motionRttMs?: number;
};

/** global livePresence + Firestore livePublicationRides (4s steady) + (선택) RTDB 5Hz motion */
export async function publishLiveLocationFanout(
  user: User,
  snapshot: LiveLocationSnapshot,
  opts: {
    publishGlobal: boolean;
    publishRoute: boolean;
    publishMotion?: boolean;
    activeRideId?: string | null;
    motionThrottle?: LiveLocationPublishThrottleState;
    routeThrottle?: LiveLocationPublishThrottleState;
    routeEpoch?: number;
    motionEpoch?: number;
    onRouteError?: (e: unknown) => void;
    onMotionError?: (e: unknown) => void;
  },
): Promise<LiveLocationFanoutResult> {
  const result: LiveLocationFanoutResult = { global: false, route: false, motion: false };

  if (
    opts.publishMotion &&
    opts.activeRideId &&
    isMotionTransportConfigured() &&
    snapshot.routeReady &&
    snapshot.publicationId
  ) {
    const motionEpoch =
      typeof opts.motionEpoch === "number" && Number.isFinite(opts.motionEpoch)
        ? opts.motionEpoch
        : peekMotionPublishEpoch();
    enqueueMotionPublish({
      user,
      activeRideId: opts.activeRideId,
      trailId: snapshot.trailId,
      snapshot,
      epoch: motionEpoch,
      onWriteStart: () => {
        if (opts.motionThrottle) {
          markPeerMotionPublished(opts.motionThrottle, Date.now(), snapshot.speedMps);
        }
      },
      onError: opts.onMotionError,
    });
    // 자기 표시도 peer 가 받는 동일 canonical 표본만 사용(송신 주기 샘플).
    if (typeof snapshot.tSrv === "number" && snapshot.tSrv > 0) {
      pushSelfDisplaySample({
        tSrv: snapshot.tSrv,
        distM: snapshot.distMetersAlongRoute,
        speedMps: snapshot.speedMps,
      });
    }
    result.motion = true;
  }

  if (opts.publishGlobal) {
    await mergeGlobalLivePresence(user, snapshot.lngLat);
    result.global = true;
  }

  if (opts.publishRoute && opts.activeRideId && snapshot.routeReady && snapshot.publicationId) {
    const epoch = opts.routeEpoch;
    if (typeof epoch === "number" && Number.isFinite(epoch)) {
      enqueueRoutePublish({
        user,
        activeRideId: opts.activeRideId,
        trailId: snapshot.trailId,
        sink: firestoreTrailLiveRideSink,
        snapshot,
        epoch,
        onWriteStart: () => {
          if (opts.routeThrottle) {
            markRouteProgressPublished(
              opts.routeThrottle,
              Date.now(),
              snapshot.progressRatio,
              snapshot.distMetersAlongRoute,
              snapshot.speedMps,
            );
          }
        },
        onError: opts.onRouteError,
      });
      result.route = true;
    }
  }

  return result;
}

export async function cleanupLiveLocationPublish(
  uid: string,
  trailId: string,
  activeRideId: string,
  opts?: { skipRouteDelete?: boolean },
): Promise<void> {
  const tid = sanitizeTrailId(trailId);
  const tasks: Promise<void>[] = [deleteGlobalLivePresence(uid).catch(() => {})];
  if (!opts?.skipRouteDelete) {
    tasks.push(deleteRideLiveRow(uid, tid, activeRideId).catch(() => {}));
  }
  await Promise.all(tasks);
}

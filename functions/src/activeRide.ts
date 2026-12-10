import { getFirestore, type CollectionReference, type DocumentReference, type Transaction } from "firebase-admin/firestore";
import { randomUUID } from "node:crypto";
import { HttpsError, onRequest } from "firebase-functions/v2/https";
import { assertGuestLifecycleWritableInTx } from "./guestLifecycleGuard.js";
import { guestLifecycleBlockedHttpsError, verifySessionForAdminHttp } from "./guestLifecycleHttp.js";
import { getDefaultRtdbOrNull, getExtraMotionRtdbs } from "./rtdbInstances.js";
import { REGION } from "./region.js";
import { TRAIL_ADMISSION_SEATS_SUBCOLLECTION, TRAIL_CAPACITY, TRAILS_COLLECTION } from "./trailPaths.js";
import {
  isSocialMember, newRideObservation, observeRide, type RideObservationState,
} from "./social/rideEvidence.js";
import { currentSocialConsent } from "./social/socialConsent.js";
import { trailChatGeneration } from "./rideChat/trailChatEndMonitor.js";
import { notifyTrailChatLeaseReleased } from "./rideChat/trailChatEndTasks.js";

const LEASE_MS = 90_000;
type Action = "acquire" | "renew" | "release";
type MotionLease = { motionId: string; expiresAtMs: number; revision: number; trailId: string };
type Lease = MotionLease & { rideId: string; seatId: string; trailGeneration?: string; observation?: RideObservationState | null };
const seatChanged = Symbol("seat-changed");

async function allocateTrailSeat(
  tx: Transaction, seats: CollectionReference, candidate: DocumentReference | undefined, now: number,
): Promise<DocumentReference> {
  if (candidate) {
    const seat = await tx.get(candidate);
    if (seat.get("expiresAtMs") <= now) return candidate;
    throw seatChanged;
  }
  const capacity = seats.doc("capacity");
  const allocated = ((await tx.get(capacity)).get("allocated") as number | undefined) ?? 0;
  if (allocated >= TRAIL_CAPACITY) {
    throw new HttpsError("resource-exhausted", "이 Trail은 40명이 주행 중이어서 만석입니다.", { reason: "trail-full" });
  }
  // Allocate each slot once. Renewals and releases touch only the rider's slot.
  tx.set(capacity, { allocated: allocated + 1 });
  return seats.doc(String(allocated));
}

/** sendBeacon 해제 본문. text/plain 이라 문자열로 온다. release 가 아니면 거절한다. */
export function parseReleaseBeacon(body: unknown): { action: "release"; rideId?: string; idToken?: string } | null {
  if (typeof body !== "string" && !Buffer.isBuffer(body)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(body.toString());
  } catch {
    throw new HttpsError("invalid-argument", "주행 세션을 확인해 주세요.");
  }
  const { action, rideId, idToken } = (parsed ?? {}) as { action?: unknown; rideId?: unknown; idToken?: unknown };
  if (action !== "release") throw new HttpsError("invalid-argument", "주행 세션을 확인해 주세요.");
  return {
    action,
    rideId: typeof rideId === "string" ? rideId : undefined,
    idToken: typeof idToken === "string" ? idToken : undefined,
  };
}

export const activeRide = onRequest({ region: REGION, cors: true, invoker: "public" }, async (req, res) => {
  try {
    if (req.method !== "POST") {
      res.set("Allow", "POST").sendStatus(405);
      return;
    }
    // 창을 닫거나 새로고침할 때 보내는 sendBeacon 해제(12-11 Chief)는 헤더를 못 붙이는 단순 요청이라
    // text/plain 본문에 토큰을 담는다. 이 경로는 release 만 받는다.
    const beacon = parseReleaseBeacon(req.body);
    const token = /^Bearer\s+(\S+)$/iu.exec(req.get("Authorization") ?? "")?.[1] ?? beacon?.idToken;
    if (!token) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
    const session = await verifySessionForAdminHttp(res, token);
    if (!session) return;
    const { uid } = session;
    const canObserve = isSocialMember(session.firebase?.sign_in_provider);

    const { action, rideId, trailId, rideObservation, rideObservationEnabled } = (beacon ?? req.body ?? {}) as {
      action?: Action; rideId?: string; trailId?: string; rideObservation?: unknown; rideObservationEnabled?: unknown;
    };
    if ((action !== "acquire" && action !== "renew" && action !== "release") ||
        typeof rideId !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(rideId)) {
      throw new HttpsError("invalid-argument", "주행 세션을 확인해 주세요.");
    }
    const requestedTrail = typeof trailId === "string" && /^[a-zA-Z0-9_-]{1,64}$/u.test(trailId) && trailId !== "default"
      ? trailId : null;
    if (action === "acquire" && !requestedTrail) {
      throw new HttpsError("invalid-argument", "앱을 새로고침한 뒤 주행할 Trail을 선택해 주세요.");
    }
    const db = getFirestore();
    const leaseRef = db.doc(`activeRides/${uid}`);
    const trails = db.collection(TRAILS_COLLECTION);
    const requestedInstance = action === "acquire" && requestedTrail ? trails.doc(requestedTrail) : null;
    const requestedSeats = requestedInstance?.collection(TRAIL_ADMISSION_SEATS_SUBCOLLECTION);
    const updateLease = (candidate?: DocumentReference) => db.runTransaction(async (tx): Promise<Lease | null> => {
      await assertGuestLifecycleWritableInTx(tx, db, uid);
      const current = (await tx.get(leaseRef)).data() as Lease | undefined;
      const now = Date.now();
      const live = current !== undefined && current.expiresAtMs > now;
      if (action === "acquire" && live && current.rideId !== rideId) {
        throw new HttpsError("already-exists", "다른 기기에서 주행 중입니다. 해당 기기에서 주행을 종료한 뒤 시작해 주세요.");
      }
      if (action === "renew" && (!live || current.rideId !== rideId)) {
        throw new HttpsError("failed-precondition", "이 기기의 주행 권한이 만료되었습니다.");
      }
      if (action === "release" && current?.rideId !== rideId) return null;
      const continuing = live && current.rideId === rideId;
      let seatRef: DocumentReference | undefined;
      let boundTrail = current?.trailId ?? "";
      let trailGeneration = current?.trailGeneration ?? current?.observation?.trailGeneration;
      let observation = continuing && canObserve ? current.observation ?? null : null;
      if (requestedInstance && requestedSeats) {
        if (continuing && boundTrail !== requestedInstance.id) {
          throw new HttpsError("already-exists", "이 주행은 이미 다른 Trail에 연결되어 있습니다.");
        }
        if (!continuing) {
          const trail = await tx.get(requestedInstance);
          if (!trail.exists || trail.get("status") !== "open") {
            throw new HttpsError("failed-precondition", "선택한 Trail이 종료되었거나 존재하지 않습니다.");
          }
          if (trail.get("visibility") !== "open" && trail.get("hostUid") !== uid) {
            throw new HttpsError("permission-denied", "비공개 Trail은 개설자만 주행할 수 있습니다.");
          }
          boundTrail = requestedInstance.id;
          trailGeneration = trail.createTime ? trailChatGeneration(trail.id, trail.createTime) : undefined;
          observation = canObserve && rideObservationEnabled === true && await currentSocialConsent(db, tx, uid, uid) !== null
            ? newRideObservation(trail, now) : null;
          seatRef = await allocateTrailSeat(tx, requestedSeats, candidate, now);
        }
      }
      if (!seatRef && boundTrail && current?.seatId) {
        const ref = trails.doc(boundTrail).collection(TRAIL_ADMISSION_SEATS_SUBCOLLECTION).doc(current.seatId);
        const seat = await tx.get(ref);
        if (seat.get("motionId") === current.motionId) seatRef = ref;
      }
      if (!seatRef && action !== "release") {
        throw new HttpsError("failed-precondition", "주행 권한이 만료되었습니다. 다시 시작해 주세요.");
      }
      if (action === "renew") {
        if (!observation && canObserve && rideObservationEnabled === true && rideObservation
          && await currentSocialConsent(db, tx, uid, uid) !== null) {
          if (!trailGeneration && boundTrail) {
            const trail = await tx.get(trails.doc(boundTrail));
            if (trail.createTime) trailGeneration = trailChatGeneration(trail.id, trail.createTime);
          }
          if (trailGeneration) observation = { trailGeneration, acquiredAtMs: now, ranges: [] };
        }
        observation = observeRide(observation, rideObservation, now);
      }
      const next: Lease = {
        rideId,
        motionId: (continuing || action === "release") && current ? current.motionId : randomUUID(),
        expiresAtMs: action === "release" ? 0 : now + LEASE_MS,
        revision: (current?.revision ?? 0) + 1,
        trailId: boundTrail,
        seatId: seatRef?.id ?? current?.seatId ?? "",
        ...(trailGeneration === undefined ? {} : { trailGeneration }),
        observation: action === "release" ? null : observation,
      };
      if (seatRef) {
        tx.set(seatRef, action === "release"
          ? { expiresAtMs: 0 }
          : { motionId: next.motionId, expiresAtMs: next.expiresAtMs });
      }
      tx.set(leaseRef, next);
      return next;
    });
    let lease: Lease | null;
    for (let attempt = 0; ; attempt++) {
      // Find a candidate without holding transaction locks. The transaction rechecks it.
      const available = await requestedSeats?.where("expiresAtMs", "<=", Date.now()).limit(attempt === 0 ? 1 : 8).get();
      const count = available?.size ?? 0;
      const candidate = available?.docs[Math.floor(Math.random() * count)];
      try {
        lease = await updateLease(candidate?.ref);
        break;
      } catch (error) {
        if (error !== seatChanged) throw error;
        if (attempt >= 5) throw new HttpsError("unavailable", "Trail 좌석을 다시 확인해 주세요.");
      }
    }
    if (action === "release" && lease?.trailGeneration) {
      try {
        await notifyTrailChatLeaseReleased({ id: lease.trailId, generation: lease.trailGeneration });
      } catch (error) {
        // The already scheduled lease-expiry check still evaluates the committed release.
        console.error("[activeRide] Trail chat release notification failed", (error as { code?: string })?.code);
      }
    }
    if (lease) {
      const rtdb = getDefaultRtdbOrNull();
      if (!rtdb) throw new HttpsError("unavailable", "동행 서버에 연결할 수 없습니다.");
      // A delayed mirror cannot replace a later Firestore decision.
      const databases = [rtdb, ...getExtraMotionRtdbs()];
      const motionLease: MotionLease = {
        motionId: lease.motionId,
        expiresAtMs: lease.expiresAtMs,
        revision: lease.revision,
        trailId: lease.trailId,
      };
      await Promise.all(databases.map((database) =>
        database.ref(`activeRides/${uid}`).transaction((current: MotionLease | null) =>
          (current?.revision ?? 0) < motionLease.revision ? motionLease : undefined,
        ),
      ));
    }
    res.json({ motionId: lease?.motionId ?? null, remainingMs: Math.max(0, (lease?.expiresAtMs ?? 0) - Date.now()) });
  } catch (error) {
    const httpsError = error instanceof HttpsError ? error : guestLifecycleBlockedHttpsError(error);
    if (!httpsError) console.error("[activeRide]", error);
    const response = httpsError ?? new HttpsError("unavailable", "주행 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.");
    res.status(response.httpErrorCode.status).json({ error: response.toJSON() });
  }
});

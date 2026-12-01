import { getFirestore } from "firebase-admin/firestore";
import { randomUUID } from "node:crypto";
import { HttpsError, onRequest } from "firebase-functions/v2/https";
import { assertGuestLifecycleWritableInTx } from "./guestLifecycleGuard.js";
import { guestLifecycleBlockedHttpsError, verifyUidForAdminHttp } from "./guestLifecycleHttp.js";
import { getDefaultRtdbOrNull, getExtraMotionRtdbs } from "./rtdbInstances.js";
import { REGION } from "./region.js";

const LEASE_MS = 90_000;
type Action = "acquire" | "renew" | "release";
type MotionLease = { motionId: string; expiresAtMs: number; revision: number };
type Lease = MotionLease & { rideId: string };

export const activeRide = onRequest({ region: REGION, cors: true, invoker: "public" }, async (req, res) => {
  try {
    if (req.method !== "POST") {
      res.set("Allow", "POST").sendStatus(405);
      return;
    }
    const token = /^Bearer\s+(\S+)$/iu.exec(req.get("Authorization") ?? "")?.[1];
    if (!token) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
    const uid = await verifyUidForAdminHttp(res, token);
    if (!uid) return;

    const { action, rideId } = (req.body ?? {}) as { action?: Action; rideId?: string };
    if ((action !== "acquire" && action !== "renew" && action !== "release") ||
        typeof rideId !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(rideId)) {
      throw new HttpsError("invalid-argument", "주행 세션을 확인해 주세요.");
    }
    const db = getFirestore();
    const leaseRef = db.doc(`activeRides/${uid}`);
    const lease = await db.runTransaction(async (tx): Promise<Lease | null> => {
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
      const next: Lease = {
        rideId,
        motionId: current?.rideId === rideId ? current.motionId : randomUUID(),
        expiresAtMs: action === "release" ? 0 : now + LEASE_MS,
        revision: (current?.revision ?? 0) + 1,
      };
      tx.set(leaseRef, next);
      return next;
    });
    if (lease) {
      const rtdb = getDefaultRtdbOrNull();
      if (!rtdb) throw new HttpsError("unavailable", "동행 서버에 연결할 수 없습니다.");
      // A delayed mirror cannot replace a later Firestore decision.
      const databases = [rtdb, ...getExtraMotionRtdbs()];
      const motionLease: MotionLease = {
        motionId: lease.motionId,
        expiresAtMs: lease.expiresAtMs,
        revision: lease.revision,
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

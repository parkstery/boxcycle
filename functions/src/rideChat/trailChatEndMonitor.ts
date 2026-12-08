import { createHash } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { TRAILS_COLLECTION, TRAIL_ADMISSION_SEATS_SUBCOLLECTION } from "../trailPaths.js";
import { TRAIL_CHAT_GRACE_MS, type ChatRoomKey, type ChatTrailKey } from "./openChatCore.js";
import type { createOpenChatStore } from "./openChatStore.js";

type Binding = { room: ChatRoomKey; trail: ChatTrailKey };
type RideSession = { uid: string; rideId: string; chatSessionId: string };
type Monitor = Binding & { endedAtMs: number | null };
export type TrailChatTask = {
  monitorId: string;
  phase: "check-leases" | "expire-chat";
  atMs: number;
};
type Store = Pick<ReturnType<typeof createOpenChatStore>, "apply" | "readState">;
type Schedule = (task: TrailChatTask) => Promise<void>;

export const TRAIL_CHAT_MONITORS = "rideChatTrailMonitors";

export function trailChatGeneration(trailId: string, createdAt: { seconds: number; nanoseconds: number }): string {
  return `${trailId}:${createdAt.seconds}:${createdAt.nanoseconds}`;
}

export function trailChatMonitorId(room: ChatRoomKey): string {
  return createHash("sha256").update(JSON.stringify([room.id, room.generation])).digest("hex");
}

export function trailChatTaskId(task: TrailChatTask): string {
  return createHash("sha256").update(JSON.stringify([task.monitorId, task.phase, task.atMs])).digest("hex");
}

export function createTrailChatEndMonitor(db: Firestore, store: Store, schedule: Schedule, clock = Date.now) {
  function ref(id: string) {
    return db.collection(TRAIL_CHAT_MONITORS).doc(id);
  }

  async function expire(monitor: Monitor) {
    if (monitor.endedAtMs === null) return;
    // Apply the persisted event again if the producer failed between enqueue and delivery.
    await store.apply(monitor.room, {
      type: "trail-ended", room: monitor.room, trail: monitor.trail, endedAtMs: monitor.endedAtMs,
    });
    await store.apply(monitor.room, { type: "advance" });
  }

  async function evaluate(id: string): Promise<void> {
    const watch = ref(id);
    const current = (await watch.get()).data() as Monitor | undefined;
    if (!current) return;
    const room = await store.readState(current.room);
    if (!room || room.closed) return;

    const outcome = await db.runTransaction(async (tx) => {
      const monitor = (await tx.get(watch)).data() as Monitor | undefined;
      if (!monitor) return null;
      if (monitor.endedAtMs !== null) return { monitor };
      const trailRef = db.collection(TRAILS_COLLECTION).doc(monitor.trail.id);
      const trail = await tx.get(trailRef);
      if (!trail.createTime || trailChatGeneration(trail.id, trail.createTime) !== monitor.trail.generation) return null;

      const nowMs = clock();
      const activeSeat = await tx.get(trailRef.collection(TRAIL_ADMISSION_SEATS_SUBCOLLECTION)
        .where("expiresAtMs", ">", nowMs).orderBy("expiresAtMs").limit(1));
      if (!activeSeat.empty) return { nextCheckAtMs: Number(activeSeat.docs[0].get("expiresAtMs")) };
      const ended = { ...monitor, endedAtMs: nowMs };
      tx.set(watch, ended);
      return { monitor: ended };
    });
    if (!outcome) return;
    if (!outcome.monitor) {
      await schedule({ monitorId: id, phase: "check-leases", atMs: outcome.nextCheckAtMs });
      return;
    }

    const monitor = outcome.monitor;
    if (monitor.endedAtMs === null) return;
    const deadline = monitor.endedAtMs + TRAIL_CHAT_GRACE_MS;
    if (clock() >= deadline) {
      await expire(monitor);
      return;
    }
    await schedule({ monitorId: id, phase: "expire-chat", atMs: deadline });
    await store.apply(monitor.room, {
      type: "trail-ended", room: monitor.room, trail: monitor.trail, endedAtMs: monitor.endedAtMs,
    });
  }

  return {
    // The caller supplies the authenticated UID. Lease and running state come from Firestore.
    async arm(binding: Binding, rider: RideSession): Promise<string | null> {
      const room = await store.readState(binding.room);
      if (!room || room.closed || room.trail?.id !== binding.trail.id
        || room.trail.generation !== binding.trail.generation || room.trailEndedAtMs !== null
        || !room.sessions.some((session) => session.uid === rider.uid && session.id === rider.chatSessionId
          && session.mode === "online" && session.viaTrail)) return null;
      const id = trailChatMonitorId(binding.room);
      const watch = ref(id);
      const trailRef = db.collection(TRAILS_COLLECTION).doc(binding.trail.id);
      const armed = await db.runTransaction(async (tx) => {
        const [trail, lease, existing] = await tx.getAll(trailRef, db.collection("activeRides").doc(rider.uid), watch);
        const nowMs = clock();
        if (!trail.createTime || trailChatGeneration(trail.id, trail.createTime) !== binding.trail.generation
          || trail.get("visibility") !== "open" || trail.get("status") !== "open"
          || existing.get("endedAtMs") != null || lease.get("trailId") !== trail.id
          || lease.get("rideId") !== rider.rideId || !(lease.get("expiresAtMs") > nowMs)
          || lease.get("observation.trailGeneration") !== binding.trail.generation
          || lease.get("observation.last.running") !== true) return false;
        const seatId: unknown = lease.get("seatId");
        const motionId: unknown = lease.get("motionId");
        if (typeof seatId !== "string" || !/^\d+$/.test(seatId) || typeof motionId !== "string" || !motionId) return false;
        const seat = await tx.get(trailRef.collection(TRAIL_ADMISSION_SEATS_SUBCOLLECTION).doc(seatId));
        if (seat.get("motionId") !== motionId || !(seat.get("expiresAtMs") > nowMs)) return false;
        if (!existing.exists) tx.create(watch, { ...binding, endedAtMs: null } satisfies Monitor);
        return true;
      });
      if (!armed) return null;
      await evaluate(id);
      return id;
    },

    // Optional signal after a server-confirmed lease release. A lease-expiry task also covers disconnections.
    async onLeaseReleased(room: ChatRoomKey): Promise<void> {
      await evaluate(trailChatMonitorId(room));
    },

    async dispatch(task: TrailChatTask): Promise<void> {
      if (clock() < task.atMs) throw new Error("Trail chat task arrived before its deadline");
      if (task.phase === "check-leases") {
        await evaluate(task.monitorId);
        return;
      }
      const monitor = (await ref(task.monitorId).get()).data() as Monitor | undefined;
      if (monitor && monitor.endedAtMs !== null && monitor.endedAtMs + TRAIL_CHAT_GRACE_MS === task.atMs) {
        await expire(monitor);
      }
    },
  };
}

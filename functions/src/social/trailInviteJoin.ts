import { randomInt } from "node:crypto";
import { FieldValue, type DocumentSnapshot, type Firestore, type Timestamp, type Transaction } from "firebase-admin/firestore";
import { TRAIL_ADMISSION_SEATS_SUBCOLLECTION, TRAIL_CAPACITY, TRAILS_COLLECTION } from "../trailPaths.js";
import { unavailableTarget } from "./socialActions.js";

export type TrailBinding = { id: string; generation: Timestamp | null };
export type InviteTrailChoice = { expectedTrailId: string; alternateTrailId?: string; newTrail?: true };
export type PublicInvitePublication = { title: string; distanceKm: number | null };

export function canUseInviteTrail(trail: DocumentSnapshot, publicationId: string): boolean {
  return trail.id !== "default" && trail.exists && trail.get("status") === "open"
    && trail.get("visibility") === "open" && trail.get("publicationId") === publicationId;
}

async function isFull(tx: Transaction, trail: DocumentSnapshot, now: number) {
  const seats = trail.ref.collection(TRAIL_ADMISSION_SEATS_SUBCOLLECTION);
  const capacity = await tx.get(seats.doc("capacity"));
  if (Number(capacity.get("allocated") ?? 0) < TRAIL_CAPACITY) return false;
  return (await tx.get(seats.where("expiresAtMs", "<=", now).limit(1))).empty;
}

export async function chooseInviteTrail(
  db: Firestore, tx: Transaction, uid: string, senderUid: string, publicationId: string,
  publication: PublicInvitePublication, bound: TrailBinding | null, preferred: TrailBinding | null,
  choice: InviteTrailChoice | null, now: number,
) {
  const trails = db.collection(TRAILS_COLLECTION);
  const senderLease = !bound && !preferred ? await tx.get(db.doc(`activeRides/${senderUid}`)) : null;
  const runningTrailId: unknown = senderLease && Number(senderLease.get("expiresAtMs")) > now
    ? senderLease.get("trailId") : null;
  const wanted = bound ?? preferred;
  const trailId = wanted?.id ?? (typeof runningTrailId === "string" ? runningTrailId : null);
  const trail = trailId ? await tx.get(trails.doc(trailId)) : null;
  const valid = trail && canUseInviteTrail(trail, publicationId)
    && (!wanted || (wanted.generation
      ? trail.createTime?.isEqual(wanted.generation)
      : trail.get("socialInviteBinding") === wanted.id)) ? trail : null;
  const full = valid ? await isFull(tx, valid, now) : false;
  if (valid && !full) {
    return { status: "ready" as const, trailId: valid.id, binding: { id: valid.id, generation: valid.createTime! }, create: null };
  }
  // A stale selection can observe the new binding, but cannot move both riders again.
  const replace = bound && choice?.expectedTrailId === bound.id ? choice : null;
  if (bound && !replace) {
    return { status: full ? "full" as const : "unavailable" as const, trailId: bound.id, binding: null, create: null };
  }
  if (replace?.alternateTrailId) {
    if (replace.alternateTrailId === trailId) throw unavailableTarget();
    const alternative = await tx.get(trails.doc(replace.alternateTrailId));
    if (!canUseInviteTrail(alternative, publicationId) || !alternative.createTime) throw unavailableTarget();
    if (await isFull(tx, alternative, now)) {
      return { status: "full" as const, trailId: replace.expectedTrailId, binding: null, create: null };
    }
    return { status: "ready" as const, trailId: alternative.id, binding: { id: alternative.id, generation: alternative.createTime }, create: null };
  }
  if (valid && !bound) {
    return { status: "full" as const, trailId: valid.id, binding: { id: valid.id, generation: valid.createTime! }, create: null };
  }
  const fresh = trails.doc();
  const createdAt = FieldValue.serverTimestamp();
  return {
    status: "ready" as const, trailId: fresh.id, binding: { id: fresh.id, generation: null },
    create: () => tx.create(fresh, {
      hostUid: uid, publicationId, displayNumber: randomInt(1, 1000), regionLabel: publication.title,
      distanceKm: publication.distanceKm, visibility: "open", status: "open", motionInstance: "default",
      socialInviteBinding: fresh.id, createdAt, lastActivityAt: createdAt,
    }),
  };
}

import type { Firestore } from "firebase-admin/firestore";
import { isDiscardableRideRecord } from "../rideRecordPolicy.js";
import { evidenceCutoff, ridesOverlap, type RideEvidence } from "./rideEvidence.js";
import { assertAccountAvailable, invalidInput, isUid, readRateLimit, stableId, unavailableTarget } from "./socialActions.js";
import { currentSocialConsent, requireSocialConsent } from "./socialConsent.js";

export function isSocialDiscoveryAction(action: unknown): boolean {
  return action === "listSocialRidePeers" || action === "getSocialKudosRide";
}

export function executeSocialDiscovery(db: Firestore, uid: string, input: Record<string, unknown>, now = Date.now()) {
  return db.runTransaction(async (tx) => {
    await assertAccountAvailable(db, tx, uid);
    if (input.action === "getSocialKudosRide") {
      const target = input.targetUid;
      if (!isUid(target) || target === uid) throw invalidInput();
      await assertAccountAvailable(db, tx, target);
      await requireSocialConsent(db, tx, uid, target);
      const pair = stableId(...[uid, target].sort());
      const [connection, blocked] = await tx.getAll(db.doc(`socialConnections/${pair}`), db.doc(`userBlocks/${pair}`));
      if (connection.get("status") !== "accepted" || blocked.get("blockedByUids")?.length) throw unavailableTarget();
      const recent = await tx.get(db.collection("rides").where("userId", "==", target)
        .where("status", "==", "completed").orderBy("endedAt", "desc").limit(5));
      const ride = recent.docs.find((row) => !isDiscardableRideRecord(row.get("distanceMeters"), row.get("elapsedSec"), row.get("intervalWorkouts")));
      return { rideId: ride?.id ?? null };
    }
    if (input.action !== "listSocialRidePeers") throw invalidInput();
    if (await currentSocialConsent(db, tx, uid, uid) === null) throw unavailableTarget();
    const rate = await readRateLimit(db, tx, uid, "listSocialRidePeers", now);
    const cutoff = evidenceCutoff(now);
    const receipts = db.collection("socialRideEvidence");
    const own = await tx.get(receipts.where("uid", "==", uid).where("endedAt", ">", cutoff).orderBy("endedAt", "desc").limit(4));
    const peers = new Map<string, string>();
    for (const row of own.docs) {
      const proof = row.data() as RideEvidence;
      const others = await tx.get(receipts.where("trailGeneration", "==", proof.trailGeneration)
        .where("startedAt", "<", proof.endedAt).where("endedAt", ">", proof.startedAt)
        .orderBy("startedAt").orderBy("endedAt").limit(60));
      for (const candidate of others.docs) {
        const other = candidate.data() as RideEvidence;
        if (peers.size < 20 && !peers.has(other.uid) && ridesOverlap(proof, other, cutoff.toMillis())) peers.set(other.uid, row.id);
      }
    }
    const entries = await Promise.all([...peers].map(async ([other, rideId]) => {
      const pair = stableId(...[other, uid].sort());
      const [connection, block] = await tx.getAll(db.doc(`socialConnections/${pair}`), db.doc(`userBlocks/${pair}`));
      if (connection.get("status") === "accepted" || block.get("blockedByUids")?.length
        || await currentSocialConsent(db, tx, uid, other) === null) return null;
      return { uid: other, rideId };
    }));
    rate.consume();
    return { peers: entries.filter((entry) => entry !== null) };
  });
}

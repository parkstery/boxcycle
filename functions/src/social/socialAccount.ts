import { FieldValue, type Firestore, type Transaction } from "firebase-admin/firestore";

export async function isAccountBeingDeleted(db: Firestore, tx: Transaction, uid: string): Promise<boolean> {
  return (await tx.get(db.doc(`accountDeletions/${uid}`))).exists;
}

export async function collectSocialAccountRefs(db: Firestore, uid: string) {
  const [connections, blocks, blockChanges, evidence, rates, targetRates, outbox, inbox, reported, submitted, invites, invitePairs, kudos] = await Promise.all([
    db.collection("socialConnections").where("participantUids", "array-contains", uid).get(),
    db.collection("userBlocks").where("participantUids", "array-contains", uid).get(),
    db.collection("socialBlockChanges").where("participantUids", "array-contains", uid).get(),
    db.collection("socialRideEvidence").where("uid", "==", uid).get(),
    db.collection("socialRateLimits").where("uid", "==", uid).get(),
    db.collection("socialRateLimits").where("reportedTargets", "array-contains", uid).get(),
    db.collection("socialOutbox").where("participantUids", "array-contains", uid).get(),
    db.collection(`socialInbox/${uid}/items`).get(),
    db.collection("socialReports").where("subjectUid", "==", uid).get(),
    db.collection("socialReports").where("reporterUid", "==", uid).get(),
    db.collection("trailInvites").where("participantUids", "array-contains", uid).get(),
    db.collection("socialInvitePairs").where("participantUids", "array-contains", uid).get(),
    db.collection("kudos").where("participantUids", "array-contains", uid).get(),
  ]);
  for (const rate of targetRates.docs) {
    await db.runTransaction(async (tx) => {
      if ((await tx.get(rate.ref)).exists) tx.update(rate.ref, { reportedTargets: FieldValue.arrayRemove(uid) });
    });
  }
  // Preserve moderation metrics, dropping both identities and the nickname snapshot.
  for (const report of [...reported.docs, ...submitted.docs]) {
    await db.runTransaction(async (tx) => {
      const snapshot = await tx.get(report.ref);
      if (!snapshot.exists || snapshot.get("anonymized") === true) return;
      const data = snapshot.data();
      if (!data) return;
      const { subjectType, reasonCode, moderationStatus, createdAt, expiresAt } = data;
      tx.set(report.ref, { subjectType, reasonCode, moderationStatus, createdAt, expiresAt, anonymized: true });
    });
  }
  const refs = [connections, blocks, blockChanges, evidence, rates, outbox, inbox, invites, invitePairs, kudos]
    .flatMap((snapshot) => snapshot.docs.map((doc) => doc.ref));
  return [...refs, db.doc(`socialSettings/${uid}`), db.doc(`socialInbox/${uid}`)];
}

import { getFirestore, Timestamp, type Firestore, type Transaction } from "firebase-admin/firestore";
import { onDocumentCreated, onDocumentWritten } from "firebase-functions/v2/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { REGION } from "../region.js";
import { assertAccountAvailable, isUid, stableId } from "./socialActions.js";
import { inboxPath, INBOX_LIMIT, INBOX_SCOPE, removeInboxMatches, updateInboxCounters } from "./socialInboxStore.js";
import { isPublicInvitePublication } from "./trailSocialActions.js";
import { currentSocialConsent } from "./socialConsent.js";

type InboxType = "connectionRequest" | "connectionAccepted" | "trailInvite" | "trailInviteAccepted" | "kudos";
type Outbox = {
  type: InboxType;
  actorUid: string;
  recipientUid: string;
  subjectId: string;
  requestId?: string;
  createdAt: Timestamp;
  expiresAt: Timestamp;
};

async function accountsAvailable(db: Firestore, tx: Transaction, event: Outbox): Promise<boolean> {
  try {
    await assertAccountAvailable(db, tx, event.actorUid);
    await assertAccountAvailable(db, tx, event.recipientUid);
    return true;
  } catch (error) {
    if (error instanceof HttpsError && error.code === "failed-precondition") return false;
    throw error;
  }
}

async function readInboxSource(db: Firestore, tx: Transaction, event: Outbox, now: number) {
  const consent = await currentSocialConsent(db, tx, event.actorUid, event.recipientUid);
  if (consent === null || event.createdAt.toMillis() < consent) return null;
  const pairId = stableId(...[event.actorUid, event.recipientUid].sort());
  const [connection, block, settings] = await tx.getAll(
    db.doc(`socialConnections/${pairId}`), db.doc(`userBlocks/${pairId}`), db.doc(`socialSettings/${event.recipientUid}`),
  );
  if (block.get("blockedByUids")?.length || settings.get("showInbox") === false) return null;
  const inboxEnabledAt: unknown = settings.get("inboxEnabledAt");
  if (inboxEnabledAt instanceof Timestamp && event.createdAt.toMillis() <= inboxEnabledAt.toMillis()) return null;
  if (event.type === "connectionRequest" || event.type === "connectionAccepted") {
    const pending = event.type === "connectionRequest";
    const sender = pending ? event.actorUid : event.recipientUid;
    const recipient = pending ? event.recipientUid : event.actorUid;
    if (event.subjectId !== pairId || event.requestId !== connection.get("requestId")
      || connection.get("requesterUid") !== sender || connection.get("recipientUid") !== recipient
      || connection.get("status") !== (pending ? "pending" : "accepted")) return null;
    return { expiresAt: event.expiresAt };
  }
  if (connection.get("status") !== "accepted") return null;
  if (event.type === "trailInvite" || event.type === "trailInviteAccepted") {
    const pending = event.type === "trailInvite";
    const invitesEnabledAt: unknown = settings.get("invitesEnabledAt");
    if (pending && (settings.get("receiveTrailInvites") === false
      || (invitesEnabledAt instanceof Timestamp && event.createdAt.toMillis() <= invitesEnabledAt.toMillis()))) return null;
    const invite = await tx.get(db.doc(`trailInvites/${event.subjectId}`));
    const publicationId: unknown = invite.get("publicationId");
    const expiry: unknown = invite.get(pending ? "expiresAt" : "joinUntil");
    if (typeof publicationId !== "string" || !(expiry instanceof Timestamp) || expiry.toMillis() <= now
      || invite.get("connectionRequestId") !== connection.get("requestId")
      || invite.get("status") !== (pending ? "pending" : "accepted")
      || invite.get("senderUid") !== (pending ? event.actorUid : event.recipientUid)
      || invite.get("recipientUid") !== (pending ? event.recipientUid : event.actorUid)) return null;
    if (!isPublicInvitePublication(await tx.get(db.doc(`routePublications/${publicationId}`)))) return null;
    return { publicationId, expiresAt: expiry.toMillis() < event.expiresAt.toMillis() ? expiry : event.expiresAt };
  }
  if (event.type === "kudos") {
    const kudos = await tx.get(db.doc(`kudos/${event.subjectId}`));
    if (kudos.get("senderUid") !== event.actorUid || kudos.get("recipientUid") !== event.recipientUid
      || kudos.get("connectionRequestId") !== connection.get("requestId")) return null;
    const ride = await tx.get(db.doc(`rides/${kudos.get("rideId")}`));
    if (ride.get("status") !== "completed" || ride.get("userId") !== event.recipientUid) return null;
    return { expiresAt: event.expiresAt };
  }
  return null;
}

export function projectSocialInboxEvent(db: Firestore, id: string, now = Date.now()) {
  return db.runTransaction(async (tx) => {
    const outbox = await tx.get(db.doc(`socialOutbox/${id}`));
    if (!outbox.exists || outbox.get("projectedAt")) return false;
    const event = outbox.data() as Outbox;
    const finish = (status: "ignored" | "delivered") => {
      tx.update(outbox.ref, { projectedAt: Timestamp.fromMillis(now), projectionStatus: status });
      return status === "delivered";
    };
    if (!isUid(event.actorUid) || !isUid(event.recipientUid) || event.actorUid === event.recipientUid
      || !/^[a-f0-9]{64}$/u.test(event.subjectId) || !(event.createdAt instanceof Timestamp)
      || !(event.expiresAt instanceof Timestamp) || event.expiresAt.toMillis() <= now
      || !(await accountsAvailable(db, tx, event))) return finish("ignored");
    const source = await readInboxSource(db, tx, event, now);
    if (!source) return finish("ignored");

    const meta = await tx.get(db.doc(inboxPath(event.recipientUid)));
    const items = meta.ref.collection("items");
    const oldest = Number(meta.get("itemCount") ?? 0) >= INBOX_LIMIT
      ? (await tx.get(items.orderBy("createdAt").limit(1))).docs[0] : undefined;
    if (oldest && (oldest.get("createdAt") as Timestamp).toMillis() > event.createdAt.toMillis()) return finish("ignored");
    if (oldest) tx.delete(oldest.ref);
    tx.create(items.doc(id), {
      inboxScope: INBOX_SCOPE,
      type: event.type, actorUid: event.actorUid, subjectId: event.subjectId,
      ...(event.requestId ? { requestId: event.requestId } : {}),
      createdAt: event.createdAt, readAt: null, ...source,
    });
    updateInboxCounters(tx, meta, oldest ? 0 : 1, oldest?.get("readAt") === null ? 0 : 1, now);
    return finish("delivered");
  });
}

export function purgeExpiredSocialInbox(db: Firestore, now = Date.now()) {
  const query = db.collectionGroup("items").where("inboxScope", "==", INBOX_SCOPE)
    .where("expiresAt", "<=", Timestamp.fromMillis(now)).orderBy("expiresAt");
  return removeInboxMatches(db, query, now, (row) => (row.get("expiresAt") as Timestamp).toMillis() <= now);
}

export async function purgeSocialInboxForPublication(db: Firestore, publicationId: string, now = Date.now()) {
  const query = db.collectionGroup("items").where("inboxScope", "==", INBOX_SCOPE).where("publicationId", "==", publicationId);
  return removeInboxMatches(db, query, now, (row) => row.get("publicationId") === publicationId,
    async (tx) => !isPublicInvitePublication(await tx.get(db.doc(`routePublications/${publicationId}`))));
}

export const projectSocialInboxOutbox = onDocumentCreated(
  { document: "socialOutbox/{eventId}", region: REGION, retry: true },
  async (event) => { await projectSocialInboxEvent(getFirestore(), event.params.eventId); },
);

export const purgeExpiredSocialInboxHourly = onSchedule(
  { schedule: "every 60 minutes", region: REGION, timeZone: "Asia/Seoul" },
  async () => { await purgeExpiredSocialInbox(getFirestore()); },
);

export const removeUnpublishedSocialInvites = onDocumentWritten(
  { document: "routePublications/{publicationId}", region: REGION, retry: true },
  async (event) => {
    const before = event.data?.before;
    const after = event.data?.after;
    if (!before || !after || !isPublicInvitePublication(before) || isPublicInvitePublication(after)) return;
    if (await purgeSocialInboxForPublication(getFirestore(), event.params.publicationId) >= 1000) {
      throw new Error("Unpublished Trail invite cleanup requires another pass.");
    }
  },
);

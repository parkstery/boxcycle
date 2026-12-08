import { createHash } from "node:crypto";
import { Timestamp, type Firestore, type Transaction } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import { assertGuestLifecycleWritableInTx, isGuestLifecycleBlockedError } from "../guestLifecycleGuard.js";
import { evidenceCutoff, ridesOverlap, type RideEvidence } from "./rideEvidence.js";
import { isAccountBeingDeleted } from "./socialAccount.js";
import { inboxPath, prepareInboxRemoval } from "./socialInboxStore.js";
import { requireSocialConsent } from "./socialConsent.js";

const DAY_MS = 86_400_000;
const PAGE_SIZE = 20;
const MAX_EVIDENCE_PAGES = 6;
const REPORT_REASONS = ["abuse", "impersonation", "inappropriate", "other"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
type ReportReason = (typeof REPORT_REASONS)[number];
type ConnectionStatus = "pending" | "accepted" | "declined" | "inactive";
type ConnectionDocument = {
  participantUids: string[];
  requesterUid: string;
  recipientUid: string;
  requestId: string;
  status: ConnectionStatus;
  updatedAt: Timestamp;
};

type SocialCommand =
  | { action: "requestConnection"; targetUid: string; rideId: string; requestId: string }
  | { action: "respondConnection"; targetUid: string; requestId: string; response: "accept" | "decline" }
  | { action: "setUserBlock"; targetUid: string; blocked: boolean; requestId: string }
  | { action: "submitSocialReport"; targetUid: string; requestId: string; reasonCode: ReportReason };

type SocialResult =
  | { status: ConnectionStatus; requestId: string }
  | { blocked: boolean }
  | { reportId: string };

export const unavailableTarget = () => new HttpsError("failed-precondition", "이 라이더와 소통할 수 없습니다.");
export const invalidInput = () => new HttpsError("invalid-argument", "라이더 소통 요청을 확인해 주세요.");

export async function assertAccountAvailable(db: Firestore, tx: Transaction, uid: string) {
  try {
    await assertGuestLifecycleWritableInTx(tx, db, uid);
  } catch (error) {
    if (isGuestLifecycleBlockedError(error)) throw unavailableTarget();
    throw error;
  }
  if (await isAccountBeingDeleted(db, tx, uid)) throw unavailableTarget();
}

export function isUid(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 128
    && value === value.trim() && !value.includes("/") && value !== "." && value !== ".."
    && !/^__.*__$/u.test(value);
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

function parseCommand(input: unknown, uid: string): SocialCommand {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw invalidInput();
  const { action, targetUid, rideId, requestId, response, blocked, reasonCode } = input as Record<string, unknown>;
  if (!isUid(targetUid) || targetUid === uid) throw invalidInput();
  if (action === "requestConnection" && isUuid(rideId) && isUuid(requestId)) {
    return { action, targetUid, rideId, requestId };
  }
  if (action === "respondConnection" && isUuid(requestId) && (response === "accept" || response === "decline")) {
    return { action, targetUid, requestId, response };
  }
  if (action === "setUserBlock" && typeof blocked === "boolean" && isUuid(requestId)) {
    return { action, targetUid, blocked, requestId };
  }
  if (action === "submitSocialReport" && isUuid(requestId) && REPORT_REASONS.some((reason) => reason === reasonCode)) {
    return { action, targetUid, requestId, reasonCode: reasonCode as ReportReason };
  }
  throw invalidInput();
}

export function stableId(...parts: string[]): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

const ACTION_LIMITS = {
  requestConnection: 5,
  respondConnection: 20,
  setUserBlock: 30,
  submitSocialReport: 3,
  createTrailInvite: 10,
  respondTrailInvite: 30,
  changeInviteTrail: 10,
  sendKudos: 30,
  resolveTrailInviteJoin: 20,
  markSocialInboxRead: 30,
  updateSocialSettings: 20,
  listSocialRidePeers: 20,
};

export async function readRateLimit(db: Firestore, tx: Transaction, uid: string, action: keyof typeof ACTION_LIMITS, now: number) {
  const windowMs = action === "resolveTrailInviteJoin" || action === "markSocialInboxRead" ? 60_000 : DAY_MS;
  const window = Math.floor(now / windowMs);
  const ref = db.doc(`socialRateLimits/${stableId(uid, action, String(window))}`);
  const snapshot = await tx.get(ref);
  const count = (snapshot.get("count") as number | undefined) ?? 0;
  const reportedTargets = (snapshot.get("reportedTargets") as string[] | undefined) ?? [];
  if (count >= ACTION_LIMITS[action]) throw new HttpsError("resource-exhausted", "라이더 소통 이용 한도에 도달했습니다.");
  return {
    reportedTargets,
    consume(target?: string) {
      tx.set(ref, {
        uid, action, count: count + 1, expiresAt: Timestamp.fromMillis((window + 2) * windowMs),
        ...(target ? { reportedTargets: [...reportedTargets, target] } : {}),
      });
    },
  };
}

async function checkRidePair(
  db: Firestore, tx: Transaction, uid: string, otherUid: string, ownRideId: string, now: number,
): Promise<"eligible" | "ineligible" | "too-many"> {
  const ownDoc = await tx.get(db.doc(`socialRideEvidence/${ownRideId}`));
  const own = ownDoc.data() as RideEvidence | undefined;
  const cutoff = evidenceCutoff(now);
  if (!own || own.uid !== uid || own.wasGuest !== false || own.endedAt.toMillis() <= cutoff.toMillis()) return "ineligible";
  const minimumEnd = own.startedAt.toMillis() > cutoff.toMillis() ? own.startedAt : cutoff;
  const candidates = db.collection("socialRideEvidence")
    .where("uid", "==", otherUid)
    .where("trailGeneration", "==", own.trailGeneration)
    .where("startedAt", "<", own.endedAt)
    .where("endedAt", ">", minimumEnd)
    .orderBy("startedAt")
    .orderBy("endedAt")
    .limit(PAGE_SIZE);
  let pageQuery = candidates;
  for (let pageNumber = 0; pageNumber < MAX_EVIDENCE_PAGES; pageNumber++) {
    const page = await tx.get(pageQuery);
    if (page.docs.some((doc) => ridesOverlap(own, doc.data() as RideEvidence, cutoff.toMillis()))) return "eligible";
    if (page.size < PAGE_SIZE) return "ineligible";
    pageQuery = candidates.startAfter(page.docs[page.docs.length - 1]);
  }
  return "too-many";
}

function enqueueConnectionEvent(
  db: Firestore, tx: Transaction, pairId: string, requestId: string, actorUid: string, recipientUid: string,
  type: "connectionRequest" | "connectionAccepted", now: number,
) {
  tx.create(connectionEventRef(db, pairId, requestId, type, actorUid), {
    type, actorUid, recipientUid, subjectId: pairId, requestId,
    participantUids: [actorUid, recipientUid],
    createdAt: Timestamp.fromMillis(now), expiresAt: Timestamp.fromMillis(now + 30 * DAY_MS),
  });
}

function connectionEventRef(db: Firestore, pairId: string, requestId: string, type: string, actorUid: string) {
  return db.doc(`socialOutbox/${stableId(pairId, requestId, type, actorUid)}`);
}

export async function executeSocialAction(db: Firestore, uid: string, input: unknown, now = Date.now()): Promise<SocialResult> {
  const command = parseCommand(input, uid);
  const targetUid = command.targetUid;
  const participantUids = [uid, targetUid].sort();
  const pairId = stableId(...participantUids);
  const updatedAt = Timestamp.fromMillis(now);
  const result = await db.runTransaction<SocialResult | "ineligible" | "too-many">(async (tx) => {
    await assertAccountAvailable(db, tx, uid);
    if (command.action === "submitSocialReport") {
      const reportId = stableId(uid, command.requestId);
      const reportRef = db.doc(`socialReports/${reportId}`);
      const prior = await tx.get(reportRef);
      if (prior.exists) {
        if (prior.get("subjectUid") !== targetUid || prior.get("reasonCode") !== command.reasonCode) throw invalidInput();
        return { reportId };
      }
      await assertAccountAvailable(db, tx, targetUid);
      const rate = await readRateLimit(db, tx, uid, command.action, now);
      if (rate.reportedTargets.includes(targetUid)) {
        throw new HttpsError("resource-exhausted", "이 라이더에 대한 신고가 오늘 이미 접수됐습니다.");
      }
      const profile = await tx.get(db.doc(`users/${targetUid}`));
      const nickname: unknown = profile.get("nickname");
      if (typeof nickname !== "string" || !nickname || nickname.length > 64) {
        rate.consume();
        return "ineligible";
      }
      rate.consume(targetUid);
      tx.create(reportRef, {
        reporterUid: uid, subjectUid: targetUid, subjectType: "profile", subjectId: targetUid,
        reasonCode: command.reasonCode, nicknameSnapshot: nickname, moderationStatus: "open",
        createdAt: updatedAt, expiresAt: Timestamp.fromMillis(now + 90 * DAY_MS),
      });
      return { reportId };
    }

    const connectionRef = db.doc(`socialConnections/${pairId}`);
    const blockRef = db.doc(`userBlocks/${pairId}`);
    const [connectionSnap, blockSnap] = await tx.getAll(connectionRef, blockRef);
    const connection = connectionSnap.data() as ConnectionDocument | undefined;
    const blockedBy = (blockSnap.get("blockedByUids") as string[] | undefined) ?? [];
    if (command.action === "setUserBlock") {
      const receiptRef = db.doc(`socialBlockChanges/${stableId(uid, command.requestId)}`);
      const receipt = await tx.get(receiptRef);
      if (receipt.exists) {
        if (receipt.get("targetUid") !== targetUid || receipt.get("blocked") !== command.blocked) throw invalidInput();
        return { blocked: blockedBy.includes(uid) };
      }
      if (command.blocked) await assertAccountAvailable(db, tx, targetUid);
      const rate = await readRateLimit(db, tx, uid, command.action, now);
      const clearPair = command.blocked && !blockedBy.includes(uid) ? await Promise.all([
        prepareInboxRemoval(db, tx, uid, db.collection(`${inboxPath(uid)}/items`).where("actorUid", "==", targetUid), now),
        prepareInboxRemoval(db, tx, targetUid, db.collection(`${inboxPath(targetUid)}/items`).where("actorUid", "==", uid), now),
      ]) : [];
      rate.consume();
      tx.create(receiptRef, {
        participantUids, targetUid, blocked: command.blocked, expiresAt: Timestamp.fromMillis(now + 2 * DAY_MS),
      });
      if (blockedBy.includes(uid) === command.blocked) return { blocked: command.blocked };
      const blockedByUids = command.blocked ? [...blockedBy, uid] : blockedBy.filter((blocker) => blocker !== uid);
      if (blockedByUids.length) tx.set(blockRef, { participantUids, blockedByUids, updatedAt });
      else tx.delete(blockRef);
      if (blockedByUids.length && connection && connection.status !== "inactive") {
        tx.update(connectionRef, { status: "inactive", updatedAt });
      }
      clearPair.forEach((clear) => clear());
      return { blocked: command.blocked };
    }

    if (blockedBy.length) throw unavailableTarget();
    await assertAccountAvailable(db, tx, targetUid);
    const consent = await requireSocialConsent(db, tx, uid, targetUid);
    const currentRequest = connection?.status === "pending" && connection.updatedAt.toMillis() >= consent;
    if (command.action === "requestConnection") {
      if (connection && (currentRequest || connection.status === "accepted"
        || (connection.requesterUid === uid && connection.requestId === command.requestId))) {
        return { status: connection.status, requestId: connection.requestId };
      }
      const rate = await readRateLimit(db, tx, uid, command.action, now);
      const originalEvent = connectionEventRef(db, pairId, command.requestId, "connectionRequest", uid);
      if ((await tx.get(originalEvent)).exists) throw unavailableTarget();
      const eligibility = await checkRidePair(db, tx, uid, targetUid, command.rideId, now);
      rate.consume();
      if (eligibility !== "eligible") return eligibility;
      const requestId = command.requestId;
      tx.set(connectionRef, { participantUids, requesterUid: uid, recipientUid: targetUid, requestId, status: "pending", updatedAt });
      enqueueConnectionEvent(db, tx, pairId, requestId, uid, targetUid, "connectionRequest", now);
      return { status: "pending", requestId };
    }

    const status = command.response === "accept" ? "accepted" : "declined";
    if (!connection || connection.recipientUid !== uid || connection.requestId !== command.requestId) throw unavailableTarget();
    if (connection.status === status) return { status, requestId: connection.requestId };
    if (!currentRequest) throw unavailableTarget();
    const rate = await readRateLimit(db, tx, uid, command.action, now);
    const pendingEvent = connectionEventRef(db, pairId, command.requestId, "connectionRequest", targetUid);
    const clearPending = await prepareInboxRemoval(db, tx, uid, [pendingEvent.id], now);
    rate.consume();
    clearPending();
    tx.update(connectionRef, { status, updatedAt });
    if (status === "accepted") {
      enqueueConnectionEvent(db, tx, pairId, command.requestId, uid, targetUid, "connectionAccepted", now);
    }
    return { status, requestId: command.requestId };
  });
  if (result === "ineligible") throw unavailableTarget();
  if (result === "too-many") throw new HttpsError("resource-exhausted", "동행 기록이 많아 이번 요청에서 자격을 확인하지 못했습니다.");
  return result;
}

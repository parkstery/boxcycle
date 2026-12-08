import { Timestamp, type DocumentSnapshot, type Firestore, type Transaction } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import { BASIC_INTRO_HUB_SEEDS } from "../basicIntroHubSeeds.js";
import { isDiscardableRideRecord } from "../rideRecordPolicy.js";
import { assertAccountAvailable, invalidInput, isUid, isUuid, readRateLimit, stableId, unavailableTarget } from "./socialActions.js";
import { canUseInviteTrail, chooseInviteTrail, type InviteTrailChoice, type TrailBinding } from "./trailInviteJoin.js";
import { prepareInboxRemoval } from "./socialInboxStore.js";
import { requireSocialConsent } from "./socialConsent.js";

const DAY = 86_400_000;
const TEMPLATES = new Set(["rideTogether", "laterToday", "thisWeekend"]);
const ACTIONS = new Set(["createTrailInvite", "getTrailInvite", "respondTrailInvite", "resolveTrailInviteJoin", "sendKudos"]);
const HASH = /^[a-f0-9]{64}$/u;
type InviteStatus = "pending" | "accepted" | "declined" | "expired";
type Invite = {
  participantUids: string[];
  senderUid: string;
  recipientUid: string;
  connectionRequestId: string;
  publicationId: string;
  requestedTrailId: string | null;
  preferred: TrailBinding | null;
  bound: TrailBinding | null;
  templateId: string | null;
  scheduledAt: number | null;
  status: InviteStatus;
  createdAt: Timestamp;
  expiresAt: Timestamp;
  joinUntil?: Timestamp;
};
type InviteCooldown = { senderUid: string; untilMs: number };

export function isTrailSocialAction(action: unknown): boolean {
  return typeof action === "string" && ACTIONS.has(action);
}

function isDocumentId(value: unknown): value is string {
  return typeof value === "string" && !!value && value === value.trim() && !value.includes("/")
    && value !== "." && value !== ".." && !/^__.*__$/u.test(value) && Buffer.byteLength(value) <= 1500;
}

function isTrailId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{1,64}$/u.test(value) && value !== "default";
}

function decodeInviteInput(input: Record<string, unknown>) {
  const keys = ["action", "targetUid", "requestId", "publicationId", "preferredTrailId", "templateId", "scheduledAt"];
  const { publicationId, preferredTrailId, templateId, scheduledAt } = input;
  if (Object.keys(input).some((key) => !keys.includes(key)) || !isDocumentId(publicationId)
    || (preferredTrailId !== undefined && !isTrailId(preferredTrailId))
    || (templateId !== undefined && (typeof templateId !== "string" || !TEMPLATES.has(templateId)))
    || (scheduledAt !== undefined && (typeof scheduledAt !== "number" || !Number.isSafeInteger(scheduledAt)
      || scheduledAt <= 0 || scheduledAt >= 253_402_300_800_000 - 32 * DAY))) throw invalidInput();
  return { publicationId, requestedTrailId: preferredTrailId ?? null, templateId: templateId ?? null, scheduledAt: scheduledAt ?? null };
}

export function isPublicInvitePublication(pub: DocumentSnapshot): boolean {
  return pub.exists ? pub.get("status") === "published" : BASIC_INTRO_HUB_SEEDS.some((seed) => seed.id === pub.id);
}

async function readPublication(db: Firestore, tx: Transaction, id: string) {
  const pub = await tx.get(db.doc(`routePublications/${id}`));
  const basic = BASIC_INTRO_HUB_SEEDS.find((seed) => seed.id === id);
  if (!isPublicInvitePublication(pub)) throw unavailableTarget();
  const title: unknown = pub.get("publicTitle") ?? basic?.title;
  const distance: unknown = pub.get("distanceMeters") ?? basic?.distanceMeters;
  return {
    title: typeof title === "string" ? title.slice(0, 80) : "",
    distanceKm: typeof distance === "number" && Number.isFinite(distance) ? distance / 1000 : null,
  };
}

async function readPair(db: Firestore, tx: Transaction, uid: string, target: string) {
  if (!isUid(target) || target === uid) throw invalidInput();
  await assertAccountAvailable(db, tx, target);
  const consent = await requireSocialConsent(db, tx, uid, target);
  const participantUids = [uid, target].sort();
  const pairId = stableId(...participantUids);
  const [connection, block] = await tx.getAll(db.doc(`socialConnections/${pairId}`), db.doc(`userBlocks/${pairId}`));
  if (connection.get("status") !== "accepted" || block.get("blockedByUids")?.length) throw unavailableTarget();
  const connectionRequestId: unknown = connection.get("requestId");
  if (!isUuid(connectionRequestId)) throw unavailableTarget();
  return { pairId, participantUids, connectionRequestId, consent };
}

function inviteView(id: string, invite: Invite, now: number) {
  return {
    inviteId: id, senderUid: invite.senderUid, recipientUid: invite.recipientUid, publicationId: invite.publicationId,
    templateId: invite.templateId, scheduledAt: invite.scheduledAt, expiresAt: invite.expiresAt.toMillis(),
    status: invite.status === "pending" && now >= invite.expiresAt.toMillis() ? "expired" : invite.status,
    joinUntil: invite.joinUntil?.toMillis() ?? null,
  };
}

function emit(db: Firestore, tx: Transaction, type: string, subjectId: string, actorUid: string, recipientUid: string, now: number) {
  tx.create(db.doc(`socialOutbox/${stableId(type, subjectId)}`), {
    type, subjectId, actorUid, recipientUid, participantUids: [actorUid, recipientUid],
    createdAt: Timestamp.fromMillis(now), expiresAt: Timestamp.fromMillis(now + 30 * DAY),
  });
}

async function createInvite(db: Firestore, tx: Transaction, uid: string, input: Record<string, unknown>, now: number) {
  if (!isUid(input.targetUid) || !isUuid(input.requestId)) throw invalidInput();
  const recipientUid = input.targetUid;
  const args = decodeInviteInput(input);
  const pair = await readPair(db, tx, uid, recipientUid);
  await readPublication(db, tx, args.publicationId);
  const id = stableId(uid, input.requestId);
  const ref = db.doc(`trailInvites/${id}`);
  const lockRef = db.doc(`socialInvitePairs/${pair.pairId}`);
  const [prior, lock, settings] = await tx.getAll(ref, lockRef, db.doc(`socialSettings/${recipientUid}`));
  const existing = prior.data() as Invite | undefined;
  if (existing) {
    if (existing.recipientUid !== recipientUid || Object.entries(args).some(([key, value]) => prior.get(key) !== value)) throw invalidInput();
    if (existing.connectionRequestId !== pair.connectionRequestId || existing.createdAt.toMillis() < pair.consent) throw unavailableTarget();
    return inviteView(id, existing, now);
  }
  if (args.scheduledAt !== null && args.scheduledAt <= now) throw invalidInput();
  if (settings.get("receiveTrailInvites") === false) throw unavailableTarget();
  const cooldowns = ((lock.get("cooldowns") as InviteCooldown[] | undefined) ?? []).filter((row) => row.untilMs > now);
  if (cooldowns.some((row) => row.senderUid === uid)) throw unavailableTarget();
  const activeId: unknown = lock.get("inviteId");
  if (typeof activeId === "string") {
    const active = (await tx.get(db.doc(`trailInvites/${activeId}`))).data() as Invite | undefined;
    if (active?.status === "pending" && active.connectionRequestId === pair.connectionRequestId
      && active.createdAt.toMillis() >= pair.consent && active.expiresAt.toMillis() > now) {
      throw new HttpsError("already-exists", "응답 대기 중인 Trail 초대가 있습니다.");
    }
  }
  let preferred: TrailBinding | null = null;
  if (args.requestedTrailId) {
    const trail = await tx.get(db.doc(`trails/${args.requestedTrailId}`));
    if (!canUseInviteTrail(trail, args.publicationId) || !trail.createTime) throw unavailableTarget();
    preferred = { id: trail.id, generation: trail.createTime };
  }
  const rate = await readRateLimit(db, tx, uid, "createTrailInvite", now);
  const expires = args.scheduledAt ?? now + 14 * DAY;
  const invite: Invite = {
    ...args, participantUids: pair.participantUids, connectionRequestId: pair.connectionRequestId,
    senderUid: uid, recipientUid, preferred, bound: null,
    status: "pending", createdAt: Timestamp.fromMillis(now), expiresAt: Timestamp.fromMillis(expires),
  };
  rate.consume();
  tx.create(ref, { ...invite, deleteAt: Timestamp.fromMillis(expires + 32 * DAY) });
  tx.set(lockRef, { inviteId: id, participantUids: pair.participantUids, cooldowns });
  emit(db, tx, "trailInvite", id, uid, recipientUid, now);
  return inviteView(id, invite, now);
}

function readChoice(input: Record<string, unknown>): InviteTrailChoice | null {
  const { expectedTrailId, alternateTrailId, newTrail } = input;
  if (expectedTrailId === undefined && alternateTrailId === undefined && newTrail === undefined) return null;
  if (!isTrailId(expectedTrailId)) throw invalidInput();
  if (newTrail === true && alternateTrailId === undefined) return { expectedTrailId, newTrail };
  if (isTrailId(alternateTrailId) && newTrail === undefined) return { expectedTrailId, alternateTrailId };
  throw invalidInput();
}

async function handleInvite(
  db: Firestore, tx: Transaction, uid: string, input: Record<string, unknown>, now: number,
) {
  const id = input.inviteId;
  if (typeof id !== "string" || !HASH.test(id)) throw invalidInput();
  const ref = db.doc(`trailInvites/${id}`);
  const invite = (await tx.get(ref)).data() as Invite | undefined;
  if (!invite || !invite.participantUids.includes(uid)) throw unavailableTarget();
  const target = invite.senderUid === uid ? invite.recipientUid : invite.senderUid;
  const pair = await readPair(db, tx, uid, target);
  if (pair.connectionRequestId !== invite.connectionRequestId || invite.createdAt.toMillis() < pair.consent) throw unavailableTarget();
  const publication = await readPublication(db, tx, invite.publicationId);
  if (input.action === "getTrailInvite") return inviteView(id, invite, now);
  if (input.action === "respondTrailInvite") {
    if (uid !== invite.recipientUid) throw unavailableTarget();
    if (input.response !== "accept" && input.response !== "decline") throw invalidInput();
    const status = input.response === "accept" ? "accepted" : "declined";
    if (invite.status === status || invite.status === "expired") return inviteView(id, invite, now);
    if (invite.status !== "pending") throw unavailableTarget();
    const lockRef = db.doc(`socialInvitePairs/${pair.pairId}`);
    const lock = await tx.get(lockRef);
    const outcome = now >= invite.expiresAt.toMillis() ? "expired" : status;
    const rate = await readRateLimit(db, tx, uid, "respondTrailInvite", now);
    const clearPending = await prepareInboxRemoval(db, tx, uid, [stableId("trailInvite", id)], now);
    const joinUntil = outcome === "accepted"
      ? Timestamp.fromMillis(invite.scheduledAt === null ? now + DAY : invite.scheduledAt + 2 * 60 * 60 * 1000)
      : undefined;
    rate.consume();
    clearPending();
    tx.update(ref, { status: outcome, updatedAt: Timestamp.fromMillis(now), ...(joinUntil ? { joinUntil } : {}) });
    if (lock.get("inviteId") === id) {
      const cooldowns = ((lock.get("cooldowns") as InviteCooldown[] | undefined) ?? []).filter((row) => row.untilMs > now);
      if (outcome === "declined") cooldowns.push({ senderUid: invite.senderUid, untilMs: now + 7 * DAY });
      tx.update(lockRef, { inviteId: null, cooldowns });
    }
    if (outcome === "accepted") emit(db, tx, "trailInviteAccepted", id, uid, invite.senderUid, now);
    return inviteView(id, { ...invite, status: outcome, joinUntil }, now);
  }
  if (invite.status !== "accepted" || !invite.joinUntil || now >= invite.joinUntil.toMillis()) throw unavailableTarget();
  const choice = readChoice(input);
  const joinRate = await readRateLimit(db, tx, uid, "resolveTrailInviteJoin", now);
  const selected = await chooseInviteTrail(
    db, tx, uid, invite.senderUid, invite.publicationId, publication, invite.bound, invite.preferred, choice, now,
  );
  const changed = selected.binding && invite.bound?.id !== selected.trailId;
  const changeRate = changed && invite.bound ? await readRateLimit(db, tx, uid, "changeInviteTrail", now) : null;
  joinRate.consume();
  changeRate?.consume();
  if (changed) {
    selected.create?.();
    tx.update(ref, { bound: selected.binding, updatedAt: Timestamp.fromMillis(now) });
  }
  return { status: selected.status, trailId: selected.trailId, publicationId: invite.publicationId };
}

async function sendKudos(db: Firestore, tx: Transaction, uid: string, input: Record<string, unknown>, now: number) {
  if (!isUuid(input.rideId)) throw invalidInput();
  const ride: DocumentSnapshot = await tx.get(db.doc(`rides/${input.rideId}`));
  const target: unknown = ride.get("userId");
  if (!isUid(target) || target === uid || ride.get("status") !== "completed"
    || isDiscardableRideRecord(ride.get("distanceMeters"), ride.get("elapsedSec"), ride.get("intervalWorkouts"))) throw unavailableTarget();
  const pair = await readPair(db, tx, uid, target);
  const kudosId = stableId(input.rideId, uid);
  const ref = db.doc(`kudos/${kudosId}`);
  if ((await tx.get(ref)).exists) return { kudosId };
  const rate = await readRateLimit(db, tx, uid, "sendKudos", now);
  rate.consume();
  tx.create(ref, {
    rideId: input.rideId, senderUid: uid, recipientUid: target, participantUids: pair.participantUids,
    connectionRequestId: pair.connectionRequestId,
    createdAt: Timestamp.fromMillis(now),
  });
  emit(db, tx, "kudos", kudosId, uid, target, now);
  return { kudosId };
}

export function executeTrailSocialAction(db: Firestore, uid: string, input: Record<string, unknown>, now = Date.now()) {
  if (!isTrailSocialAction(input.action)) throw invalidInput();
  return db.runTransaction(async (tx) => {
    await assertAccountAvailable(db, tx, uid);
    if (input.action === "createTrailInvite") return createInvite(db, tx, uid, input, now);
    if (input.action === "sendKudos") return sendKudos(db, tx, uid, input, now);
    return handleInvite(db, tx, uid, input, now);
  });
}

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { hostFor } from "../../scripts/emulatorPorts.mjs";
import { deleteGuestUidFirestoreData } from "../lib/purgeGuestUsersCore.js";
import { projectSocialInboxEvent, purgeExpiredSocialInbox } from "../lib/social/socialInboxProjection.js";
import { removeSocialActorInboxItems } from "../lib/social/socialInboxStore.js";

const projectId = "demo-boxcycle-social";
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
for (const host of [authHost, process.env.FIRESTORE_EMULATOR_HOST, process.env.FIREBASE_DATABASE_EMULATOR_HOST]) {
  assert.match(host ?? "", /^(127\.0\.0\.1|localhost):[0-9]+$/, "Only local Firebase emulators may be used");
}
const app = initializeApp({ projectId });
const db = getFirestore(app);
const base = `http://${hostFor("functions")}/${projectId}/asia-northeast3`;
const minute = 60_000;
const trailId = "shared-trail";
const rideGeneration = "shared-trail:1:0";
const now = Date.now();

async function signUp(member, enabled = member) {
  const result = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      returnSecureToken: true,
      ...(member ? { email: `rider-${randomUUID()}@example.com`, password: "demo-password" } : {}),
    }),
  });
  assert.equal(result.status, 200);
  const { localId: uid, idToken: token } = await result.json();
  if (member) await db.doc(`users/${uid}`).set({ nickname: `rider-${uid.slice(0, 7)}` });
  // 회원은 가입 때 생년월일을 넣는다(Chief 12-16) — 기본은 성인
  if (member) await db.doc(`socialSettings/${uid}`).set({ birthDate: "1990-01-01" }, { merge: true });
  if (enabled) await db.doc(`socialSettings/${uid}`).set({ enabled: true, enabledAt: Timestamp.fromMillis(0) }, { merge: true });
  return { uid, token, rideId: randomUUID() };
}

async function call(path, body, user) {
  const response = await fetch(`${base}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(user ? { Authorization: `Bearer ${user.token}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  return { status: response.status, body: await response.json() };
}

const social = (user, data) => call("riderSocial", { data }, user);
const request = (user, target, overrides = {}) => social(user, {
  action: "requestConnection", targetUid: target.uid, rideId: user?.rideId, requestId: randomUUID(), ...overrides,
});
const response = (user, target, requestId, value = "accept") => social(user, {
  action: "respondConnection", targetUid: target.uid, requestId, response: value,
});
const setBlock = (user, target, blocked, requestId = randomUUID()) => social(user, {
  action: "setUserBlock", targetUid: target.uid, blocked, requestId,
});

const defaultRange = { startMs: now - 11 * minute, endMs: now - 5 * minute };
async function evidence(user, options = {}) {
  const { range = defaultRange, generation = rideGeneration, wasGuest = false } = options;
  await db.doc(`socialRideEvidence/${user.rideId}`).set({
    uid: user.uid, trailId, trailGeneration: generation, wasGuest,
    startedAt: Timestamp.fromMillis(range.startMs), endedAt: Timestamp.fromMillis(range.endMs),
    runningIntervals: [range], expiresAt: Timestamp.fromMillis(now + 30 * 24 * 60 * minute),
  });
}

let alice, bob, cara, guest, memberWithoutEvidence;
before(async () => {
  [alice, bob, cara, guest, memberWithoutEvidence] = await Promise.all([
    signUp(true), signUp(true), signUp(true), signUp(false), signUp(true),
  ]);
  await Promise.all([
    evidence(alice), evidence(bob, { range: { ...defaultRange, startMs: defaultRange.startMs + minute } }),
    evidence(guest, { wasGuest: true }),
  ]);
});
after(() => deleteApp(app));

test("authentication, Guest denial and evidence ownership are enforced over HTTP", async () => {
  assert.equal((await request(null, alice, { rideId: alice.rideId })).status, 401);
  assert.equal((await request(guest, alice, { rideId: alice.rideId })).status, 403);
  assert.equal((await request(memberWithoutEvidence, bob)).body.error.status, "FAILED_PRECONDITION");
  assert.equal((await request(memberWithoutEvidence, bob, { rideId: alice.rideId })).status, 400);
  assert.equal((await request(alice, guest)).status, 400);
});

test("old, shorter and same-number different-generation rides fail the eligibility check", async () => {
  await evidence(cara, { generation: "shared-trail:2:0" });
  assert.equal((await request(alice, cara)).status, 400);
  await evidence(cara, { range: { ...defaultRange, startMs: defaultRange.startMs + minute + 1 } });
  assert.equal((await request(alice, cara)).status, 400);
  const old = await signUp(true);
  const oldPartner = await signUp(true);
  const stale = { startMs: now - 31 * 24 * 60 * minute - 6 * minute, endMs: now - 31 * 24 * 60 * minute };
  await Promise.all([evidence(old, { range: stale }), evidence(oldPartner, { range: stale })]);
  assert.equal((await request(old, oldPartner)).status, 400);
  for (let i = 0; i < 4; i++) await request(old, oldPartner);
  assert.equal((await request(old, oldPartner)).status, 429);
});

let acceptedRequestId;
test("reciprocal requests serialize to one connection and only the recipient can consent", async () => {
  const results = await Promise.all([request(alice, bob), request(bob, alice)]);
  assert.deepEqual(results.map(({ status }) => status), [200, 200]);
  const pairs = await db.collection("socialConnections").where("participantUids", "array-contains", alice.uid).get();
  assert.equal(pairs.size, 1);
  const row = pairs.docs[0].data();
  assert.equal(row.status, "pending");
  assert.equal(results[0].body.result.requestId, row.requestId);
  assert.equal(results[1].body.result.requestId, row.requestId);
  const requester = row.requesterUid === alice.uid ? alice : bob;
  const recipient = row.requesterUid === alice.uid ? bob : alice;
  assert.equal((await response(requester, recipient, row.requestId)).status, 400);
  assert.equal((await response(cara, requester, row.requestId)).status, 400);
  const accept = await response(recipient, requester, row.requestId);
  assert.equal(accept.body.result.status, "accepted");
  assert.deepEqual(await response(recipient, requester, row.requestId), accept);
  assert.equal((await response(recipient, requester, row.requestId, "decline")).status, 400);
  assert.equal((await db.collection("socialOutbox").where("subjectId", "==", pairs.docs[0].id).get()).size, 2);
  acceptedRequestId = row.requestId;
});

test("mutual blocks survive a unilateral unblock and accepted connections never return automatically", async () => {
  const firstBlockId = randomUUID();
  assert.equal((await setBlock(alice, bob, true, firstBlockId)).body.result.blocked, true);
  assert.equal((await setBlock(bob, alice, true)).body.result.blocked, true);
  assert.equal((await request(alice, bob)).status, 400);
  assert.equal((await request(bob, alice)).status, 400);
  assert.equal((await response(bob, alice, acceptedRequestId)).status, 400);
  assert.equal((await setBlock(alice, bob, false)).body.result.blocked, false);
  assert.equal((await request(alice, bob)).status, 400);
  assert.equal((await setBlock(bob, alice, false)).body.result.blocked, false);
  assert.equal((await setBlock(alice, bob, true, firstBlockId)).body.result.blocked, false);
  const [row] = (await db.collection("socialConnections").where("participantUids", "array-contains", alice.uid).get()).docs;
  assert.equal(row.get("status"), "inactive");
  const reopened = await request(bob, alice);
  assert.equal(reopened.body.result.status, "pending");
  assert.equal((await response(alice, bob, reopened.body.result.requestId, "decline")).body.result.status, "declined");
});

test("reports are idempotent, rate limited and anonymized during account cleanup", async () => {
  const reporter = await signUp(true);
  const submitted = { action: "submitSocialReport", targetUid: alice.uid, requestId: randomUUID(), reasonCode: "abuse" };
  const first = await social(reporter, submitted);
  assert.equal(first.status, 200);
  assert.deepEqual(await social(reporter, submitted), first);
  assert.equal((await social(reporter, { ...submitted, requestId: randomUUID() })).status, 429);
  for (const target of [bob, cara]) {
    assert.equal((await social(reporter, { ...submitted, targetUid: target.uid, requestId: randomUUID() })).status, 200);
  }
  assert.equal((await social(reporter, {
    ...submitted, targetUid: memberWithoutEvidence.uid, requestId: randomUUID(),
  })).status, 429);
  await db.doc(`accountDeletions/${reporter.uid}`).set({ status: "started" });
  assert.equal((await social(reporter, submitted)).status, 400);
  await deleteGuestUidFirestoreData(db, reporter.uid, {
    openTrailListingsByHostUid: new Map(), trailMembersByUid: new Map(),
    publicationSessionMembersByUid: new Map(), livePublicationRidesByUid: new Map(),
  });
  const stored = (await db.doc(`socialReports/${first.body.result.reportId}`).get()).data();
  assert.equal(stored.anonymized, true);
  assert.equal(stored.reasonCode, "abuse");
  for (const field of ["reporterUid", "subjectUid", "subjectId", "nicknameSnapshot"]) {
    assert.equal(Object.hasOwn(stored, field), false);
  }
  assert.equal((await db.collection("socialRateLimits").where("uid", "==", reporter.uid).get()).empty, true);
  const otherReporter = await signUp(true);
  assert.equal((await social(otherReporter, { ...submitted, requestId: randomUUID() })).status, 200);
  await db.doc(`accountDeletions/${alice.uid}`).set({ status: "started" });
  await deleteGuestUidFirestoreData(db, alice.uid, {
    openTrailListingsByHostUid: new Map(), trailMembersByUid: new Map(),
    publicationSessionMembersByUid: new Map(), livePublicationRidesByUid: new Map(),
  });
  assert.equal((await db.collection("socialRateLimits").where("reportedTargets", "array-contains", alice.uid).get()).empty, true);
  assert.equal((await db.collection("socialConnections").where("participantUids", "array-contains", alice.uid).get()).empty, true);
});

test("activeRide release writes server evidence only when a completed Ride exists", async () => {
  const rider = await signUp(true);
  const trail = db.doc("trails/evidence-trail");
  await trail.set({ visibility: "open", status: "open" });
  const payload = { rideId: rider.rideId, trailId: trail.id };
  assert.equal((await call("activeRide", { ...payload, action: "acquire", rideObservationEnabled: true }, rider)).status, 200);
  assert.equal((await call("activeRide", {
    ...payload, action: "renew", rideObservation: { epoch: 1, running: true },
  }, rider)).status, 200);
  const leaseRef = db.doc(`activeRides/${rider.uid}`);
  const lease = (await leaseRef.get()).data();
  assert.equal(lease.observation.last.epoch, 1);
  // Seed earlier confirmed heartbeats in the local emulator to exercise the production release path.
  const endMs = Date.now() - 1000;
  await leaseRef.update({
    "observation.acquiredAtMs": endMs - 6 * minute,
    "observation.ranges": [{ startMs: endMs - 5 * minute, endMs }],
  });
  await db.doc(`rides/${rider.rideId}`).set({
    userId: rider.uid, trailId: trail.id, status: "completed", distanceMeters: 2500, elapsedSec: 320,
    endedAt: Timestamp.fromMillis(endMs),
  });
  assert.equal((await call("activeRide", { ...payload, action: "release" }, rider)).status, 200);
  const proof = (await db.doc(`socialRideEvidence/${rider.rideId}`).get()).data();
  assert.equal(proof.uid, rider.uid);
  assert.equal(proof.trailGeneration, lease.observation.trailGeneration);
  assert.equal(proof.wasGuest, false);
  assert.equal((await call("activeRide", { ...payload, action: "release" }, rider)).status, 200);
  assert.equal((await social(rider, { action: "setSocialEnabled", enabled: false })).status, 200);
  const nextRide = { ...payload, rideId: randomUUID() };
  assert.equal((await call("activeRide", { ...nextRide, action: "acquire", rideObservationEnabled: true }, rider)).status, 200);
  assert.equal((await leaseRef.get()).get("observation"), null);
  assert.equal((await call("activeRide", { ...nextRide, action: "release" }, rider)).status, 200);
});

const invitePublication = "social-test-publication";
const invitation = (sender, target, overrides = {}) => social(sender, {
  action: "createTrailInvite", targetUid: target.uid, requestId: randomUUID(), publicationId: invitePublication,
  templateId: "rideTogether", ...overrides,
});
const inviteResponse = (user, inviteId, value = "accept") => social(user, {
  action: "respondTrailInvite", inviteId, response: value,
});
const resolveInvite = (user, inviteId, choice = {}) => social(user, {
  action: "resolveTrailInviteJoin", inviteId, ...choice,
});

async function connectedRiders() {
  const [sender, recipient] = await Promise.all([signUp(true), signUp(true)]);
  await Promise.all([evidence(sender), evidence(recipient)]);
  const requested = await request(sender, recipient);
  assert.equal(requested.status, 200);
  assert.equal((await response(recipient, sender, requested.body.result.requestId)).status, 200);
  await db.doc(`routePublications/${invitePublication}`).set({ status: "published", publicTitle: "Social test", distanceMeters: 1500 });
  return [sender, recipient];
}

test("Trail invites enforce connection, public visibility and idempotency; concurrency binds both riders to one Trail", async () => {
  const [sender, recipient] = await connectedRiders();
  const id = randomUUID();
  await db.doc("routePublications/social-private").set({ status: "withdrawn", publicTitle: "Private" });
  assert.equal((await invitation(sender, recipient, { publicationId: "social-private" })).status, 400);
  assert.equal((await invitation(sender, cara)).status, 400);
  assert.equal((await invitation(guest, recipient)).status, 403);
  assert.equal((await invitation(sender, recipient, { templateId: "free text" })).status, 400);
  assert.equal((await invitation(sender, recipient, { message: "free text" })).status, 400);

  const retries = await Promise.all([invitation(sender, recipient, { requestId: id }), invitation(sender, recipient, { requestId: id })]);
  assert.equal(retries[0].status, 200, JSON.stringify(retries[0]));
  assert.deepEqual(retries[0], retries[1]);
  assert.equal((await invitation(sender, recipient)).status, 409);
  const { inviteId } = retries[0].body.result;
  assert.equal((await social(cara, { action: "getTrailInvite", inviteId })).status, 400);
  assert.equal((await inviteResponse(sender, inviteId)).status, 400);
  const accepted = await inviteResponse(recipient, inviteId);
  assert.equal(accepted.body.result.status, "accepted");
  assert.deepEqual(await inviteResponse(recipient, inviteId), accepted);
  const joined = await Promise.all([resolveInvite(sender, inviteId), resolveInvite(recipient, inviteId)]);
  assert.equal(joined[0].body.result?.status, "ready", JSON.stringify(joined));
  assert.deepEqual(joined[0], joined[1]);
  const { trailId } = joined[0].body.result;
  const meta = await db.doc(`trails/${trailId}`).get();
  assert.equal(meta.get("publicationId"), invitePublication);
  assert.ok(Number.isInteger(meta.get("displayNumber")));
  for (const rider of [sender, recipient]) {
    assert.equal((await call("activeRide", { action: "acquire", trailId, rideId: rider.rideId }, rider)).status, 200);
  }
  for (const rider of [sender, recipient]) {
    assert.equal((await call("activeRide", { action: "release", rideId: rider.rideId }, rider)).status, 200);
  }
  assert.equal((await db.collection("socialOutbox").where("subjectId", "==", inviteId).get()).size, 2);
  await db.doc(`routePublications/${invitePublication}`).update({ status: "withdrawn" });
  assert.equal((await resolveInvite(recipient, inviteId)).status, 400);
});

test("a full named Trail allows a shared fallback only within the same publication", async () => {
  const [sender, recipient] = await connectedRiders();
  const full = db.doc("trails/invite-full");
  const fallback = db.doc("trails/invite-fallback");
  const wrong = db.doc("trails/invite-wrong");
  const trail = { publicationId: invitePublication, status: "open", visibility: "open", displayNumber: 23 };
  await Promise.all([
    full.set(trail), fallback.set({ ...trail, displayNumber: 24 }), wrong.set({ ...trail, publicationId: "other" }),
    full.collection("admissionSeats").doc("capacity").set({ allocated: 40 }),
  ]);
  const sent = await invitation(sender, recipient, { preferredTrailId: full.id });
  assert.equal(sent.status, 200, JSON.stringify(sent));
  const { inviteId } = sent.body.result;
  assert.equal((await inviteResponse(recipient, inviteId)).status, 200);
  assert.equal((await resolveInvite(recipient, inviteId)).body.result.status, "full");
  assert.equal((await call("activeRide", {
    action: "acquire", trailId: full.id, rideId: recipient.rideId,
  }, recipient)).body.error.details.reason, "trail-full");
  assert.equal((await resolveInvite(recipient, inviteId, { expectedTrailId: full.id, alternateTrailId: wrong.id })).status, 400);
  const selected = await resolveInvite(recipient, inviteId, { expectedTrailId: full.id, alternateTrailId: fallback.id });
  assert.equal(selected.body.result.trailId, fallback.id);
  assert.deepEqual(await resolveInvite(sender, inviteId, { expectedTrailId: full.id, newTrail: true }), selected);
});

test("expired or declined invites cannot be accepted and a declined sender waits seven days", async () => {
  const [sender, recipient] = await connectedRiders();
  const first = (await invitation(sender, recipient, { scheduledAt: Date.now() + minute })).body.result;
  await db.doc(`trailInvites/${first.inviteId}`).update({ expiresAt: Timestamp.fromMillis(Date.now() - 1) });
  assert.equal((await inviteResponse(recipient, first.inviteId)).body.result.status, "expired");
  const next = (await invitation(sender, recipient)).body.result;
  assert.equal((await inviteResponse(recipient, next.inviteId, "decline")).body.result.status, "declined");
  assert.equal((await inviteResponse(recipient, next.inviteId)).status, 400);
  assert.equal((await invitation(sender, recipient)).status, 400);
  assert.equal((await invitation(recipient, sender)).status, 200);
});

test("an invite sent without a Trail reuses the sender's live Trail on the same course", async () => {
  const [sender, recipient] = await connectedRiders();
  const sent = (await invitation(sender, recipient)).body.result;
  const trail = db.doc("trails/invite-running");
  await trail.set({ publicationId: invitePublication, status: "open", visibility: "open", displayNumber: 71 });
  assert.equal((await call("activeRide", { action: "acquire", trailId: trail.id, rideId: sender.rideId }, sender)).status, 200);
  try {
    assert.equal((await inviteResponse(recipient, sent.inviteId)).status, 200);
    assert.equal((await resolveInvite(recipient, sent.inviteId)).body.result.trailId, trail.id);
  } finally {
    assert.equal((await call("activeRide", { action: "release", rideId: sender.rideId }, sender)).status, 200);
  }
});

test("Kudos is limited to a connected rider's completed Ride and remains single across retries", async () => {
  const [sender, recipient] = await connectedRiders();
  const ride = db.doc(`rides/${recipient.rideId}`);
  const send = (actor) => social(actor, { action: "sendKudos", rideId: ride.id });
  await ride.set({ userId: recipient.uid, distanceMeters: 1000, elapsedSec: 300, status: "incomplete" });
  assert.equal((await send(sender)).status, 400);
  await ride.update({ status: "completed" });
  assert.equal((await send(recipient)).status, 400);
  assert.equal((await send(cara)).status, 400);
  const sent = await Promise.all([send(sender), send(sender)]);
  assert.equal(sent[0].status, 200, JSON.stringify(sent));
  assert.deepEqual(sent[0], sent[1]);
  assert.equal((await db.collection("kudos").where("rideId", "==", ride.id).get()).size, 1);
  const pending = (await invitation(sender, recipient)).body.result;
  assert.equal((await setBlock(recipient, sender, true)).status, 200);
  assert.equal((await send(sender)).status, 400);
  assert.equal((await inviteResponse(recipient, pending.inviteId)).status, 400);
  assert.equal((await invitation(sender, recipient)).status, 400);
});

const inboxItems = (user) => db.collection(`socialInbox/${user.uid}/items`);
const inboxMeta = (user) => db.doc(`socialInbox/${user.uid}`);
const badge = (user) => social(user, { action: "getSocialInboxUnreadCount" });
const readItems = (user, ...itemIds) => social(user, { action: "markSocialInboxRead", itemIds });
const setSettings = (user, showInbox, receiveTrailInvites) => social(user, {
  action: "updateSocialSettings", showInbox, receiveTrailInvites,
});

async function eventually(read, description) {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const value = await read();
    if (value) return value;
    await delay(100);
  }
  assert.fail(`Timed out waiting for ${description}`);
}

async function waitNotice(user, type, subjectId) {
  return eventually(async () => {
    const result = await inboxItems(user).where("type", "==", type).get();
    return result.docs.find((row) => !subjectId || row.get("subjectId") === subjectId);
  }, type);
}

async function kudosForInbox(sender, recipient) {
  const rideId = randomUUID();
  await db.doc(`rides/${rideId}`).set({
    userId: recipient.uid, distanceMeters: 2000, elapsedSec: 400, status: "completed",
  });
  const result = await social(sender, { action: "sendKudos", rideId });
  assert.equal(result.status, 200, JSON.stringify(result));
  return result.body.result.kudosId;
}

test("outbox delivery is exactly once, marking is owner-scoped and acceptance replaces the pending notice", async () => {
  const [sender, recipient] = await Promise.all([signUp(true), signUp(true)]);
  await Promise.all([evidence(sender), evidence(recipient)]);
  const sent = await request(sender, recipient);
  assert.equal(sent.status, 200);
  const pending = await waitNotice(recipient, "connectionRequest").catch(async (error) => {
    const events = await db.collection("socialOutbox")
      .where("requestId", "==", sent.body.result.requestId).get();
    const states = events.docs.map((row) => row.get("projectionStatus") ?? "unprocessed");
    throw new Error(`${error.message}; outbox projection: ${states.join(", ") || "missing"}`, { cause: error });
  });
  assert.equal(pending.get("requestId"), sent.body.result.requestId);
  assert.equal(await projectSocialInboxEvent(db, pending.id), false);
  assert.equal((await inboxItems(recipient).get()).size, 1);
  assert.equal((await badge(recipient)).body.result.unreadCount, 1);
  assert.equal((await badge(guest)).status, 403);
  assert.equal((await readItems(sender, pending.id)).body.result.marked, 0);
  assert.equal((await readItems(recipient, pending.id, pending.id)).body.result.marked, 1);
  assert.equal((await readItems(recipient, pending.id)).body.result.marked, 0);
  assert.equal((await badge(recipient)).body.result.unreadCount, 0);
  assert.equal((await response(recipient, sender, sent.body.result.requestId)).status, 200);
  assert.equal((await pending.ref.get()).exists, false);
  assert.equal((await inboxMeta(recipient).get()).get("itemCount"), 0);
  const accepted = await waitNotice(sender, "connectionAccepted");
  assert.equal(accepted.get("actorUid"), recipient.uid);
});

test("settings, self-events and blocks suppress delivery, including retry and re-enable", async () => {
  const [sender, recipient] = await connectedRiders();
  assert.equal((await setSettings(recipient, false, false)).status, 200);
  assert.equal((await invitation(sender, recipient)).status, 400);
  const hiddenId = await kudosForInbox(sender, recipient);
  await eventually(async () => {
    const rows = await db.collection("socialOutbox").where("subjectId", "==", hiddenId).get();
    return rows.docs[0]?.get("projectionStatus") === "ignored";
  }, "hidden event");
  assert.equal((await inboxItems(recipient).get()).empty, true);
  await setSettings(recipient, true, true);
  const self = randomUUID().replaceAll("-", "").repeat(2);
  await db.doc(`socialOutbox/${self}`).set({
    type: "kudos", actorUid: recipient.uid, recipientUid: recipient.uid, subjectId: hiddenId,
    createdAt: Timestamp.now(), expiresAt: Timestamp.fromMillis(Date.now() + minute),
  });
  await eventually(async () => (await db.doc(`socialOutbox/${self}`).get()).get("projectionStatus") === "ignored", "self suppression");
  const pending = await waitNotice(recipient, "kudos", await kudosForInbox(sender, recipient));
  assert.equal((await inboxItems(recipient).get()).size, 1);
  assert.equal((await setBlock(recipient, sender, true)).status, 200);
  assert.equal((await pending.ref.get()).exists, false);
  assert.equal((await inboxMeta(recipient).get()).get("unreadCount"), 0);
  assert.equal((await inboxItems(sender).where("actorUid", "==", recipient.uid).get()).empty, true);
  assert.equal(await projectSocialInboxEvent(db, pending.id), false);
  assert.equal((await inboxItems(recipient).get()).empty, true);
});

test("expired items stop counting immediately and withdrawal removes published invite notices", async () => {
  const [sender, recipient] = await connectedRiders();
  const first = (await invitation(sender, recipient)).body.result;
  const pending = await waitNotice(recipient, "trailInvite", first.inviteId);
  const past = Timestamp.fromMillis(Date.now() - 1);
  await db.doc(`trailInvites/${first.inviteId}`).update({ expiresAt: past });
  await pending.ref.update({ expiresAt: past });
  assert.equal((await badge(recipient)).body.result.unreadCount, 0);
  assert.ok(await purgeExpiredSocialInbox(db) >= 1);
  assert.equal((await pending.ref.get()).exists, false);
  assert.equal((await inboxMeta(recipient).get()).get("itemCount"), 0);

  const newer = (await invitation(sender, recipient)).body.result;
  const recognized = await waitNotice(recipient, "trailInvite", newer.inviteId);
  await db.doc(`routePublications/${invitePublication}`).update({ status: "withdrawn" });
  await eventually(async () => !(await recognized.ref.get()).exists, "withdrawal cleanup");
  assert.equal((await badge(recipient)).body.result.unreadCount, 0);
});

test("inbox cap evicts the oldest item and actor cleanup decrements another rider's unread count", async () => {
  const [sender, recipient] = await connectedRiders();
  const batch = db.batch();
  const createdAt = Date.now() - minute;
  for (let index = 0; index < 100; index++) {
    batch.set(inboxItems(recipient).doc(`fixture-${index}`), {
      inboxScope: "socialInbox", actorUid: "another-rider", type: "kudos",
      createdAt: Timestamp.fromMillis(createdAt + index),
      expiresAt: Timestamp.fromMillis(createdAt + 2 * minute), readAt: null,
    });
  }
  batch.set(inboxMeta(recipient), { itemCount: 100, unreadCount: 100 });
  await batch.commit();
  const latest = await waitNotice(recipient, "kudos", await kudosForInbox(sender, recipient));
  assert.equal((await inboxItems(recipient).doc("fixture-0").get()).exists, false);
  assert.equal((await inboxItems(recipient).get()).size, 100);
  assert.equal((await inboxMeta(recipient).get()).get("unreadCount"), 100);
  assert.equal(await removeSocialActorInboxItems(db, sender.uid), 1);
  assert.equal((await latest.ref.get()).exists, false);
  assert.equal((await inboxMeta(recipient).get()).get("unreadCount"), 99);
});

test("missing opt-in and turning social off suppress every incoming contact type", async () => {
  const [sender, recipient, otherSender] = await Promise.all([signUp(true), signUp(true, false), signUp(true)]);
  const unique = { generation: "consent-only:1:0" };
  await Promise.all([evidence(sender, unique), evidence(recipient, unique), evidence(otherSender, unique)]);
  const enable = (member, enabled) => social(member, {
    action: "setSocialEnabled", enabled, ...(enabled ? { adultConfirmed: true } : {}),
  });
  assert.equal((await request(sender, recipient)).status, 400);
  assert.equal((await social(recipient, { action: "setSocialEnabled", enabled: true })).status, 400);
  assert.equal((await enable(recipient, true)).body.result.enabled, true);
  const choices = await social(sender, { action: "listSocialRidePeers" });
  assert.ok(choices.body.result.peers.some((peer) => peer.uid === recipient.uid && peer.rideId === sender.rideId));
  const pending = await request(sender, recipient);
  assert.equal(pending.status, 200);
  await waitNotice(recipient, "connectionRequest");
  assert.equal((await enable(recipient, false)).body.result.enabled, false);
  assert.equal((await request(otherSender, recipient)).status, 400);
  assert.equal((await request(recipient, otherSender)).status, 400);
  assert.equal((await social(recipient, { action: "listSocialRidePeers" })).status, 400);
  assert.equal((await response(recipient, sender, pending.body.result.requestId)).status, 400);
  assert.equal((await inboxItems(recipient).get()).empty, true);
  assert.equal((await enable(recipient, true)).status, 200);
  assert.equal((await response(recipient, sender, pending.body.result.requestId)).status, 400);
  const next = await request(sender, recipient);
  assert.equal((await response(recipient, sender, next.body.result.requestId)).status, 200);
  const rideId = randomUUID();
  await db.doc(`rides/${rideId}`).set({
    userId: recipient.uid, status: "completed", distanceMeters: 2000, elapsedSec: 400, endedAt: Timestamp.now(),
  });
  assert.equal((await social(sender, { action: "getSocialKudosRide", targetUid: recipient.uid })).body.result.rideId, rideId);
  await enable(recipient, false);
  assert.equal((await invitation(sender, recipient)).status, 400);
  assert.equal((await social(sender, { action: "sendKudos", rideId })).status, 400);
  assert.equal((await badge(recipient)).body.result.unreadCount, 0);
  assert.equal((await inboxItems(recipient).get()).empty, true);
});

test("birth date is required, gates signup at 16 and becomes fixed once signup is complete", async () => {
  const year = new Date().getUTCFullYear();
  const rider = await signUp(true, false);
  await db.doc(`socialSettings/${rider.uid}`).delete();
  await db.doc(`users/${rider.uid}`).delete();
  const enable = () => social(rider, { action: "setSocialEnabled", enabled: true, adultConfirmed: true });
  assert.equal((await enable()).status, 400);
  assert.equal((await social(rider, { action: "setBirthDate", birthDate: "2001-02-29" })).status, 400);
  const young = await social(rider, { action: "setBirthDate", birthDate: `${year - 15}-01-01` });
  assert.equal(young.status, 400);
  assert.match(young.body.error.message, /만 16세/);
  const teen = await social(rider, { action: "setBirthDate", birthDate: `${year - 17}-01-01` });
  assert.deepEqual(teen.body.result, { birthDate: `${year - 17}-01-01`, chatWriter: false });
  // 가입 마무리(닉네임) 전에는 고칠 수 있다
  const adult = await social(rider, { action: "setBirthDate", birthDate: "1990-05-05" });
  assert.equal(adult.body.result.chatWriter, true);
  await db.doc(`users/${rider.uid}`).set({ nickname: `rider-${rider.uid.slice(0, 7)}` });
  assert.equal((await social(rider, { action: "setBirthDate", birthDate: "1990-05-05" })).status, 200);
  const changed = await social(rider, { action: "setBirthDate", birthDate: "1980-05-05" });
  assert.equal(changed.status, 400);
  assert.match(changed.body.error.message, /바꿀 수 없습니다/);
  assert.equal((await enable()).body.result.enabled, true);
  assert.deepEqual((await social(rider, { action: "getSocialSettings" })).body.result,
    { enabled: true, birthDate: "1990-05-05", chatWriter: true });
  const guest = await signUp(false);
  assert.equal((await social(guest, { action: "setBirthDate", birthDate: "1990-05-05" })).status, 403);
});
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { after, test } from "node:test";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getDefaultRtdbOrNull } from "../rtdbInstances.js";
import { TRAIL_ADMISSION_SEATS_SUBCOLLECTION } from "../trailPaths.js";
import { TRAIL_CHAT_GRACE_MS } from "./openChatCore.js";
import { createOpenChatStore } from "./openChatStore.js";
import { trailChatGeneration } from "./trailChatEndMonitor.js";
import { scheduleChatInviteExpiry, scheduleChatSessionExpiry, trailChatEndMonitor } from "./trailChatEndTasks.js";

const project = process.env.GCLOUD_PROJECT ?? "demo-ride-chat";
assert.ok(project.startsWith("demo-"));
for (const host of [
  process.env.FIRESTORE_EMULATOR_HOST, process.env.FIREBASE_DATABASE_EMULATOR_HOST, process.env.CLOUD_TASKS_EMULATOR_HOST,
]) {
  assert.match(host ?? "", /^(127\.0\.0\.1|localhost):\d+$/);
}
// The Functions emulator uses the demo project ID as the RTDB namespace.
const app = initializeApp({ projectId: project, databaseURL: `https://${project}.firebaseio.com` });
after(async () => { await deleteApp(app); });

test("the task emulator dispatches the deadline without a chat request", { timeout: 50_000 }, async () => {
  const db = getDefaultRtdbOrNull();
  assert.ok(db);
  const trail = getFirestore().collection("trails").doc(randomUUID());
  await trail.create({ status: "open", visibility: "open" });
  const snap = await trail.get();
  assert.ok(snap.createTime);
  const trailKey = { id: trail.id, generation: trailChatGeneration(trail.id, snap.createTime) };
  const seat = trail.collection(TRAIL_ADMISSION_SEATS_SUBCOLLECTION).doc("0");
  const expiresAtMs = Date.now() + 60_000;
  const rider = { uid: "host", rideId: randomUUID(), chatSessionId: "host-tab" };
  const motionId = randomUUID();
  await Promise.all([
    seat.create({ motionId, expiresAtMs }),
    getFirestore().collection("activeRides").doc(rider.uid).set({
      trailId: trail.id, rideId: rider.rideId, seatId: "0", motionId, expiresAtMs,
      observation: { trailGeneration: trailKey.generation, last: { running: true } },
    }),
  ]);
  const store = createOpenChatStore(db);
  const room = await store.joinTrail(trailKey, { uid: "host", member: true }, "host-tab", "online");
  assert.ok(room);
  const key = room.key;
  assert.ok(await store.send(key, "host", "host-tab", "msg", "공유 주행을 마쳤습니다."));
  const monitor = trailChatEndMonitor();
  assert.ok(await monitor.arm({ room: key, trail: trailKey }, rider));
  await seat.update({ expiresAtMs: 0 });
  await monitor.onLeaseReleased(key);

  const before = await store.readState(key);
  assert.ok(before && before.trailEndedAtMs !== null);
  assert.equal(before.sessions[0].exitAtMs, before.trailEndedAtMs + TRAIL_CHAT_GRACE_MS);
  const until = Date.now() + 35_000;
  let closed = false;
  while (Date.now() < until) {
    if ((await store.readState(key))?.closed) { closed = true; break; }
    await delay(300);
  }
  assert.equal(closed, true);
  assert.ok(Date.now() >= before.trailEndedAtMs + TRAIL_CHAT_GRACE_MS);
  assert.equal((await db.ref(`rideChatRooms/${key.id}/messages`).get()).exists(), false);
});

test("a disconnected last participant expires and deletes the room's messages", { timeout: 35_000 }, async () => {
  const db = getDefaultRtdbOrNull();
  assert.ok(db);
  const store = createOpenChatStore(db);
  const trail = { id: randomUUID(), generation: "first" };
  const expiresAt = Date.now() + 4_000;
  const session = "disconnected-host";
  const room = await store.joinTrail(trail, { uid: "host", member: true }, session, "online", expiresAt);
  assert.ok(room);
  assert.ok(await store.send(room.key, "host", session, "msg", "임시 메시지"));
  await scheduleChatSessionExpiry(room.key, expiresAt);
  const until = Date.now() + 25_000;
  while (Date.now() < until && !(await store.readState(room.key))?.closed) await delay(250);
  assert.equal((await store.readState(room.key))?.closed, true);
  assert.ok(Date.now() >= expiresAt);
  assert.equal((await db.ref(`rideChatRooms/${room.key.id}/messages`).get()).exists(), false);
});

test("an invitation expiry task preserves a later revision and deletes the expired revision", { timeout: 35_000 }, async () => {
  const uid = randomUUID();
  const id = randomUUID();
  const ref = getFirestore().doc(`rideChatInvites/${uid}/items/${id}`);
  const firstExpiry = Date.now() + 3_000;
  const laterExpiry = firstExpiry + 4_000;
  await ref.create({ expiresAtMs: firstExpiry });
  await scheduleChatInviteExpiry(uid, id, firstExpiry);
  await ref.update({ expiresAtMs: laterExpiry });
  await scheduleChatInviteExpiry(uid, id, laterExpiry);
  while (Date.now() < laterExpiry) {
    const snapshot = await ref.get();
    if (Date.now() < laterExpiry) assert.equal(snapshot.get("expiresAtMs"), laterExpiry);
    await delay(200);
  }
  const end = Date.now() + 20_000;
  while (Date.now() < end && (await ref.get()).exists) await delay(250);
  assert.equal((await ref.get()).exists, false);
});

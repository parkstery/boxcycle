import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getDefaultRtdbOrNull } from "../rtdbInstances.js";
import { TRAIL_ADMISSION_SEATS_SUBCOLLECTION } from "../trailPaths.js";
import { createOpenChatStore } from "./openChatStore.js";
import {
  createTrailChatEndMonitor, trailChatGeneration, trailChatTaskId, TRAIL_CHAT_MONITORS, type TrailChatTask,
} from "./trailChatEndMonitor.js";

const project = process.env.GCLOUD_PROJECT ?? "demo-ride-chat";
assert.ok(project.startsWith("demo-"));
for (const host of [process.env.FIRESTORE_EMULATOR_HOST, process.env.FIREBASE_DATABASE_EMULATOR_HOST]) {
  assert.match(host ?? "", /^(127\.0\.0\.1|localhost):\d+$/);
}
const app = initializeApp({ projectId: project, databaseURL: `https://${project}-default-rtdb.firebaseio.com` });
const firestore = getFirestore();
const db = getDefaultRtdbOrNull();
assert.ok(db);
after(async () => { await deleteApp(app); });

async function fixture() {
  let now = 1_000;
  const trail = firestore.collection("trails").doc(randomUUID());
  await trail.create({ visibility: "open", status: "open" });
  const checked = await trail.get();
  assert.ok(checked.createTime);
  const trailKey = { id: trail.id, generation: trailChatGeneration(trail.id, checked.createTime) };
  const store = createOpenChatStore(db!, () => now);
  const state = await store.joinTrail(trailKey, { uid: "host", member: true }, "tab", "online");
  assert.ok(state);
  const room = state.key;
  const tasks = new Map<string, TrailChatTask>();
  const monitor = createTrailChatEndMonitor(firestore, store, async (task) => {
    tasks.set(trailChatTaskId(task), task);
  }, () => now);
  const seat = (id: string) => trail.collection(TRAIL_ADMISSION_SEATS_SUBCOLLECTION).doc(id);
  const ride = { uid: "host", rideId: randomUUID(), chatSessionId: "tab" };
  const lease = firestore.collection("activeRides").doc(ride.uid);
  async function start(expiresAtMs: number, running = true) {
    const motionId = randomUUID();
    await Promise.all([
      seat("0").set({ motionId, expiresAtMs }),
      lease.set({
        trailId: trail.id, rideId: ride.rideId, seatId: "0", motionId, expiresAtMs,
        observation: { trailGeneration: trailKey.generation, last: { running } },
      }),
    ]);
  }
  const arm = () => monitor.arm({ room, trail: trailKey }, ride);
  return { room, trail: trailKey, trailRef: trail, seat, store, monitor, tasks, start, arm, lease, tick: (time: number) => { now = time; } };
}

test("only the last lease release emits one event and a task closes an otherwise idle room", { timeout: 25_000 }, async () => {
  const f = await fixture();
  await Promise.all([f.start(2_000), f.seat("1").set({ expiresAtMs: 3_000 })]);
  await f.store.send(f.room, "host", "tab", "initial", "같이 달려요");
  const id = await f.arm();
  assert.ok(id);
  assert.deepEqual([...f.tasks.values()].map(({ atMs }) => atMs), [2_000]);

  f.tick(1_100);
  await f.seat("0").set({ expiresAtMs: 0 });
  await f.monitor.onLeaseReleased(f.room);
  assert.equal((await f.store.readState(f.room))?.trailEndedAtMs, null);

  f.tick(1_200);
  await f.seat("1").set({ expiresAtMs: 0 });
  await Promise.all([f.monitor.onLeaseReleased(f.room), f.monitor.onLeaseReleased(f.room)]);
  const jobs = [...f.tasks.values()].filter(({ phase }) => phase === "expire-chat");
  assert.equal(jobs.length, 1);
  const job = jobs[0];
  assert.equal(job.atMs, 8_200);
  assert.equal((await f.store.readState(f.room))?.sessions[0].exitAtMs, 8_200);
  const event = await firestore.collection(TRAIL_CHAT_MONITORS).doc(id).get();
  assert.equal(event.get("endedAtMs"), 1_200);

  f.tick(8_199);
  await assert.rejects(f.monitor.dispatch(job), /before its deadline/);
  assert.equal((await f.store.readState(f.room))?.closed, false);
  f.tick(8_200);
  // No read, write, or participant action requests the expiry.
  await f.monitor.dispatch(job);
  assert.equal((await f.store.readState(f.room))?.closed, true);
  const messages = await db!.ref(`rideChatRooms/${f.room.id}/messages`).get();
  assert.equal(messages.exists(), false);
  await f.monitor.dispatch(job);
});

test("lease renewal postpones the check and timeout emits a server-confirmed end", { timeout: 25_000 }, async () => {
  const f = await fixture();
  await f.start(2_000);
  assert.ok(await f.arm());
  await f.seat("0").set({ expiresAtMs: 3_500 });
  f.tick(2_000);
  await f.monitor.dispatch([...f.tasks.values()][0]);
  assert.equal((await f.store.readState(f.room))?.trailEndedAtMs, null);
  const next = [...f.tasks.values()].find(({ atMs }) => atMs === 3_500);
  assert.ok(next);
  f.tick(3_500);
  await f.monitor.dispatch(next);
  assert.equal((await f.store.readState(f.room))?.trailEndedAtMs, 3_500);
  assert.ok([...f.tasks.values()].some(({ phase, atMs }) => phase === "expire-chat" && atMs === 10_500));
});

test("a recreated Trail cannot end a room attached to an older Trail generation", { timeout: 25_000 }, async () => {
  const f = await fixture();
  await f.start(2_000);
  assert.ok(await f.arm());
  await f.trailRef.delete();
  await f.trailRef.create({ visibility: "open" });
  f.tick(2_000);
  await f.monitor.dispatch([...f.tasks.values()][0]);
  assert.equal((await f.store.readState(f.room))?.trailEndedAtMs, null);
});

test("staging, stale leases, and replaced seats cannot arm the monitor", { timeout: 25_000 }, async () => {
  const f = await fixture();
  await f.start(2_000, false);
  assert.equal(await f.arm(), null);
  await f.lease.update({ "observation.last.running": true, expiresAtMs: 1_000 });
  assert.equal(await f.arm(), null);
  await f.lease.update({ expiresAtMs: 2_000 });
  await f.seat("0").update({ motionId: "another-rider" });
  assert.equal(await f.arm(), null);
  assert.equal(f.tasks.size, 0);
  await f.start(2_000);
  assert.ok(await f.arm());
  assert.equal(f.tasks.size, 1);
});

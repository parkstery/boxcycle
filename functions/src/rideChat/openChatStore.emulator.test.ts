import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getDefaultRtdbOrNull } from "../rtdbInstances.js";
import { createOpenChat, type ChatTrailKey } from "./openChatCore.js";
import { createOpenChatStore } from "./openChatStore.js";

const project = process.env.GCLOUD_PROJECT ?? "demo-ride-chat";
const databaseHost = process.env.FIREBASE_DATABASE_EMULATOR_HOST ?? "";
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "";
assert.ok(project.startsWith("demo-"));
assert.match(databaseHost, /^(127\.0\.0\.1|localhost):\d+$/);
assert.match(authHost, /^(127\.0\.0\.1|localhost):\d+$/);

const namespace = `${project}-default-rtdb`;
const app = initializeApp({ projectId: project, databaseURL: `https://${namespace}.firebaseio.com` });
const db = getDefaultRtdbOrNull();
assert.ok(db);
after(async () => { await deleteApp(app); });

function fixture(trail: ChatTrailKey | null = null) {
  let now = 0;
  const key = { id: randomUUID(), generation: randomUUID() };
  const seed = createOpenChat(key, trail, { uid: "host", member: true }, "host-tab");
  assert.ok(seed);
  return { key, seed, store: createOpenChatStore(db!, () => now), tick: (time: number) => { now = time; } };
}

test("simultaneous creation elects one host and message retries append once", { timeout: 20_000 }, async () => {
  const { key, seed, store } = fixture();
  const otherSeed = createOpenChat(key, null, { uid: "other", member: true }, "other-tab");
  assert.ok(otherSeed);
  const [first, second] = await Promise.all([store.create(seed), store.create(otherSeed)]);
  assert.equal(first.hostUid, second.hostUid);
  assert.equal(first.sessions.length, 1);
  const host = first.sessions[0];
  const [a, b, c] = await Promise.all([
    store.send(key, host.uid, host.id, "request-a", "같이 달려요"),
    store.send(key, host.uid, host.id, "request-b", "좋아요"),
    store.send(key, host.uid, host.id, "request-a", "같이 달려요"),
  ]);
  assert.ok(a);
  assert.ok(b);
  assert.deepEqual(c, a);
  assert.equal(await store.send(key, host.uid, host.id, "request-a", "다른 내용"), null);
  const messages = await store.readMessages(key, host.uid, host.id);
  assert.deepEqual(messages?.map(({ order }) => order), [0, 1]);
});

test("observer can read, cannot write, and closing physically removes temporary messages", { timeout: 20_000 }, async () => {
  const { key, seed, store } = fixture();
  await store.create(seed);
  await store.apply(key, { type: "join", actor: { uid: "observer", member: true }, sessionId: "observer-tab", mode: "offline" });
  const first = await store.send(key, "host", "host-tab", "initial", "안녕하세요");
  assert.ok(first);
  assert.equal(await store.send(key, "observer", "observer-tab", "unwanted", "실패해야 한다"), null);
  assert.deepEqual(await store.readMessages(key, "observer", "observer-tab"), [first]);
  assert.equal(await store.readMessages(key, "other", "observer-tab"), null);
  await Promise.all([
    store.send(key, "host", "host-tab", "racing-message", "종료와 동시에 전송"),
    store.apply(key, { type: "close", uid: "host", sessionId: "host-tab" }),
  ]);
  assert.equal(await store.readMessages(key, "observer", "observer-tab"), null);
  assert.equal(await store.send(key, "host", "host-tab", "initial", "안녕하세요"), null);
  assert.equal((await store.create(seed)).closed, true);
  const node = (await db.ref(`rideChatRooms/${key.id}/${key.generation}`).get());
  assert.equal(node.child("state/closed").val(), true);
  assert.equal(node.child("messages").exists(), false);
});

test("deadline removes access and messages from the old generation only", { timeout: 20_000 }, async () => {
  const trail = { id: "trail", generation: "trail-1" };
  const { key, seed, store, tick } = fixture(trail);
  await store.create(seed);
  const newer = { ...key, generation: randomUUID() };
  const fresh = createOpenChat(newer, trail, { uid: "host", member: true }, "host-tab");
  assert.ok(fresh);
  await store.create(fresh);
  await store.send(key, "host", "host-tab", "old-msg", "지난 방");
  await store.send(newer, "host", "host-tab", "new-msg", "새 방");
  await store.apply(key, { type: "trail-ended", room: key, trail, endedAtMs: 0 });
  tick(6_999);
  assert.equal((await store.readMessages(key, "host", "host-tab"))?.length, 1);
  tick(7_000);
  assert.equal(await store.readMessages(key, "host", "host-tab"), null);
  assert.equal((await store.readMessages(newer, "host", "host-tab"))?.length, 1);
  assert.equal((await db.ref(`rideChatRooms/${key.id}/${key.generation}/messages`).get()).exists(), false);
});

test("a Trail has one active room and guests can only observe its current generation", { timeout: 20_000 }, async () => {
  const { store } = fixture();
  const trail = { id: "public-trail", generation: randomUUID() };
  const host = { uid: "host", member: true };
  const rider = { uid: "rider", member: true };
  const guest = { uid: "guest", member: false };
  assert.equal(await store.joinTrail(trail, guest, "guest-tab", "offline"), null);
  assert.equal(await store.joinTrail(trail, guest, "guest-tab", "online"), null);

  const [first, second] = await Promise.all([
    store.joinTrail(trail, host, "host-tab", "online"),
    store.joinTrail(trail, rider, "rider-tab", "online"),
  ]);
  assert.ok(first);
  assert.deepEqual(second?.key, first.key);
  assert.equal((await store.readState(first.key))?.sessions.length, 2);
  assert.deepEqual((await store.joinTrail(trail, guest, "guest-tab", "offline"))?.key, first.key);
  const message = await store.send(first.key, host.uid, "host-tab", "initial", "같이 달려요");
  assert.ok(message);
  assert.deepEqual(await store.readMessages(first.key, guest.uid, "guest-tab"), [message]);
  assert.equal(await store.send(first.key, guest.uid, "guest-tab", "guest-msg", "읽기 전용"), null);
  assert.equal(await store.joinTrail(trail, guest, "guest-tab", "online"), null);
  await store.apply(first.key, { type: "leave", uid: rider.uid, sessionId: "rider-tab" });
  assert.equal((await store.apply(first.key, { type: "leave", uid: host.uid, sessionId: "host-tab" }))?.closed, true);
  assert.equal(await store.readMessages(first.key, guest.uid, "guest-tab"), null);
  assert.equal(await store.joinTrail(trail, guest, "guest-tab", "offline"), null);

  const reopened = await store.joinTrail(trail, host, "host-tab", "online");
  assert.ok(reopened);
  assert.equal(reopened.key.id, first.key.id);
  assert.notEqual(reopened.key.generation, first.key.generation);
  assert.equal(await store.readState(first.key), null);
  assert.equal(await store.apply(first.key, { type: "close", uid: host.uid, sessionId: "host-tab" }), null);
  assert.deepEqual(await store.readMessages(reopened.key, host.uid, "host-tab"), []);
  const recreatedTrail = await store.joinTrail({ ...trail, generation: randomUUID() }, host, "host-tab", "online");
  assert.ok(recreatedTrail);
  assert.notEqual(recreatedTrail.key.id, reopened.key.id);
});

test("a signed-in member has no direct RTDB access to the server-owned room path", { timeout: 20_000 }, async () => {
  const { key, seed, store } = fixture();
  await store.create(seed);
  const signup = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: `rider-${randomUUID()}@example.test`, password: "demo-only-secret", returnSecureToken: true }),
  });
  assert.equal(signup.ok, true);
  const { idToken } = await signup.json() as { idToken: string };
  assert.ok(idToken);
  const url = new URL(`http://${databaseHost}/rideChatRooms/${key.id}/${key.generation}.json`);
  url.searchParams.set("ns", namespace);
  url.searchParams.set("auth", idToken);
  for (const method of ["GET", "PUT"]) {
    const response = await fetch(url, { method, ...(method === "PUT" ? { body: "{}" } : {}) });
    assert.equal(response.status, 401);
  }
});

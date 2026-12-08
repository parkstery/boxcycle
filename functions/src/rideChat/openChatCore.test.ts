import assert from "node:assert/strict";
import test from "node:test";
import { applyChatRoomAction, createOpenChat, getChatSessionAccess, type ChatRoom } from "./openChatCore.js";

test("private chat admits only its connected pair and removes participant metadata on revocation", () => {
  const key = { id: "private", generation: "one" };
  const room = createOpenChat(key, null, { uid: "host", member: true }, "host-tab");
  assert.ok(room);
  room.privatePair = { uids: ["host", "peer"], connectionId: "connection" };
  const join = (state: ChatRoom, uid: string, mode: "online" | "offline") => applyChatRoomAction(state, {
    type: "join", actor: { uid, member: true }, sessionId: `${uid}-tab`, mode,
  }, 1);
  assert.equal(getChatSessionAccess(room, "host", "host-tab", 1).canSend, false);
  assert.deepEqual(join(room, "stranger", "online").sessions, room.sessions);
  assert.deepEqual(join(room, "peer", "offline").sessions, room.sessions);
  const joined = join(room, "peer", "online");
  assert.equal(getChatSessionAccess(joined, "host", "host-tab", 1).canSend, true);
  assert.equal(applyChatRoomAction(joined, { type: "revoke-private", connectionId: "stale" }, 1).closed, false);
  const closed = applyChatRoomAction(joined, { type: "revoke-private", connectionId: "connection" }, 1);
  assert.equal(closed.closed, true);
  assert.equal(closed.privatePair, undefined);
  assert.deepEqual(closed.sessions, []);
});

const roomKey = { id: "chat", generation: "chat-1" };
const trail = { id: "trail", generation: "trail-1" };

function create(tiedToTrail = false): ChatRoom {
  const room = createOpenChat(roomKey, tiedToTrail ? trail : null, { uid: "host", member: true }, "host-tab");
  assert.ok(room);
  return room;
}

function join(room: ChatRoom, uid: string, options: { mode?: "online" | "offline"; viaTrail?: typeof trail; id?: string } = {}) {
  return applyChatRoomAction(room, {
    type: "join", actor: { uid, member: true }, mode: options.mode ?? "online",
    sessionId: options.id ?? uid, viaTrail: options.viaTrail,
  }, 0);
}

test("member creation, read-only observers, and last participant closing", () => {
  assert.equal(createOpenChat(roomKey, null, { uid: "guest", member: false }, "guest"), null);
  let room = join(create(), "observer", { mode: "offline" });
  assert.deepEqual(getChatSessionAccess(room, "observer", "observer", 0), { canRead: true, canSend: false });
  const guestJoin = applyChatRoomAction(room, {
    type: "join", actor: { uid: "guest", member: false }, mode: "offline", sessionId: "guest",
  }, 0);
  assert.deepEqual(getChatSessionAccess(guestJoin, "guest", "guest", 0), { canRead: true, canSend: false });
  assert.equal(applyChatRoomAction(guestJoin, {
    type: "join", actor: { uid: "guest", member: false }, sessionId: "guest", mode: "online",
  }, 0), guestJoin);
  assert.equal(applyChatRoomAction(guestJoin, { type: "close", uid: "guest", sessionId: "guest" }, 0), guestJoin);
  room = guestJoin;
  room = applyChatRoomAction(room, { type: "leave", uid: "host", sessionId: "host-tab" }, 1);
  assert.equal(room.closed, true);
  assert.deepEqual(room.sessions, []);
  assert.deepEqual(getChatSessionAccess(room, "observer", "observer", 1), { canRead: false, canSend: false });
  assert.deepEqual(getChatSessionAccess(room, "guest", "guest", 1), { canRead: false, canSend: false });
});

test("host succession uses online entry order and another tab preserves the host", () => {
  let room = join(create(), "observer", { mode: "offline" });
  room = join(join(room, "first"), "second");
  room = join(room, "host", { id: "host-second-tab" });
  room = applyChatRoomAction(room, { type: "leave", uid: "host", sessionId: "host-tab" }, 1);
  assert.equal(room.hostUid, "host");
  room = applyChatRoomAction(room, { type: "leave", uid: "host", sessionId: "host-second-tab" }, 2);
  assert.equal(room.hostUid, "first");
  assert.equal(applyChatRoomAction(room, { type: "close", uid: "second", sessionId: "second" }, 3), room);
  assert.equal(applyChatRoomAction(room, { type: "close", uid: "first", sessionId: "first" }, 4).closed, true);
});

test("only matching Trail-bound online sessions receive the 7-second deadline", () => {
  let room = join(join(create(true), "watch", { mode: "offline", viaTrail: trail }), "direct");
  room = join(room, "trail-peer", { viaTrail: trail });
  const end = { type: "trail-ended", room: roomKey, trail, endedAtMs: 100 } as const;
  assert.equal(applyChatRoomAction(room, { ...end, trail: { ...trail, generation: "old" } }, 100), room);
  assert.equal(applyChatRoomAction(room, { ...end, room: { ...roomKey, generation: "old" } }, 100), room);
  room = applyChatRoomAction(room, end, 100);
  assert.equal(applyChatRoomAction(room, { ...end, endedAtMs: 200 }, 200), room);
  assert.equal(room.sessions.find(({ uid }) => uid === "direct")?.exitAtMs, null);
  assert.equal(room.sessions.find(({ uid }) => uid === "watch")?.exitAtMs, null);
  assert.equal(getChatSessionAccess(room, "host", "host-tab", 7_099).canSend, true);
  assert.equal(getChatSessionAccess(room, "host", "host-tab", 7_100).canRead, false);
  room = applyChatRoomAction(room, { type: "advance" }, 7_100);
  assert.equal(room.hostUid, "direct");
  assert.deepEqual(room.sessions.map(({ uid }) => uid), ["watch", "direct"]);
});

test("keep requires another online member and retains the member across tabs", () => {
  let room = join(join(create(true), "host", { id: "other-tab", viaTrail: trail }), "watch", { mode: "offline" });
  const end = { type: "trail-ended", room: roomKey, trail, endedAtMs: 100 } as const;
  const keep = { type: "keep", uid: "host", sessionId: "host-tab" } as const;
  const alone = applyChatRoomAction(room, end, 100);
  assert.equal(applyChatRoomAction(alone, keep, 101), alone);
  assert.equal(applyChatRoomAction(alone, keep, 7_100).closed, true);
  room = applyChatRoomAction(join(room, "other", { viaTrail: trail }), end, 100);
  room = applyChatRoomAction(room, keep, 101);
  room = applyChatRoomAction(room, { type: "advance" }, 7_100);
  assert.equal(room.hostUid, "host");
  assert.equal(room.sessions.filter((session) => session.uid === "host" && !session.viaTrail).length, 2);
  assert.equal(getChatSessionAccess(room, "other", "other", 7_100).canRead, false);
});

test("late shared-end delivery applies the original deadline and retries cannot reopen a room", () => {
  const room = create(true);
  const ended = applyChatRoomAction(room, { type: "trail-ended", room: roomKey, trail, endedAtMs: 100 }, 7_200);
  assert.equal(ended.closed, true);
  assert.equal(join(ended, "new"), ended);
});

test("changing mode cannot turn a Trail session into an independent session", () => {
  let room = join(create(true), "direct");
  room = applyChatRoomAction(room, { type: "trail-ended", room: roomKey, trail, endedAtMs: 0 }, 0);
  room = join(room, "host", { id: "host-tab", mode: "offline" });
  assert.equal(room.hostUid, "direct");
  assert.equal(join(room, "host", { id: "host-tab" }), room);
});

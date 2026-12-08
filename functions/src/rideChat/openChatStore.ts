import { createHash, randomUUID } from "node:crypto";
import type { Database } from "firebase-admin/database";
import {
  applyChatRoomAction, createOpenChat, getChatSessionAccess,
  type ChatActor, type ChatRoom, type ChatRoomAction, type ChatRoomKey, type ChatSession, type ChatTrailKey,
} from "./openChatCore.js";

const ROOMS = "rideChatRooms";
const TRAIL_ROOM_PREFIX = "trail-";

function trailRoomId(trail: ChatTrailKey): string {
  return TRAIL_ROOM_PREFIX + createHash("sha256").update(JSON.stringify([trail.id, trail.generation])).digest("hex");
}

type ChatMessage = { requestId: string; uid: string; text: string; order: number; sentAtMs: number };
export type ChatSnapshot = {
  mode: ChatSession["mode"]; host: boolean; viaTrail: boolean; exitAtMs: number | null;
  canKeep: boolean; canSend: boolean; shareable: boolean; messages: ChatMessage[];
};
type StoredRoom = {
  state: ChatRoom;
  messages?: Record<string, ChatMessage>;
  nextMessageOrder?: number;
};

function keySegment(value: string): string {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(value)) throw new Error("Invalid chat key segment");
  return value;
}

// RTDB omits null-valued properties and empty arrays when persisting JSON.
function decode(value: unknown): StoredRoom | null {
  const stored = value as StoredRoom | null;
  if (!stored) return null;
  const state = stored.state;
  return {
    ...stored,
    state: {
      ...state,
      trail: state.trail ?? null,
      trailEndedAtMs: state.trailEndedAtMs ?? null,
      hostUid: state.hostUid ?? null,
      sessions: (state.sessions ?? []).map((session) => ({
        ...session,
        onlineOrder: session.onlineOrder ?? null,
        exitAtMs: session.exitAtMs ?? null,
      })),
    },
  };
}

function updateState(stored: StoredRoom, state: ChatRoom): StoredRoom {
  // Retain only the closed generation marker. No message can survive a committed close.
  return state.closed ? { state } : { ...stored, state };
}

function isShareable(room: ChatRoom) {
  return !room.privatePair && (room.trail === null || room.trailEndedAtMs !== null);
}

export function createOpenChatStore(db: Database, clock: () => number = Date.now) {
  function extendSession(state: ChatRoom, uid: string, sessionId: string, expiresAtMs?: number): ChatRoom {
    if (expiresAtMs === undefined) return state;
    return {
      ...state,
      sessions: state.sessions.map((session) => session.id === sessionId && session.uid === uid
        ? { ...session, expiresAtMs: Math.max(expiresAtMs, session.expiresAtMs ?? 0) } : session),
    };
  }

  function ref(key: ChatRoomKey) {
    const root = db.ref(`${ROOMS}/${keySegment(key.id)}`);
    return key.id.startsWith(TRAIL_ROOM_PREFIX) ? root : root.child(keySegment(key.generation));
  }

  async function transact(
    key: ChatRoomKey, update: (stored: StoredRoom | null, nowMs: number) => StoredRoom | null,
  ): Promise<StoredRoom | null> {
    // Returning null when the cache is cold still lets RTDB retry against the actual server value.
    const result = await ref(key).transaction((value) => {
      const stored = decode(value);
      if (stored && stored.state.key.generation !== key.generation) return undefined;
      return update(stored, clock());
    }, undefined, false);
    const stored = decode(result.snapshot.val());
    return stored?.state.key.generation === key.generation ? stored : null;
  }

  return {
    async readTrailState(trail: ChatTrailKey): Promise<ChatRoom | null> {
      const state = (await db.ref(`${ROOMS}/${trailRoomId(trail)}/state`).get()).val();
      return decode(state ? { state } : null)?.state ?? null;
    },

    async readState(key: ChatRoomKey): Promise<ChatRoom | null> {
      const state = (await ref(key).child("state").get()).val();
      return state?.key?.generation === key.generation ? decode({ state })?.state ?? null : null;
    },

    async create(initial: ChatRoom): Promise<ChatRoom> {
      if (initial.key.id.startsWith(TRAIL_ROOM_PREFIX)) throw new Error("Use joinTrail for a Trail room");
      const stored = await transact(initial.key, (current) => current ?? { state: initial });
      if (!stored) throw new Error("Chat room initialization did not commit");
      return stored.state;
    },

    async joinInvited(
      key: ChatRoomKey, actor: ChatActor, sessionId: string, inviterUid: string, expiresAtMs: number,
    ): Promise<boolean> {
      if (!actor.member) return false;
      const stored = await transact(key, (current, nowMs) => {
        if (!current) return null;
        const state = applyChatRoomAction(current.state, { type: "advance" }, nowMs);
        if (!state.sessions.some((session) => session.uid === inviterUid && session.mode === "online")) {
          return updateState(current, state);
        }
        const joined = applyChatRoomAction(state, { type: "join", actor, sessionId, mode: "online" }, nowMs);
        return updateState(current, extendSession(joined, actor.uid, sessionId, expiresAtMs));
      });
      return !!stored && getChatSessionAccess(stored.state, actor.uid, sessionId, clock()).canSend;
    },

    async joinOpenRoom(
      key: ChatRoomKey, actor: ChatActor, sessionId: string, mode: ChatSession["mode"], expiresAtMs: number,
    ): Promise<boolean> {
      const stored = await transact(key, (current, nowMs) => {
        if (!current) return null;
        const state = applyChatRoomAction(current.state, { type: "advance" }, nowMs);
        if (!isShareable(state)) return updateState(current, state);
        const joined = applyChatRoomAction(state, { type: "join", actor, sessionId, mode }, nowMs);
        return updateState(current, extendSession(joined, actor.uid, sessionId, expiresAtMs));
      });
      return !!stored && isShareable(stored.state) && getChatSessionAccess(stored.state, actor.uid, sessionId, clock()).canRead;
    },

    // The caller checks access to the Public Trail and derives its generation on the server.
    async joinTrail(
      trail: ChatTrailKey, actor: ChatActor, sessionId: string, mode: ChatSession["mode"], expiresAtMs?: number,
    ): Promise<ChatRoom | null> {
      if (!actor.member && mode === "online") return null;
      const key = { id: trailRoomId(trail), generation: randomUUID() };
      const action = { type: "join", actor, sessionId, mode, viaTrail: trail } as const;
      const result = await ref(key).transaction((value) => {
        const current = decode(value);
        const nowMs = clock();
        if (current) {
          const state = applyChatRoomAction(current.state, action, nowMs);
          if (!state.closed || mode === "offline") return updateState(current, extendSession(state, actor.uid, sessionId, expiresAtMs));
        }
        if (mode === "offline") return null;
        const state = createOpenChat(key, trail, actor, sessionId);
        return state ? { state: extendSession(state, actor.uid, sessionId, expiresAtMs) } : null;
      }, undefined, false);
      const state = decode(result.snapshot.val())?.state;
      return state && getChatSessionAccess(state, actor.uid, sessionId, clock()).canRead ? state : null;
    },

    async renewSession(key: ChatRoomKey, uid: string, sessionId: string, expiresAtMs: number): Promise<boolean> {
      const stored = await transact(key, (current, nowMs) => {
        if (!current) return null;
        const state = applyChatRoomAction(current.state, { type: "advance" }, nowMs);
        return updateState(current, extendSession(state, uid, sessionId, expiresAtMs));
      });
      return !!stored && getChatSessionAccess(stored.state, uid, sessionId, clock()).canRead;
    },

    async changeMode(key: ChatRoomKey, actor: ChatActor, sessionId: string, mode: ChatSession["mode"]): Promise<boolean> {
      const stored = await transact(key, (current, nowMs) => {
        if (!current) return null;
        const state = applyChatRoomAction(current.state, { type: "advance" }, nowMs);
        if (!getChatSessionAccess(state, actor.uid, sessionId, nowMs).canRead) return updateState(current, state);
        return updateState(current, applyChatRoomAction(state, { type: "join", actor, sessionId, mode }, nowMs));
      });
      return !!stored && (stored.state.closed || stored.state.sessions.some((session) =>
        session.id === sessionId && session.uid === actor.uid && session.mode === mode));
    },

    watch(key: ChatRoomKey, uid: string, sessionId: string, emit: (view: ChatSnapshot | null) => void, fail: () => void): () => void {
      const node = ref(key);
      let deadlineCheck: ReturnType<typeof setTimeout> | undefined;
      let stopped = false;
      let revision = 0;
      const listener = node.on("value", (snapshot) => {
        clearTimeout(deadlineCheck);
        const observedRevision = ++revision;
        const stored = decode(snapshot.val());
        const state = stored?.state;
        const nowMs = clock();
        if (!stored || state?.key.generation !== key.generation) return emit(null);
        const access = getChatSessionAccess(state, uid, sessionId, nowMs);
        if (!access.canRead) return emit(null);
        const session = state.sessions.find((entry) => entry.uid === uid && entry.id === sessionId)!;
        if (session.exitAtMs !== null) {
          deadlineCheck = setTimeout(() => {
            void node.child("state").get().then((snapshot) => {
              if (stopped || revision !== observedRevision) return;
              const current = decode(snapshot.exists() ? { state: snapshot.val() } : null)?.state;
              if (current?.key.generation !== key.generation
                || !getChatSessionAccess(current, uid, sessionId, clock()).canRead) emit(null);
            }).catch(() => { if (!stopped) fail(); });
          }, Math.max(1, session.exitAtMs - nowMs));
        }
        const messages = Object.values(stored.messages ?? {}).sort((a, b) => a.order - b.order);
        emit({
          mode: session.mode, host: state.hostUid === uid && session.mode === "online",
          viaTrail: session.viaTrail,
          canSend: access.canSend,
          shareable: isShareable(state),
          exitAtMs: session.exitAtMs,
          canKeep: session.exitAtMs !== null && state.sessions.some((entry) => entry.uid !== uid && entry.mode === "online"
            && (entry.exitAtMs === null || entry.exitAtMs > nowMs) && (entry.expiresAtMs ?? Infinity) > nowMs),
          messages,
        });
      }, fail);
      return () => {
        stopped = true;
        clearTimeout(deadlineCheck);
        node.off("value", listener);
      };
    },

    async apply(key: ChatRoomKey, action: ChatRoomAction): Promise<ChatRoom | null> {
      const stored = await transact(key, (current, nowMs) => current
        ? updateState(current, applyChatRoomAction(current.state, action, nowMs)) : null);
      return stored?.state ?? null;
    },

    async send(
      key: ChatRoomKey, uid: string, sessionId: string, requestId: string, text: string,
    ): Promise<ChatMessage | null> {
      keySegment(requestId);
      const body = text.trim();
      if (!body) return null;
      const stored = await transact(key, (current, nowMs) => {
        if (!current) return null;
        const state = applyChatRoomAction(current.state, { type: "advance" }, nowMs);
        const next = updateState(current, state);
        if (!getChatSessionAccess(state, uid, sessionId, nowMs).canSend) return next;
        const messages = next.messages ?? {};
        if (Object.hasOwn(messages, requestId)) return next;
        const order = next.nextMessageOrder ?? 0;
        return {
          ...next, nextMessageOrder: order + 1,
          messages: { ...messages, [requestId]: { requestId, uid, text: body, order, sentAtMs: nowMs } },
        };
      });
      if (!stored || !getChatSessionAccess(stored.state, uid, sessionId, clock()).canSend) return null;
      const messages = stored.messages ?? {};
      const message = Object.hasOwn(messages, requestId) ? messages[requestId] : undefined;
      return message?.uid === uid && message.text === body ? message : null;
    },

    async readMessages(key: ChatRoomKey, uid: string, sessionId: string): Promise<ChatMessage[] | null> {
      const stored = await transact(key, (current, nowMs) => current
        ? updateState(current, applyChatRoomAction(current.state, { type: "advance" }, nowMs)) : null);
      if (!stored || !getChatSessionAccess(stored.state, uid, sessionId, clock()).canRead) return null;
      return Object.values(stored.messages ?? {}).sort((a, b) => a.order - b.order);
    },
  };
}

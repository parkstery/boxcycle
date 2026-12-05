import type { Database } from "firebase-admin/database";
import {
  applyChatRoomAction, getChatSessionAccess, type ChatRoom, type ChatRoomAction, type ChatRoomKey,
} from "./openChatCore.js";

const ROOMS = "rideChatRooms";

type ChatMessage = { requestId: string; uid: string; text: string; order: number; sentAtMs: number };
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

export function createOpenChatStore(db: Database, clock: () => number = Date.now) {
  function ref(key: ChatRoomKey) {
    return db.ref(`${ROOMS}/${keySegment(key.id)}/${keySegment(key.generation)}`);
  }

  async function transact(
    key: ChatRoomKey, update: (stored: StoredRoom | null, nowMs: number) => StoredRoom | null,
  ): Promise<StoredRoom | null> {
    // Returning null when the cache is cold still lets RTDB retry against the actual server value.
    const result = await ref(key).transaction((value) => update(decode(value), clock()), undefined, false);
    return decode(result.snapshot.val());
  }

  return {
    async create(initial: ChatRoom): Promise<ChatRoom> {
      const stored = await transact(initial.key, (current) => current ?? { state: initial });
      if (!stored) throw new Error("Chat room initialization did not commit");
      return stored.state;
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

export const TRAIL_CHAT_GRACE_MS = 7_000;

export type ChatRoomKey = { id: string; generation: string };
export type ChatTrailKey = { id: string; generation: string };
export type ChatSession = {
  id: string;
  uid: string;
  mode: "online" | "offline";
  onlineOrder: number | null;
  viaTrail: boolean;
  exitAtMs: number | null;
};
export type ChatRoom = {
  key: ChatRoomKey;
  trail: ChatTrailKey | null;
  trailEndedAtMs: number | null;
  closed: boolean;
  hostUid: string | null;
  nextOnlineOrder: number;
  sessions: readonly ChatSession[];
};

// The transport must obtain identity and membership from authenticated server context.
type Actor = { uid: string; member: boolean };
export type ChatRoomAction =
  | { type: "join"; actor: Actor; sessionId: string; mode: ChatSession["mode"]; viaTrail?: ChatTrailKey }
  | { type: "leave" | "keep"; uid: string; sessionId: string }
  | { type: "close"; uid: string; sessionId: string }
  | { type: "trail-ended"; room: ChatRoomKey; trail: ChatTrailKey; endedAtMs: number }
  | { type: "advance" };

function sameKey(left: ChatRoomKey | null, right: ChatRoomKey): boolean {
  return left?.id === right.id && left.generation === right.generation;
}

export function createOpenChat(
  key: ChatRoomKey, trail: ChatTrailKey | null, creator: Actor, sessionId: string,
): ChatRoom | null {
  if (!creator.member) return null;
  return {
    key, trail, trailEndedAtMs: null, closed: false, hostUid: creator.uid, nextOnlineOrder: 1,
    sessions: [{
      id: sessionId, uid: creator.uid, mode: "online", onlineOrder: 0,
      viaTrail: trail !== null, exitAtMs: null,
    }],
  };
}

function closeRoom(room: ChatRoom): ChatRoom {
  return { ...room, closed: true, hostUid: null, sessions: [] };
}

function withSessions(room: ChatRoom, sessions: readonly ChatSession[]): ChatRoom {
  const first = sessions.reduce<ChatSession | undefined>((earliest, session) => {
    if (session.onlineOrder === null) return earliest;
    return earliest === undefined || session.onlineOrder < (earliest.onlineOrder ?? Infinity)
      ? session : earliest;
  }, undefined);
  return first ? { ...room, sessions, hostUid: first.uid } : closeRoom(room);
}

function advance(room: ChatRoom, nowMs: number): ChatRoom {
  const remaining = room.sessions.filter(({ exitAtMs }) => exitAtMs === null || exitAtMs > nowMs);
  return remaining.length === room.sessions.length ? room : withSessions(room, remaining);
}

export function applyChatRoomAction(previous: ChatRoom, action: ChatRoomAction, nowMs: number): ChatRoom {
  const room = advance(previous, nowMs);
  if (room.closed) return room;

  if (action.type === "trail-ended") {
    if (!sameKey(room.key, action.room) || !sameKey(room.trail, action.trail)
      || room.trailEndedAtMs !== null || !Number.isFinite(action.endedAtMs) || action.endedAtMs > nowMs) return room;
    const deadline = action.endedAtMs + TRAIL_CHAT_GRACE_MS;
    return advance({
      ...room, trailEndedAtMs: action.endedAtMs,
      sessions: room.sessions.map((session) => session.mode === "online" && session.viaTrail
        ? { ...session, exitAtMs: deadline } : session),
    }, nowMs);
  }

  if (action.type === "advance") return room;

  if (action.type === "join") {
    if (!action.actor.member) return room;
    const existing = room.sessions.find((session) => session.id === action.sessionId);
    if (existing && existing.uid !== action.actor.uid) return room;
    // A retry or reconnect of an existing session cannot change its origin or deadline.
    if (existing?.mode === action.mode) return room;
    if (action.viaTrail && !sameKey(room.trail, action.viaTrail)) return room;
    const viaTrail = existing?.viaTrail ?? action.viaTrail !== undefined;
    if (viaTrail && room.trailEndedAtMs !== null && (!existing || action.mode === "online")) return room;

    const active = room.sessions.find((session) => session.uid === action.actor.uid && session.onlineOrder !== null);
    const order = action.mode === "online" ? (active?.onlineOrder ?? room.nextOnlineOrder) : null;
    const nextOnlineOrder = active || order === null ? room.nextOnlineOrder : room.nextOnlineOrder + 1;
    const sessions = room.sessions.filter((session) => session.id !== action.sessionId);
    sessions.push({
      id: action.sessionId, uid: action.actor.uid, mode: action.mode, onlineOrder: order,
      viaTrail, exitAtMs: null,
    });
    return withSessions({ ...room, nextOnlineOrder }, sessions);
  }

  const actor = room.sessions.find((session) => session.id === action.sessionId && session.uid === action.uid);
  if (!actor) return room;
  if (action.type === "close") {
    return actor.mode === "online" && actor.uid === room.hostUid ? closeRoom(room) : room;
  }
  if (action.type === "leave") return withSessions(room, room.sessions.filter((session) => session.id !== actor.id));
  if (actor.exitAtMs === null || !room.sessions.some((session) => session.mode === "online" && session.uid !== actor.uid)) return room;
  return {
    ...room,
    sessions: room.sessions.map((session) => session.uid === actor.uid && session.exitAtMs !== null
      ? { ...session, viaTrail: false, exitAtMs: null } : session),
  };
}

export function getChatSessionAccess(room: ChatRoom, uid: string, sessionId: string, nowMs: number) {
  const current = advance(room, nowMs);
  const session = current.sessions.find((entry) => entry.id === sessionId && entry.uid === uid);
  return { canRead: session !== undefined, canSend: session?.mode === "online" };
}

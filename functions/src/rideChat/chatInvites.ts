import type { Firestore, Transaction } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import { chatWriterFromSettings } from "../social/birthDate.js";
import { stableId } from "../social/socialActions.js";
import { currentSocialConsent } from "../social/socialConsent.js";
import type { ChatRoom, ChatRoomKey } from "./openChatCore.js";

export const CHAT_INVITE_MS = 90_000;
export type ChatInviteKind = "open" | "private";
type ChatInvite = {
  room: ChatRoomKey;
  kind: ChatInviteKind;
  senderUid: string;
  connectionId: string;
  expiresAtMs: number;
  response?: "accept" | "decline";
  acceptedSessionId?: string;
  joined?: true;
};

export const chatUnavailable = () => new HttpsError("failed-precondition", "이 채팅을 이용할 수 없습니다.");
const inbox = (db: Firestore, uid: string) => db.collection(`rideChatInvites/${uid}/items`);
const connectionPath = (uids: string[]) => `socialConnections/${stableId(...[...uids].sort())}`;

export async function connectedChatPair(db: Firestore, tx: Transaction, uid: string, other: string): Promise<string | null> {
  if (uid === other) return null;
  const pairId = stableId(...[uid, other].sort());
  const [connection, block] = await tx.getAll(db.doc(connectionPath([uid, other])), db.doc(`userBlocks/${pairId}`));
  if (connection.get("status") !== "accepted" || block.get("blockedByUids")?.length) return null;
  if (await currentSocialConsent(db, tx, uid, other) === null) return null;
  // Private Chat 은 두 사람 모두 글을 쓸 수 있어야 한다 — 만 19세 이상(Chief 12-16)
  const settings = await tx.getAll(db.doc(`socialSettings/${uid}`), db.doc(`socialSettings/${other}`));
  if (!settings.every((entry) => chatWriterFromSettings(entry))) return null;
  const requestId: unknown = connection.get("requestId");
  return typeof requestId === "string" && requestId ? requestId : null;
}

export function watchPrivateChatPair(
  db: Firestore, pair: NonNullable<ChatRoom["privatePair"]>, update: (allowed: boolean) => void, fail: () => void,
) {
  const checks: Array<boolean | undefined> = Array(3).fill(undefined);
  const publish = (index: number, ok: boolean) => {
    checks[index] = ok;
    if (checks.includes(false)) update(false);
    else if (checks.every((value) => value === true)) update(true);
  };
  const stops = [
    db.doc(connectionPath(pair.uids)).onSnapshot((doc) => {
      publish(0, doc.get("status") === "accepted" && doc.get("requestId") === pair.connectionId);
    }, fail),
    ...pair.uids.map((uid, index) => db.doc(`socialSettings/${uid}`).onSnapshot((doc) => {
      publish(index + 1, doc.get("enabled") === true && chatWriterFromSettings(doc));
    }, fail)),
  ];
  return () => stops.forEach((stop) => stop());
}

export async function issueChatInvite(
  db: Firestore, room: ChatRoomKey, kind: ChatInviteKind, senderUid: string, recipient: string, requestId: string,
) {
  const id = stableId(room.id, room.generation, senderUid, recipient, requestId);
  const ref = inbox(db, recipient).doc(id);
  return db.runTransaction(async (tx) => {
    const now = Date.now();
    const connectionId = await connectedChatPair(db, tx, senderUid, recipient);
    if (!connectionId) throw chatUnavailable();
    const current = (await tx.get(ref)).data() as ChatInvite | undefined;
    if (current && current.connectionId === connectionId && current.expiresAtMs > now) {
      if (current.response) throw chatUnavailable();
      return { id, expiresAtMs: current.expiresAtMs };
    }
    const expiresAtMs = now + CHAT_INVITE_MS;
    tx.set(ref, { room, kind, senderUid, connectionId, expiresAtMs } satisfies ChatInvite);
    return { id, expiresAtMs };
  });
}

export async function listChatInvites(db: Firestore, recipient: string) {
  const active = await inbox(db, recipient).where("expiresAtMs", ">", Date.now()).orderBy("expiresAtMs", "desc").limit(20).get();
  const invites = await Promise.all(active.docs.map(async (doc) => {
    const invite = doc.data() as ChatInvite;
    if (invite.response) return null;
    const connectionId = await db.runTransaction((tx) => connectedChatPair(db, tx, recipient, invite.senderUid));
    return connectionId === invite.connectionId
      ? { id: doc.id, senderUid: invite.senderUid, kind: invite.kind, expiresAtMs: invite.expiresAtMs } : null;
  }));
  return invites.filter((invite) => invite !== null);
}

export async function respondToChatInvite(
  db: Firestore, recipient: string, id: string, sessionId: string, response: "accept" | "decline",
): Promise<ChatInvite> {
  return db.runTransaction(async (tx) => {
    const ref = inbox(db, recipient).doc(id);
    const invite = (await tx.get(ref)).data() as ChatInvite | undefined;
    if (!invite || invite.expiresAtMs <= Date.now()) throw chatUnavailable();
    if (invite.response === "accept" && response === "accept" && invite.acceptedSessionId === sessionId) {
      const connectionId = await connectedChatPair(db, tx, recipient, invite.senderUid);
      if (connectionId !== invite.connectionId) throw chatUnavailable();
      return invite;
    }
    if (invite.response) throw chatUnavailable();
    if (response === "accept") {
      const connectionId = await connectedChatPair(db, tx, recipient, invite.senderUid);
      if (connectionId !== invite.connectionId) throw chatUnavailable();
    }
    tx.update(ref, response === "accept" ? { response, acceptedSessionId: sessionId } : { response });
    return invite;
  });
}

export async function expireChatInvite(db: Firestore, uid: string, id: string, atMs: number) {
  const ref = inbox(db, uid).doc(id);
  await db.runTransaction(async (tx) => {
    const invite = await tx.get(ref);
    if (invite.get("expiresAtMs") === atMs) tx.delete(ref);
  });
}

export async function completeChatInvite(db: Firestore, uid: string, id: string, invite: ChatInvite, sessionId: string) {
  const ref = inbox(db, uid).doc(id);
  await db.runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data() as ChatInvite | undefined;
    if (current?.expiresAtMs === invite.expiresAtMs && current.acceptedSessionId === sessionId && !current.joined) {
      tx.update(ref, { joined: true });
    }
  });
}

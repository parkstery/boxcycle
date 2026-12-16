import {
  collection, doc, getDocFromServer, getDocs, limit, orderBy, query, startAfter, where,
  type CollectionReference, type DocumentData, type QueryConstraint, type QueryDocumentSnapshot, type Timestamp,
} from "firebase/firestore";
import { getFirebaseFirestore } from "../../firebase/app";
import type { Connection, SocialInboxItem, SocialSettings } from "../socialModel";
import type { User } from "firebase/auth";
import { sendSocialCommand } from "./socialActionsApi";

const PAGE_SIZE = 20;
type SocialCursor = QueryDocumentSnapshot<DocumentData>;

async function readPage<T>(
  collectionRef: CollectionReference,
  constraints: QueryConstraint[],
  decode: (row: DocumentData) => T,
  cursor?: SocialCursor,
) {
  const pageQuery = cursor
    ? query(collectionRef, ...constraints, startAfter(cursor), limit(PAGE_SIZE))
    : query(collectionRef, ...constraints, limit(PAGE_SIZE));
  const page = await getDocs(pageQuery);
  return {
    rows: page.docs.map((row) => ({ id: row.id, data: decode(row.data()) })),
    nextCursor: page.size === PAGE_SIZE ? page.docs.at(-1) : undefined,
  };
}

export function listConnectedRiders(uid: string, cursor?: SocialCursor) {
  return readPage(
    collection(getFirebaseFirestore(), "socialConnections"),
    [where("participantUids", "array-contains", uid), where("status", "==", "accepted"), orderBy("updatedAt", "desc")],
    (row): Connection => ({
      participantUids: row.participantUids,
      requesterUid: row.requesterUid,
      recipientUid: row.recipientUid,
      requestId: row.requestId,
      status: "accepted",
      updatedAt: (row.updatedAt as Timestamp).toMillis(),
    }),
    cursor,
  );
}

export async function listSocialInboxItems(uid: string, cursor?: SocialCursor) {
  const page = await readPage(
    collection(getFirebaseFirestore(), "socialInbox", uid, "items"),
    [orderBy("createdAt", "desc")],
    (row): SocialInboxItem => ({
      type: row.type,
      actorUid: row.actorUid,
      subjectId: row.subjectId,
      requestId: row.requestId,
      publicationId: row.publicationId,
      createdAt: (row.createdAt as Timestamp).toMillis(),
      readAt: (row.readAt as Timestamp | null)?.toMillis() ?? null,
      expiresAt: (row.expiresAt as Timestamp).toMillis(),
    }),
    cursor,
  );
  const now = Date.now();
  return { ...page, rows: page.rows.filter((row) => row.data.expiresAt > now) };
}

export async function getSocialInboxUnreadCount(user: User): Promise<number> {
  return (await sendSocialCommand(user, { action: "getSocialInboxUnreadCount" })).unreadCount;
}

export async function getSocialSettings(uid: string): Promise<SocialSettings | null> {
  const snapshot = await getDocFromServer(doc(getFirebaseFirestore(), "socialSettings", uid));
  const data = snapshot.data();
  return data ? {
    enabled: data.enabled === true,
    birthDate: typeof data.birthDate === "string" ? data.birthDate : null,
    receiveTrailInvites: data.receiveTrailInvites,
    showInbox: data.showInbox,
    updatedAt: typeof data.updatedAt?.toMillis === "function" ? data.updatedAt.toMillis() : 0,
  } : null;
}

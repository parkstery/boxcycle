import { Timestamp, type DocumentData, type DocumentSnapshot, type Firestore, type Query, type Transaction } from "firebase-admin/firestore";

export const INBOX_LIMIT = 100;
export const INBOX_SCOPE = "socialInbox";
export const inboxPath = (uid: string) => `${INBOX_SCOPE}/${uid}`;

export function updateInboxCounters(tx: Transaction, meta: DocumentSnapshot, items: number, unread: number, now: number) {
  const itemCount = Math.max(0, Number(meta.get("itemCount") ?? 0) + items);
  const unreadCount = Math.min(itemCount, Math.max(0, Number(meta.get("unreadCount") ?? 0) + unread));
  tx.set(meta.ref, { itemCount, unreadCount, updatedAt: Timestamp.fromMillis(now) }, { merge: true });
  return unreadCount;
}

export async function prepareInboxRemoval(
  db: Firestore, tx: Transaction, uid: string, selection: Query<DocumentData> | string[], now: number,
  eligible: (row: DocumentSnapshot) => boolean = () => true,
) {
  const metaRef = db.doc(inboxPath(uid));
  const candidates = Array.isArray(selection)
    ? selection.length ? await tx.getAll(...selection.map((id) => metaRef.collection("items").doc(id))) : []
    : (await tx.get(selection)).docs;
  const rows = candidates.filter((row) => row.exists && eligible(row));
  if (!rows.length) return () => 0;
  const meta = await tx.get(metaRef);
  return () => {
    for (const row of rows) tx.delete(row.ref);
    updateInboxCounters(tx, meta, -rows.length, -rows.filter((row) => row.get("readAt") === null).length, now);
    return rows.length;
  };
}

export async function removeInboxMatches(
  db: Firestore, query: Query<DocumentData>, now: number, eligible: (row: DocumentSnapshot) => boolean,
  stillApplicable?: (tx: Transaction) => Promise<boolean>,
): Promise<number> {
  let total = 0;
  let pageQuery = query.limit(100);
  // 1,000 documents per invocation. Pagination also advances past concurrently retained rows.
  for (let page = 0; page < 10; page++) {
    const matches = await pageQuery.get();
    const owners = new Map<string, string[]>();
    for (const doc of matches.docs) {
      const parent = doc.ref.parent.parent;
      if (!parent || parent.parent.path !== INBOX_SCOPE) continue;
      const ids = owners.get(parent.id) ?? [];
      ids.push(doc.id);
      owners.set(parent.id, ids);
    }
    for (const [uid, ids] of owners) {
      total += await db.runTransaction(async (tx) => {
        if (stillApplicable && !(await stillApplicable(tx))) return 0;
        return (await prepareInboxRemoval(db, tx, uid, ids, now, eligible))();
      });
    }
    if (matches.size < 100) break;
    pageQuery = query.startAfter(matches.docs[matches.docs.length - 1]).limit(100);
  }
  return total;
}

export async function removeSocialActorInboxItems(db: Firestore, uid: string, now = Date.now()) {
  const query = db.collectionGroup("items").where("inboxScope", "==", INBOX_SCOPE).where("actorUid", "==", uid);
  let total = 0;
  for (let pass = 0; pass < 10; pass++) {
    const removed = await removeInboxMatches(db, query, now, (row) => row.get("actorUid") === uid);
    total += removed;
    if (removed < 1000) return total;
  }
  throw new Error("Social inbox account cleanup requires another pass.");
}

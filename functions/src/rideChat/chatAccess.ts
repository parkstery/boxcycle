import { createHash } from "node:crypto";
import type { Firestore, QuerySnapshot } from "firebase-admin/firestore";

export function chatBlocks(db: Firestore, uid: string) {
  return db.collection("userBlocks").where("participantUids", "array-contains", uid);
}

export function chatBlockPolicy(uid: string, snapshot?: QuerySnapshot) {
  const active = snapshot?.docs.filter((doc) => {
    const blockers: unknown = doc.get("blockedByUids");
    return Array.isArray(blockers) && blockers.length > 0;
  }) ?? [];
  const blocked = new Set<string>();
  for (const doc of active) {
    const participants: unknown = doc.get("participantUids");
    if (!Array.isArray(participants)) continue;
    for (const other of participants) if (typeof other === "string" && other !== uid) blocked.add(other);
  }
  const version = createHash("sha256").update(JSON.stringify(active.map((doc) =>
    [doc.id, doc.updateTime.seconds, doc.updateTime.nanoseconds]).sort())).digest("base64url");
  return { blocked, version };
}

export function chatHistoryPage<T extends { uid: string; order: number }>(
  messages: readonly T[], policy: ReturnType<typeof chatBlockPolicy>, before = Infinity,
) {
  const visible = messages.filter((message) => message.order < before && !policy.blocked.has(message.uid));
  return { messages: visible.slice(-30), hasEarlier: visible.length > 30, policyVersion: policy.version };
}

import { Timestamp, type Firestore } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import { parseBirthDate } from "./birthDate.js";
import { assertAccountAvailable, invalidInput, readRateLimit } from "./socialActions.js";
import { inboxPath, prepareInboxRemoval, updateInboxCounters } from "./socialInboxStore.js";

export function isSocialInboxAction(action: unknown): boolean {
  return action === "setSocialEnabled" || action === "updateSocialSettings" || action === "markSocialInboxRead"
    || action === "getSocialInboxUnreadCount";
}

export function executeSocialInboxAction(db: Firestore, uid: string, input: Record<string, unknown>, now = Date.now()) {
  const metaRef = db.doc(inboxPath(uid));
  const items = metaRef.collection("items");
  const time = Timestamp.fromMillis(now);
  return db.runTransaction(async (tx) => {
    await assertAccountAvailable(db, tx, uid);
    const settingsRef = db.doc(`socialSettings/${uid}`);
    if (input.action === "setSocialEnabled") {
      const { enabled, adultConfirmed } = input;
      if (typeof enabled !== "boolean" || (enabled && adultConfirmed !== true)) throw invalidInput();
      const settings = await tx.get(settingsRef);
      if ((settings.get("enabled") === true) === enabled) return { enabled };
      // 생년월일 없이 소통을 켜지 못한다(Chief 12-16: 가입 시 생년월일 필수)
      if (enabled && !parseBirthDate(settings.get("birthDate"))) {
        throw new HttpsError("failed-precondition", "생년월일을 먼저 입력해 주세요.");
      }
      const remove = enabled ? null : await prepareInboxRemoval(db, tx, uid, items, now);
      const rate = await readRateLimit(db, tx, uid, "updateSocialSettings", now);
      rate.consume();
      remove?.();
      tx.set(settingsRef, {
        enabled, updatedAt: time,
        ...(enabled ? {
          enabledAt: time,
          showInbox: settings.get("showInbox") ?? true,
          receiveTrailInvites: settings.get("receiveTrailInvites") ?? true,
        } : {}),
      }, { merge: true });
      return { enabled };
    }
    if (input.action === "getSocialInboxUnreadCount") {
      const settings = await tx.get(settingsRef);
      if (settings.get("enabled") !== true || settings.get("showInbox") === false) return { unreadCount: 0 };
      const count = await tx.get(items.where("readAt", "==", null).where("expiresAt", ">", time).count());
      return { unreadCount: count.data().count };
    }
    if (input.action === "updateSocialSettings") {
      const { showInbox, receiveTrailInvites } = input;
      if (typeof showInbox !== "boolean" || typeof receiveTrailInvites !== "boolean") throw invalidInput();
      const settings = await tx.get(settingsRef);
      if (settings.get("showInbox") === showInbox && settings.get("receiveTrailInvites") === receiveTrailInvites) {
        return { showInbox, receiveTrailInvites };
      }
      const remove = !showInbox || !receiveTrailInvites
        ? await prepareInboxRemoval(db, tx, uid, showInbox ? items.where("type", "==", "trailInvite") : items, now)
        : null;
      const rate = await readRateLimit(db, tx, uid, "updateSocialSettings", now);
      rate.consume();
      remove?.();
      tx.set(settingsRef, {
        showInbox, receiveTrailInvites, updatedAt: time,
        ...(showInbox && settings.get("showInbox") === false ? { inboxEnabledAt: time } : {}),
        ...(receiveTrailInvites && settings.get("receiveTrailInvites") === false ? { invitesEnabledAt: time } : {}),
      }, { merge: true });
      return { showInbox, receiveTrailInvites };
    }
    if (input.action !== "markSocialInboxRead") throw invalidInput();
    const ids = input.itemIds;
    if (!Array.isArray(ids) || !ids.length || ids.length > 20
      || ids.some((value) => typeof value !== "string" || !/^[0-9a-f]{64}$/u.test(value))) throw invalidInput();
    const refs = [...new Set(ids as string[])].map((id) => items.doc(id));
    const snapshots = await tx.getAll(...refs);
    const unread = snapshots.filter((row) => row.exists && row.get("readAt") === null);
    if (!unread.length) return { marked: 0 };
    const meta = await tx.get(metaRef);
    const rate = await readRateLimit(db, tx, uid, "markSocialInboxRead", now);
    rate.consume();
    unread.forEach((row) => tx.update(row.ref, { readAt: time }));
    updateInboxCounters(tx, meta, 0, -unread.length, now);
    return { marked: unread.length };
  });
}

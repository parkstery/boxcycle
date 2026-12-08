import { Timestamp, type Firestore, type Transaction } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";

export async function currentSocialConsent(db: Firestore, tx: Transaction, first: string, second: string): Promise<number | null> {
  const settings = await tx.getAll(...[...new Set([first, second])].map((uid) => db.doc(`socialSettings/${uid}`)));
  if (settings.some((entry) => entry.get("enabled") !== true)) return null;
  return Math.max(...settings.map((entry) => {
    const at: unknown = entry.get("enabledAt");
    return at instanceof Timestamp ? at.toMillis() : 0;
  }));
}

export async function requireSocialConsent(db: Firestore, tx: Transaction, first: string, second: string) {
  const consent = await currentSocialConsent(db, tx, first, second);
  if (consent === null) throw new HttpsError("failed-precondition", "이 라이더와 소통할 수 없습니다.");
  return consent;
}

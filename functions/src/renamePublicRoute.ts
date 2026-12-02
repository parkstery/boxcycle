import { FieldValue, getFirestore, type Firestore } from "firebase-admin/firestore";
import { HttpsError, onRequest } from "firebase-functions/v2/https";
import { assertGuestLifecycleWritableInTx } from "./guestLifecycleGuard.js";
import {
  guestLifecycleBlockedHttpsError,
  transientStoreHttpsError,
  verifyUidForAdminHttp,
} from "./guestLifecycleHttp.js";
import { checkBannedWords, checkPrivateInfo, checkTitleSummaryStructure, checkUrlCount } from "./publicRouteAutoReviewCore.js";
import { countHttpUrls } from "./publicRouteBadWords.js";
import { ROUTE_PUBLICATIONS_COLLECTION } from "./publicationListingCore.js";
import { REGION } from "./region.js";

type PublicRouteRename = {
  publicationId: string;
  expectedTitle: string;
  title: string;
};

function parseRename(data: Partial<PublicRouteRename> | null | undefined): PublicRouteRename {
  const publicationId = typeof data?.publicationId === "string" ? data.publicationId.trim() : "";
  const title = typeof data?.title === "string" ? data.title.trim() : "";
  if (!publicationId || publicationId.length > 1500 || /^(?:\.|\.\.)$|\//u.test(publicationId) ||
      typeof data?.expectedTitle !== "string") {
    throw new HttpsError("invalid-argument", "공개 경로와 현재 이름을 확인해 주세요.");
  }
  if (!title || title.length > 80) {
    throw new HttpsError("invalid-argument", "공개 이름은 1~80자로 입력해 주세요.");
  }
  const rawTitle = data.title ?? "";
  const checks = [
    checkTitleSummaryStructure(rawTitle, ""),
    checkBannedWords(title, "").verdict,
    checkPrivateInfo(title, ""),
    checkUrlCount(title, "", countHttpUrls),
  ];
  const invalid = checks.find((check) => !check.ok);
  if (invalid && !invalid.ok) throw new HttpsError("invalid-argument", invalid.reason);
  return { publicationId, expectedTitle: data.expectedTitle.trim(), title };
}

export async function renamePublicRouteWithAdminSdk(
  db: Firestore,
  uid: string,
  data: Partial<PublicRouteRename> | null | undefined,
): Promise<string> {
  const { publicationId, expectedTitle, title } = parseRename(data);
  const ref = db.collection(ROUTE_PUBLICATIONS_COLLECTION).doc(publicationId);
  const history = ref.collection("titleHistory").doc();
  return db.runTransaction(async (tx) => {
    await assertGuestLifecycleWritableInTx(tx, db, uid);
    const publication = await tx.get(ref);
    if (publication.get("status") !== "published") {
      throw new HttpsError("not-found", "공개 경로를 찾을 수 없어요.");
    }

    if (publication.get("applicantUid") !== uid || publication.get("publisherDeleted") === true) {
      const reviewers = (await tx.get(db.doc("config/routeReviewers"))).get("uids");
      if (!Array.isArray(reviewers) || !reviewers.includes(uid)) {
        throw new HttpsError("permission-denied", "등록자와 관리자만 공개 이름을 수정할 수 있어요.");
      }
    }

    const previousTitle = publication.get("publicTitle");
    if (typeof previousTitle !== "string") {
      throw new HttpsError("failed-precondition", "현재 공개 이름을 확인할 수 없어요.");
    }
    if (title === previousTitle) return title;
    if (expectedTitle !== previousTitle.trim()) {
      throw new HttpsError("aborted", "공개 이름이 이미 바뀌었어요. 최신 이름을 확인하고 다시 수정해 주세요.", {
        currentTitle: previousTitle.trim(),
      });
    }

    const summary = publication.get("publicSummary");
    const linkCheck = checkUrlCount(title, typeof summary === "string" ? summary : "", countHttpUrls);
    if (!linkCheck.ok) throw new HttpsError("invalid-argument", linkCheck.reason);

    const changedAt = FieldValue.serverTimestamp();
    tx.update(ref, { publicTitle: title, updatedAt: changedAt });
    tx.create(history, { previousTitle, title, changedAt });
    return title;
  });
}

export const renamePublicRoute = onRequest({ region: REGION, cors: true, invoker: "public" }, async (req, res) => {
  if (req.method !== "POST") {
    res.set("Allow", "POST");
    res.status(405).json({ error: { message: "POST 요청이 필요합니다." } });
    return;
  }
  const token = /^Bearer\s+(\S+)$/iu.exec(req.get("Authorization") ?? "")?.[1];
  if (!token) {
    const error = new HttpsError("unauthenticated", "로그인 후 공개 이름을 수정할 수 있어요.");
    res.status(error.httpErrorCode.status).json({ error: error.toJSON() });
    return;
  }
  const uid = await verifyUidForAdminHttp(res, token);
  if (!uid) return;

  try {
    const title = await renamePublicRouteWithAdminSdk(getFirestore(), uid, req.body?.data);
    res.status(200).json({ result: { title } });
  } catch (cause) {
    const error = cause instanceof HttpsError
      ? cause
      : guestLifecycleBlockedHttpsError(cause) ?? transientStoreHttpsError(cause) ??
        new HttpsError("internal", "공개 이름을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
    if (error.code === "internal") console.error("[renamePublicRoute]", cause);
    res.status(error.httpErrorCode.status).json({ error: error.toJSON() });
  }
});

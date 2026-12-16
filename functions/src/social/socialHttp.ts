import { getFirestore } from "firebase-admin/firestore";
import { HttpsError, onRequest } from "firebase-functions/v2/https";
import { guestLifecycleBlockedHttpsError, verifySessionForAdminHttp } from "../guestLifecycleHttp.js";
import { REGION } from "../region.js";
import { chatWriterFromSettings, parseBirthDate, setBirthDate } from "./birthDate.js";
import { isSocialMember } from "./rideEvidence.js";
import { executeSocialAction } from "./socialActions.js";
import { executeTrailSocialAction, isTrailSocialAction } from "./trailSocialActions.js";
import { executeSocialInboxAction, isSocialInboxAction } from "./socialInboxActions.js";
import { executeSocialDiscovery, isSocialDiscoveryAction } from "./socialDiscovery.js";

export const riderSocial = onRequest({ region: REGION, cors: true, invoker: "public" }, async (req, res) => {
  if (req.method !== "POST") {
    res.set("Allow", "POST").sendStatus(405);
    return;
  }
  try {
    const token = /^Bearer\s+(\S+)$/iu.exec(req.get("Authorization") ?? "")?.[1];
    if (!token) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
    const session = await verifySessionForAdminHttp(res, token);
    if (!session) return;
    if (!isSocialMember(session.firebase?.sign_in_provider)) {
      throw new HttpsError("permission-denied", "회원 계정으로 이용할 수 있습니다.");
    }
    const data = req.body?.data;
    const db = getFirestore();
    if (data?.action === "getSocialSettings") {
      const settings = await db.doc(`socialSettings/${session.uid}`).get();
      const birthDate: unknown = settings.get("birthDate");
      res.json({ result: {
        enabled: settings.get("enabled") === true,
        birthDate: parseBirthDate(birthDate) ? birthDate : null,
        chatWriter: chatWriterFromSettings(settings),
      } });
      return;
    }
    if (data?.action === "setBirthDate") {
      res.json({ result: await setBirthDate(db, session.uid, data.birthDate) });
      return;
    }
    const handler = isSocialInboxAction(data?.action) ? executeSocialInboxAction
      : isSocialDiscoveryAction(data?.action) ? executeSocialDiscovery
        : isTrailSocialAction(data?.action) ? executeTrailSocialAction : executeSocialAction;
    const result = await handler(db, session.uid, data);
    res.json({ result });
  } catch (error) {
    const known = error instanceof HttpsError ? error : guestLifecycleBlockedHttpsError(error);
    if (!known) console.error("[riderSocial]", error);
    const response = known ?? new HttpsError("unavailable", "라이더 소통에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.");
    res.status(response.httpErrorCode.status).json({ error: response.toJSON() });
  }
});

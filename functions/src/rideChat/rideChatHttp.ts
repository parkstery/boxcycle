import { getFirestore } from "firebase-admin/firestore";
import { HttpsError, onRequest } from "firebase-functions/v2/https";
import { guestLifecycleBlockedHttpsError, verifySessionForAdminHttp } from "../guestLifecycleHttp.js";
import { REGION } from "../region.js";
import { getDefaultRtdbOrNull } from "../rtdbInstances.js";
import { chatWriterFromSettings } from "../social/birthDate.js";
import { isSocialMember } from "../social/rideEvidence.js";
import { TRAILS_COLLECTION } from "../trailPaths.js";
import { chatBlockPolicy, chatBlocks, chatHistoryPage } from "./chatAccess.js";
import { completeChatInvite, connectedChatPair, expireChatInvite, issueChatInvite, listChatInvites, respondToChatInvite, watchPrivateChatPair } from "./chatInvites.js";
import { createOpenChatStore, type ChatSnapshot } from "./openChatStore.js";
import { createOpenChat, getChatSessionAccess } from "./openChatCore.js";
import { stableId } from "../social/socialActions.js";
import { trailChatGeneration } from "./trailChatEndMonitor.js";
import { CHAT_SESSION_MS, scheduleChatInviteExpiry, scheduleChatSessionExpiry, trailChatEndMonitor } from "./trailChatEndTasks.js";

function keyPart(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{1,128}$/u.test(value);
}

const invalid = () => new HttpsError("invalid-argument", "채팅 요청을 확인해 주세요.");
const unavailable = () => new HttpsError("failed-precondition", "이 채팅방에 참여할 수 없습니다.");

export const rideChat = onRequest({ region: REGION, cors: true, invoker: "public", timeoutSeconds: 70 }, async (req, res) => {
  if (req.method !== "POST") {
    res.set("Allow", "POST").sendStatus(405);
    return;
  }
  try {
    const token = /^Bearer\s+(\S+)$/iu.exec(req.get("Authorization") ?? "")?.[1];
    if (!token) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
    const auth = await verifySessionForAdminHttp(res, token);
    if (!auth) return;
    const { uid } = auth;
    const signedMember = isSocialMember(auth.firebase?.sign_in_provider);
    const { action, sessionId, trailId, room, mode, rideId, requestId, body, before, targetUid, invitationId, response } = req.body ?? {};
    if (!keyPart(sessionId)) throw invalid();
    const db = getFirestore();
    const settings = signedMember && action !== "leave" ? await db.doc(`socialSettings/${uid}`).get() : undefined;
    if (settings && settings.get("enabled") !== true) {
      throw new HttpsError("permission-denied", "주행 설정에서 라이더 소통을 켜 주세요.");
    }
    /**
     * 채팅에서 「member」는 글을 쓸 수 있는 사람이다(Chief 12-16): 만 19세 이상 회원만.
     * 만 16~18세·생년월일 미입력 회원은 Guest 와 같이 보기(offline)만 한다. 차단 목록은 회원 기준을 그대로 쓴다.
     */
    const member = signedMember && (action === "leave" || chatWriterFromSettings(settings));
    const rtdb = getDefaultRtdbOrNull();
    if (!rtdb) throw new HttpsError("unavailable", "채팅 서버에 연결할 수 없습니다.");
    const store = createOpenChatStore(rtdb);
    res.set("Cache-Control", "no-store");

    async function inviteToRoom(key: { id: string; generation: string }, kind: "open" | "private", recipient: string, attempt: string) {
      const invite = await issueChatInvite(db, key, kind, uid, recipient, attempt);
      try {
        await scheduleChatInviteExpiry(recipient, invite.id, invite.expiresAtMs);
      } catch {
        await expireChatInvite(db, recipient, invite.id, invite.expiresAtMs);
        throw new HttpsError("unavailable", "채팅 초대를 다시 시도해 주세요.");
      }
    }

    if (action === "createOpen" || action === "createPrivate") {
      if (!member || !keyPart(requestId)) throw unavailable();
      const key = { id: stableId(uid, requestId), generation: requestId };
      const initial = createOpenChat(key, null, { uid, member }, sessionId);
      if (!initial) throw unavailable();
      if (action === "createPrivate") {
        if (!keyPart(targetUid)) throw invalid();
        const connectionId = await db.runTransaction((tx) => connectedChatPair(db, tx, uid, targetUid));
        if (!connectionId) throw unavailable();
        initial.privatePair = { uids: [uid, targetUid], connectionId };
      }
      const at = Date.now() + CHAT_SESSION_MS;
      initial.sessions = initial.sessions.map((entry) => ({ ...entry, expiresAtMs: at }));
      await scheduleChatSessionExpiry(key, at);
      const created = await store.create(initial);
      const samePair = !initial.privatePair ? !created.privatePair
        : created.privatePair?.connectionId === initial.privatePair.connectionId
          && created.privatePair.uids[1] === initial.privatePair.uids[1];
      if (!getChatSessionAccess(created, uid, sessionId, Date.now()).canRead
        || !samePair) throw unavailable();
      if (created.privatePair && !getChatSessionAccess(created, uid, sessionId, Date.now()).canSend) {
        await inviteToRoom(key, "private", created.privatePair.uids[1], requestId);
      }
      res.json({ room: key });
      return;
    }
    if (action === "listInvites") {
      if (signedMember && !member) {
        res.json({ invites: [] });
        return;
      }
      if (!member) throw unavailable();
      res.json({ invites: await listChatInvites(db, uid) });
      return;
    }
    if (action === "respondInvite") {
      if (!member || !keyPart(invitationId) || (response !== "accept" && response !== "decline")) throw invalid();
      const invite = await respondToChatInvite(db, uid, invitationId, sessionId, response);
      if (response === "decline") {
        if (invite.kind === "private") {
          await store.apply(invite.room, { type: "revoke-private", connectionId: invite.connectionId });
        }
        res.json({ ok: true });
        return;
      }
      if (invite.joined) {
        const prior = await store.readState(invite.room);
        if (!prior || !getChatSessionAccess(prior, uid, sessionId, Date.now()).canRead) throw unavailable();
        res.json({ room: invite.room });
        return;
      }
      const at = Date.now() + CHAT_SESSION_MS;
      await scheduleChatSessionExpiry(invite.room, at);
      if (!await store.joinInvited(invite.room, { uid, member }, sessionId, invite.senderUid, at)) throw unavailable();
      await completeChatInvite(db, uid, invitationId, invite, sessionId);
      res.json({ room: invite.room });
      return;
    }

    if (action === "join") {
      if (!keyPart(trailId) || trailId.length > 64 || trailId === "default"
        || (mode !== "online" && mode !== "offline")) throw invalid();
      if (!member && mode === "online") throw new HttpsError("permission-denied", signedMember ? "만 19세 이상부터 글을 쓸 수 있습니다." : "회원 계정으로 참여할 수 있습니다.");
      const trail = await db.collection(TRAILS_COLLECTION).doc(trailId).get();
      const publicationId: unknown = trail.get("publicationId");
      if (!trail.createTime || trail.get("visibility") !== "open" || trail.get("status") !== "open"
        || typeof publicationId !== "string" || !publicationId.trim()) throw unavailable();
      const key = { id: trail.id, generation: trailChatGeneration(trail.id, trail.createTime) };
      const expiresAt = Date.now() + CHAT_SESSION_MS;
      const joined = await store.joinTrail(key, { uid, member }, sessionId, mode, expiresAt);
      if (!joined) throw unavailable();
      try {
        await scheduleChatSessionExpiry(joined.key, expiresAt);
      } catch (error) {
        await store.apply(joined.key, { type: "leave", uid, sessionId });
        throw error;
      }
      res.json({ room: joined.key });
      return;
    }

    if (!keyPart(room?.id) || !keyPart(room?.generation)) throw invalid();
    const key = { id: room.id, generation: room.generation };
    if (action === "joinOpenRoom") {
      if ((mode !== "online" && mode !== "offline") || (!member && mode !== "offline")) throw unavailable();
      const at = Date.now() + CHAT_SESSION_MS;
      const candidate = await store.readState(key);
      if (!candidate || candidate.closed || candidate.privatePair || (candidate.trail && candidate.trailEndedAtMs === null)) {
        throw unavailable();
      }
      await scheduleChatSessionExpiry(key, at);
      if (!await store.joinOpenRoom(key, { uid, member }, sessionId, mode, at)) throw unavailable();
      res.json({ room: key });
      return;
    }
    const state = action === "leave" ? null : await store.readState(key);
    const pair = state?.privatePair;
    if (pair) {
      const other = pair.uids.find((entry) => entry !== uid);
      if (!member || !other || !pair.uids.includes(uid)) throw unavailable();
      const connection = await db.runTransaction((tx) => connectedChatPair(db, tx, uid, other));
      if (connection !== pair.connectionId) {
        await store.apply(key, { type: "revoke-private", connectionId: pair.connectionId });
        throw unavailable();
      }
    }
    switch (action) {
      case "invite": {
        if (!member || !keyPart(targetUid) || !keyPart(requestId)) throw invalid();
        if (!state || !getChatSessionAccess(state, uid, sessionId, Date.now()).canRead
          || !state.sessions.some((entry) => entry.uid === uid && entry.id === sessionId && entry.mode === "online")
          || (pair && (!pair.uids.includes(targetUid) || targetUid === uid))) throw unavailable();
        await inviteToRoom(key, pair ? "private" : "open", targetUid, requestId);
        break;
      }
      case "watch": {
        const expiresAt = Date.now() + CHAT_SESSION_MS;
        if (!state?.sessions.some((entry) => entry.uid === uid && entry.id === sessionId)) throw unavailable();
        await scheduleChatSessionExpiry(key, expiresAt);
        if (!await store.renewSession(key, uid, sessionId, expiresAt)) throw unavailable();
        if (res.destroyed) return;
        res.set("Content-Type", "text/event-stream; charset=utf-8");
        res.set("Cache-Control", "no-cache, no-store, no-transform");
        res.flushHeaders();
        await new Promise<void>((resolve) => {
          let previous = "";
          const finish = () => { res.end(); };
          const timeout = setTimeout(finish, 55_000);
          const pulse = setInterval(() => { res.write(": keepalive\n\n"); }, 10_000);
          let latest: ChatSnapshot | null | undefined;
          let policy = signedMember ? undefined : chatBlockPolicy(uid);
          let pairAllowed = !pair;
          let revoked = false;
          const publish = () => {
            if (res.writableEnded || res.destroyed) return;
            if (latest === undefined || (latest !== null && (!policy || !pairAllowed))) return;
            const serialized = JSON.stringify(latest && policy
              ? { ...latest, ...chatHistoryPage(latest.messages, policy) } : null);
            if (previous !== serialized) res.write(`data: ${serialized}\n\n`);
            previous = serialized;
            if (latest === null) finish();
          };
          const revoke = () => {
            if (!pair || revoked) return;
            revoked = true;
            latest = null;
            publish();
            void store.apply(key, { type: "revoke-private", connectionId: pair.connectionId }).catch(() => {});
          };
          const unsubscribe = store.watch(key, uid, sessionId, (view) => {
            if (revoked) return;
            latest = view;
            publish();
          }, finish);
          const stopBlocks = signedMember ? chatBlocks(db, uid).onSnapshot((snapshot) => {
            policy = chatBlockPolicy(uid, snapshot);
            if (pair?.uids.some((entry) => policy?.blocked.has(entry))) return revoke();
            publish();
          }, finish) : undefined;
          const stopPair = pair ? watchPrivateChatPair(db, pair, (allowed) => {
            if (!allowed) return revoke();
            pairAllowed = true;
            publish();
          }, finish) : undefined;
          res.once("close", () => {
            clearTimeout(timeout);
            clearInterval(pulse);
            unsubscribe();
            stopBlocks?.();
            stopPair?.();
            resolve();
          });
        });
        return;
      }
      case "send":
        if (!keyPart(requestId) || typeof body !== "string" || body.length > 500) throw invalid();
        if (!member || !await store.send(key, uid, sessionId, requestId, body)) throw unavailable();
        break;
      case "history": {
        if (!Number.isSafeInteger(before) || before < 0) throw invalid();
        const history = await store.readMessages(key, uid, sessionId);
        if (!history) throw unavailable();
        const policy = chatBlockPolicy(uid, signedMember ? await chatBlocks(db, uid).get() : undefined);
        res.json(chatHistoryPage(history, policy, before));
        return;
      }
      case "mode":
        if (pair || (mode !== "online" && mode !== "offline")) throw invalid();
        // Only an existing session may change mode. A stale room key never opens a new room.
        if (!await store.changeMode(key, { uid, member }, sessionId, mode)) throw unavailable();
        break;
      case "arm": {
        if (!member || !keyPart(rideId)) throw invalid();
        const armed = state?.trail
          ? await trailChatEndMonitor().arm({ room: key, trail: state.trail }, { uid, rideId, chatSessionId: sessionId })
          : null;
        res.json({ armed: armed !== null });
        return;
      }
      case "leave":
      case "keep":
      case "close":
        await store.apply(key, { type: action, uid, sessionId });
        break;
      default:
        throw invalid();
    }
    res.json({ ok: true });
  } catch (error) {
    if (res.headersSent) {
      res.end();
      return;
    }
    const known = error instanceof HttpsError ? error : guestLifecycleBlockedHttpsError(error);
    if (!known) console.error("[rideChat] request failed", (error as { code?: string })?.code);
    const response = known ?? new HttpsError("unavailable", "채팅 서버에 연결할 수 없습니다.");
    res.status(response.httpErrorCode.status).json({ error: response.toJSON() });
  }
});

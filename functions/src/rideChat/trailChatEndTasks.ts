import { getFirestore } from "firebase-admin/firestore";
import { getFunctions } from "firebase-admin/functions";
import { createHash } from "node:crypto";
import { onTaskDispatched } from "firebase-functions/v2/tasks";
import { REGION } from "../region.js";
import { getDefaultRtdbOrNull } from "../rtdbInstances.js";
import { createOpenChatStore } from "./openChatStore.js";
import { createTrailChatEndMonitor, trailChatTaskId, type TrailChatTask } from "./trailChatEndMonitor.js";
import type { ChatRoomKey, ChatTrailKey } from "./openChatCore.js";
import { expireChatInvite } from "./chatInvites.js";

export const CHAT_SESSION_MS = 90_000;
const retryConfig = { maxAttempts: 10, minBackoffSeconds: 1, maxBackoffSeconds: 30 };

type ChatExpiry = { room: ChatRoomKey; atMs: number } | { invitation: { uid: string; id: string }; atMs: number };

async function scheduleChatExpiry(data: ChatExpiry): Promise<void> {
  const id = createHash("sha256").update(JSON.stringify(data)).digest("hex");
  try {
    await getFunctions().taskQueue<ChatExpiry>(`locations/${REGION}/functions/expireRideChatSession`)
      .enqueue(data, { id, scheduleTime: new Date(data.atMs), dispatchDeadlineSeconds: 30 });
  } catch (error) {
    if ((error as { code?: string }).code !== "functions/task-already-exists") throw error;
  }
}

export function scheduleChatSessionExpiry(room: ChatRoomKey, atMs: number) {
  return scheduleChatExpiry({ room, atMs });
}

export function scheduleChatInviteExpiry(uid: string, id: string, atMs: number) {
  return scheduleChatExpiry({ invitation: { uid, id }, atMs });
}

export const expireRideChatSession = onTaskDispatched<ChatExpiry>({
  region: REGION, timeoutSeconds: 30, retryConfig,
}, async ({ data }) => {
  if (Date.now() < data.atMs) throw new Error("Chat session task arrived before its deadline");
  if ("invitation" in data) {
    await expireChatInvite(getFirestore(), data.invitation.uid, data.invitation.id, data.atMs);
    return;
  }
  const db = getDefaultRtdbOrNull();
  if (!db) throw new Error("RTDB is unavailable for Trail chat");
  await createOpenChatStore(db).apply(data.room, { type: "advance" });
});

export async function notifyTrailChatLeaseReleased(trail: ChatTrailKey): Promise<void> {
  const db = getDefaultRtdbOrNull();
  if (!db) return;
  const room = await createOpenChatStore(db).readTrailState(trail);
  if (room && !room.closed) await trailChatEndMonitor().onLeaseReleased(room.key);
}

async function enqueueTrailChatTask(task: TrailChatTask): Promise<void> {
  try {
    await getFunctions().taskQueue<TrailChatTask>(`locations/${REGION}/functions/advanceTrailChatEnd`)
      .enqueue(task, { id: trailChatTaskId(task), scheduleTime: new Date(task.atMs), dispatchDeadlineSeconds: 30 });
  } catch (error) {
    if ((error as { code?: string }).code !== "functions/task-already-exists") throw error;
  }
}

export function trailChatEndMonitor() {
  const db = getDefaultRtdbOrNull();
  if (!db) throw new Error("RTDB is unavailable for Trail chat");
  return createTrailChatEndMonitor(getFirestore(), createOpenChatStore(db), enqueueTrailChatTask);
}

export const advanceTrailChatEnd = onTaskDispatched<TrailChatTask>({
  region: REGION,
  timeoutSeconds: 30,
  retryConfig,
}, async ({ data }) => {
  if (!data || !/^[a-f0-9]{64}$/.test(data.monitorId) || !Number.isSafeInteger(data.atMs) || data.atMs < 0
    || (data.phase !== "check-leases" && data.phase !== "expire-chat")) return;
  await trailChatEndMonitor().dispatch(data);
});

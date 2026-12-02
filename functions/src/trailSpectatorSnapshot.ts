import { createHash } from "node:crypto";
import { getFirestore, Timestamp, type DocumentData } from "firebase-admin/firestore";
import { getFunctions } from "firebase-admin/functions";
import { onDocumentDeleted } from "firebase-functions/v2/firestore";
import { onTaskDispatched } from "firebase-functions/v2/tasks";
import { REGION } from "./region.js";
import { OPEN_TRAIL_LISTINGS_COLLECTION } from "./openTrailListingCore.js";
import { TRAILS_COLLECTION, TRAIL_LIVE_PUBLICATION_RIDES_SUBCOLLECTION } from "./trailPaths.js";

export const TRAIL_SPECTATOR_SNAPSHOTS = "trailSpectatorSnapshots";
export const TRAIL_SPECTATOR_SNAPSHOT_ID = "current";
const MIN_RIDERS = 16;
const MAX_ROWS = 512;
const WINDOW_MS = 8_000;
const ACTIVE_MS = 240_000;
const CACHE_LIMIT = 1024;

type RefreshTask = { trailId: string };
const queued = new Map<string, Promise<void>>();
const eligibility = new Map<string, { until: number; pending: Promise<boolean> }>();

async function isDensePublicListing(trailId: string, now: number): Promise<boolean> {
  const cached = eligibility.get(trailId);
  if (cached && cached.until > now) return cached.pending;
  const pending = getFirestore().collection(OPEN_TRAIL_LISTINGS_COLLECTION).doc(trailId).get()
    .then((snap) => Number(snap.get("riderCount")) >= MIN_RIDERS);
  if (eligibility.size >= CACHE_LIMIT) eligibility.clear();
  eligibility.set(trailId, { until: now + 24_000, pending });
  try {
    return await pending;
  } catch (err) {
    if (eligibility.get(trailId)?.pending === pending) eligibility.delete(trailId);
    throw err;
  }
}

export function spectatorRefreshWindow(trailId: string, now: number) {
  const at = (Math.floor(now / WINDOW_MS) + 1) * WINDOW_MS;
  const id = createHash("sha256").update(JSON.stringify([trailId, at])).digest("hex");
  return { id, at };
}

async function enqueueRefresh(trailId: string, now: number): Promise<void> {
  if (process.env.FUNCTIONS_EMULATOR === "true" && !process.env.CLOUD_TASKS_EMULATOR_HOST) return;
  const { id, at } = spectatorRefreshWindow(trailId, now);
  const existing = queued.get(id);
  if (existing) return existing;
  const pending = getFunctions().taskQueue<RefreshTask>(`locations/${REGION}/functions/refreshTrailSpectatorSnapshot`)
    .enqueue({ trailId }, { id, scheduleTime: new Date(at), dispatchDeadlineSeconds: 30 })
    .catch((error: unknown) => {
      if ((error as { code?: string }).code !== "functions/task-already-exists") throw error;
    });
  if (queued.size >= CACHE_LIMIT) queued.clear();
  queued.set(id, pending);
  try {
    await pending;
  } catch (err) {
    if (queued.get(id) === pending) queued.delete(id);
    throw err;
  }
}

const numberOrNull = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : null;

export function toSpectatorSnapshotRow(uid: string, source: DocumentData) {
  const publicationId = typeof source.publicationId === "string" ? source.publicationId.trim() : "";
  const progressRatio = numberOrNull(source.progressRatio);
  const lastSeenAtMs = source.lastSeenAt instanceof Timestamp ? source.lastSeenAt.toMillis() : null;
  if (!publicationId || progressRatio === null || lastSeenAtMs === null) return null;
  const phase = source.ridePhase;
  return {
    uid,
    publicationId,
    progressRatio: Math.max(0, Math.min(1, progressRatio)),
    lastSeenAtMs,
    distMeters: numberOrNull(source.distMeters),
    speedMps: numberOrNull(source.speedMps),
    displayName: typeof source.displayName === "string" ? source.displayName : null,
    ridePhase: phase === "live" || phase === "paused" || phase === "completed" ? phase : null,
  };
}

export async function buildTrailSpectatorSnapshot(trailId: string, now = Date.now()): Promise<void> {
  const db = getFirestore();
  const trail = db.collection(TRAILS_COLLECTION).doc(trailId);
  const board = trail.collection(TRAIL_SPECTATOR_SNAPSHOTS).doc(TRAIL_SPECTATOR_SNAPSHOT_ID);
  const snapshot = await trail.collection(TRAIL_LIVE_PUBLICATION_RIDES_SUBCOLLECTION)
    .where("lastSeenAt", ">=", Timestamp.fromMillis(now - ACTIVE_MS))
    .limit(MAX_ROWS + 1).get();
  const rows = snapshot.docs.map((row) => toSpectatorSnapshotRow(row.id, row.data())).filter((row) => row !== null);
  const complete = snapshot.size <= MAX_ROWS && rows.length >= MIN_RIDERS &&
    Buffer.byteLength(JSON.stringify(rows)) <= 700_000;
  const generatedAtMs = snapshot.readTime.toMillis();
  await db.runTransaction(async (transaction) => {
    const [parent, previous] = await transaction.getAll(trail, board);
    if (Number(previous.get("generatedAtMs")) >= generatedAtMs) return;
    if (!parent.exists || parent.get("visibility") !== "open" || parent.get("status") !== "open") {
      if (previous.exists) transaction.delete(board);
      return;
    }
    if (!complete) {
      // Keep the watermark so a slower worker cannot republish an older populated result.
      transaction.set(board, { version: 1, generatedAtMs, rows: null });
      return;
    }
    transaction.set(board, { version: 1, generatedAtMs, rows });
  });
}

export async function queueTrailSpectatorRefresh(trailId: string): Promise<void> {
  if (trailId === "default") return;
  const now = Date.now();
  if (await isDensePublicListing(trailId, now)) await enqueueRefresh(trailId, now);
}

export const queueTrailSpectatorSnapshotAfterDeletion = onDocumentDeleted({
  document: `${TRAILS_COLLECTION}/{trailId}/${TRAIL_LIVE_PUBLICATION_RIDES_SUBCOLLECTION}/{uid}`,
  region: REGION,
  retry: true,
}, async (event) => {
  const trailId = event.params.trailId;
  if (trailId === "default") return;
  const now = Date.now();
  if (await isDensePublicListing(trailId, now)) {
    await enqueueRefresh(trailId, now);
    return;
  }
  // A deletion must invalidate a published projection even after the listing has shrunk.
  const board = getFirestore().collection(TRAILS_COLLECTION).doc(trailId)
    .collection(TRAIL_SPECTATOR_SNAPSHOTS).doc(TRAIL_SPECTATOR_SNAPSHOT_ID);
  if ((await board.get()).exists) await enqueueRefresh(trailId, now);
});

export const refreshTrailSpectatorSnapshot = onTaskDispatched<RefreshTask>({
  region: REGION,
  timeoutSeconds: 30,
  retryConfig: { maxAttempts: 4, minBackoffSeconds: 1 },
  rateLimits: { maxConcurrentDispatches: 100, maxDispatchesPerSecond: 100 },
}, async ({ data }) => {
  const trailId = data?.trailId;
  if (typeof trailId !== "string" || trailId === "default" || !trailId || trailId.includes("/")) return;
  await buildTrailSpectatorSnapshot(trailId);
});

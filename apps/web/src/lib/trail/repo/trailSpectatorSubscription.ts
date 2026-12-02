import { doc, onSnapshot, type FirestoreError } from "firebase/firestore";
import { getFirebaseFirestore } from "../../firebase/app";
import { trackUnderlyingReadSubscription } from "../../debug/readSubscriptionMeters";
import { createTrailSubscriptionHub } from "../keyedSubscriptionHub";
import { sanitizeTrailId } from "../trailId";
import type { TrailLivePublicationRideRow } from "../trailTypes";
import { TRAILS_COLLECTION } from "./firestoreTrailPaths";
import { acquireTrailLivePublicationRidesSubscription } from "./livePublicationRidesSubscriptionHub";
import { isTrailLivePublicationRideRowFresh } from "./firestoreTrailLivePublicationRides";

const MIN_RIDERS = 16;
export const SNAPSHOT_MAX_AGE_MS = 24_000;
type Rows = TrailLivePublicationRideRow[];
type Publish = (rows: Rows) => void;
export type TrailSpectatorBoard = { generatedAtMs: number; rows: Rows };
type Board = TrailSpectatorBoard;
type Stop = () => void;
type Listener = { stop?: Stop };

export function decodeTrailSpectatorSnapshot(data: unknown, now: number): Board | null {
  if (!data || typeof data !== "object") return null;
  const { version, generatedAtMs, rows } = data as Record<string, unknown>;
  if (version !== 1 || typeof generatedAtMs !== "number" || !Number.isFinite(generatedAtMs) ||
    generatedAtMs > now + SNAPSHOT_MAX_AGE_MS || now - generatedAtMs >= SNAPSHOT_MAX_AGE_MS ||
    !Array.isArray(rows) || rows.length < MIN_RIDERS) return null;
  const parsed: Rows = [];
  for (const row of rows) {
    if (!row || typeof row.uid !== "string" || typeof row.publicationId !== "string" ||
      !Number.isFinite(row.progressRatio) || !Number.isFinite(row.lastSeenAtMs)) return null;
    parsed.push({
      ...row,
      // Account for time already spent waiting for the board to be generated.
      receivedAtLocalMs: now - Math.max(0, generatedAtMs - row.lastSeenAtMs),
    });
  }
  return { generatedAtMs, rows: parsed };
}

export function subscribeSpectatorRows(options: {
  viewerUid: string | null;
  onRows: Publish;
  subscribeRaw: (onRows: Publish) => Stop;
  subscribeBoard: (onBoard: (board: Board | null) => void, onError: () => void) => Stop;
}): Stop {
  let raw: Listener | undefined;
  let board: Listener | undefined;
  let expires: ReturnType<typeof setTimeout> | undefined;
  let boardDenied = false;
  let stopped = false;

  function closeRaw() {
    const old = raw;
    raw = undefined;
    old?.stop?.();
  }
  function closeBoard() {
    const old = board;
    board = undefined;
    clearTimeout(expires);
    old?.stop?.();
  }
  function openBoard() {
    if (board || boardDenied) return;
    const opening: Listener = {};
    board = opening;
    opening.stop = options.subscribeBoard((next) => {
      if (stopped || board !== opening) return;
      clearTimeout(expires);
      if (!next) {
        openRaw();
        return;
      }
      options.onRows(next.rows.filter((row) => row.uid !== options.viewerUid));
      closeRaw();
      expires = setTimeout(openRaw, Math.max(0, SNAPSHOT_MAX_AGE_MS - (Date.now() - next.generatedAtMs)));
    }, () => {
      if (stopped || board !== opening) return;
      boardDenied = true;
      closeBoard();
      openRaw();
    });
    if (board !== opening) opening.stop();
  }
  function openRaw() {
    if (stopped || raw) return;
    const opening: Listener = {};
    raw = opening;
    opening.stop = options.subscribeRaw((rows) => {
      if (stopped || raw !== opening) return;
      if (!opening.stop && rows.length === 0) return;
      options.onRows(rows);
      if (rows.filter(isTrailLivePublicationRideRowFresh).length >= MIN_RIDERS) openBoard();
      else closeBoard();
    });
    if (raw !== opening) opening.stop();
  }
  openRaw();
  return () => {
    stopped = true;
    closeRaw();
    closeBoard();
  };
}

const boardHub = createTrailSubscriptionHub<Board, FirestoreError>({
  sanitizeTrailId,
  noteUnderlyingDelivery: () => {},
  defaultSubscribe: (trailId, publish, fail) => trackUnderlyingReadSubscription(
    "trailSpectatorSnapshot",
    onSnapshot(
      doc(getFirebaseFirestore(), TRAILS_COLLECTION, trailId, "trailSpectatorSnapshots", "current"),
      { includeMetadataChanges: true },
      (snapshot) => {
        if (snapshot.metadata.fromCache) return;
        const board = decodeTrailSpectatorSnapshot(snapshot.data(), Date.now());
        publish(board ? [board] : []);
      },
      fail,
    ),
  ),
});

export function acquireTrailSpectatorBoard(
  trailId: string,
  onBoard: (board: Board | null) => void,
  onError: () => void,
): Stop {
  return boardHub.acquire(trailId, ([board]) => {
    onBoard(board && Date.now() - board.generatedAtMs < SNAPSHOT_MAX_AGE_MS ? board : null);
  }, onError);
}

const hub = createTrailSubscriptionHub<TrailLivePublicationRideRow, FirestoreError>({
  sanitizeTrailId: (key) => key,
  noteUnderlyingDelivery: () => {},
  defaultSubscribe: (key, onRows, onError) => {
    const [trailId, viewerUid] = JSON.parse(key) as [string, string | null];
    return subscribeSpectatorRows({
      viewerUid,
      onRows,
      subscribeRaw: (publish) => acquireTrailLivePublicationRidesSubscription(trailId, publish, onError, viewerUid),
      subscribeBoard: (publish, fail) => acquireTrailSpectatorBoard(trailId, publish, fail),
    });
  },
});

export function acquireTrailSpectatorSubscription(
  trailId: string,
  onRows: Publish,
  onError?: (error: FirestoreError) => void,
  viewerUid?: string | null,
): Stop {
  return hub.acquire(JSON.stringify([sanitizeTrailId(trailId), viewerUid || null]), onRows, onError);
}

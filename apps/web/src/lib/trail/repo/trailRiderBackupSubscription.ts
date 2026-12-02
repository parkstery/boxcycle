import type { FirestoreError } from "firebase/firestore";
import type { TrailLivePublicationRideRow } from "../trailTypes";
import { SPECTATOR_LIVE_RIDE_STALE_MS } from "../trailLivePolicy";
import { subscribeTrailRiderLiveRide } from "./firestoreTrailLivePublicationRides";
import { acquireTrailLivePublicationRidesSubscription } from "./livePublicationRidesSubscriptionHub";
import { acquireTrailSpectatorBoard, SNAPSHOT_MAX_AGE_MS, type TrailSpectatorBoard } from "./trailSpectatorSubscription";

type Row = TrailLivePublicationRideRow;
type Stop = () => void;
type Listener = { stop?: Stop };
type NearListener = Listener & { row?: Row | null };
const NEAR_WARM_TIMEOUT_MS = 2_500;
// A 16-document backup plus the 8-second summary only saves reads in a larger crowd.
export const MIN_RIDER_BACKUP_PEERS = 24;

export function createTrailRiderBackupSubscription(options: {
  viewerUid: string;
  onRows: (rows: Row[]) => void;
  subscribeFull: (publish: (rows: Row[]) => void) => Stop;
  subscribeBoard: (publish: (board: TrailSpectatorBoard | null) => void, fail: () => void) => Stop;
  subscribeNear: (uid: string, publish: (row: Row | null) => void, fail: () => void) => Stop;
}) {
  let full: Listener | undefined;
  let boardListener: Listener | undefined;
  let board: TrailSpectatorBoard | null = null;
  let expires: ReturnType<typeof setTimeout> | undefined;
  let warmTimeout: ReturnType<typeof setTimeout> | undefined;
  let targets: Set<string> | null = null;
  let retained = new Set<string>();
  const near = new Map<string, NearListener>();
  let stopped = false;
  let reconciling = false;
  let nearDenied = false;

  function pruneNear(keep: ReadonlySet<string>) {
    for (const [uid, listener] of near) {
      if (keep.has(uid)) continue;
      near.delete(uid);
      listener.stop?.();
    }
  }

  function closeFull() {
    const old = full;
    full = undefined;
    old?.stop?.();
  }

  function openFull() {
    if (stopped || full) return;
    const opening: Listener = {};
    full = opening;
    opening.stop = options.subscribeFull((rows) => {
      if (stopped || full !== opening || (!opening.stop && rows.length === 0)) return;
      if (!board || !targets || nearDenied) {
        retained = new Set();
        pruneNear(retained);
      }
      options.onRows(rows);
    });
    if (full !== opening) opening.stop();
  }

  function emitBoardRows() {
    if (stopped || reconciling || !board || !targets || nearDenied) return;
    const ready = [...targets].every((uid) => near.get(uid)?.row !== undefined);
    if (ready) {
      clearTimeout(warmTimeout);
      warmTimeout = undefined;
      retained = targets;
      pruneNear(retained);
      closeFull();
    } else {
      if (full) return;
      // Keep the previous near backup until the new set has answered.
      warmTimeout ??= setTimeout(() => {
        warmTimeout = undefined;
        openFull();
      }, NEAR_WARM_TIMEOUT_MS);
    }
    const merged = new Map(board.rows.filter((row) => row.uid !== options.viewerUid).map((row) => [row.uid, row]));
    for (const [uid, listener] of near) {
      if (listener.row) merged.set(uid, listener.row);
      else if (listener.row === null) merged.delete(uid);
    }
    options.onRows([...merged.values()]);
  }

  function reconcileNear() {
    if (!board || !targets || nearDenied) return;
    reconciling = true;
    pruneNear(new Set([...retained, ...targets]));
    for (const uid of targets) {
      if (nearDenied) break;
      if (near.has(uid)) continue;
      const opening: NearListener = {};
      near.set(uid, opening);
      opening.stop = options.subscribeNear(uid, (row) => {
        if (stopped || near.get(uid) !== opening) return;
        opening.row = row;
        emitBoardRows();
      }, () => {
        if (stopped || near.get(uid) !== opening) return;
        nearDenied = true;
        clearTimeout(warmTimeout);
        warmTimeout = undefined;
        if (full) pruneNear(new Set());
        else openFull();
      });
      if (near.get(uid) !== opening) opening.stop();
    }
    reconciling = false;
    emitBoardRows();
  }

  function loseBoard() {
    clearTimeout(expires);
    clearTimeout(warmTimeout);
    warmTimeout = undefined;
    board = null;
    openFull();
  }

  function closeBoard() {
    const old = boardListener;
    boardListener = undefined;
    old?.stop?.();
    loseBoard();
  }

  function openBoard() {
    if (boardListener) return;
    const opening: Listener = {};
    boardListener = opening;
    opening.stop = options.subscribeBoard((next) => {
      if (stopped || boardListener !== opening) return;
      if (!next || next.rows.filter((row) => row.uid !== options.viewerUid && row.lastSeenAtMs !== null &&
        next.generatedAtMs - row.lastSeenAtMs <= SPECTATOR_LIVE_RIDE_STALE_MS).length < MIN_RIDER_BACKUP_PEERS) {
        loseBoard();
        return;
      }
      clearTimeout(expires);
      board = next;
      expires = setTimeout(loseBoard, Math.max(0, SNAPSHOT_MAX_AGE_MS - (Date.now() - next.generatedAtMs)));
      reconcileNear();
    }, () => {
      if (!stopped && boardListener === opening) loseBoard();
    });
    if (boardListener !== opening) opening.stop();
  }

  openFull();
  return {
    setTargets(uids: readonly string[] | null) {
      if (stopped) return;
      if (uids === null) {
        if (targets === null) return;
        targets = null;
        nearDenied = false;
        closeBoard();
        return;
      }
      if (targets?.size === uids.length && uids.every((uid) => targets?.has(uid))) return;
      targets = new Set(uids);
      if (boardListener) reconcileNear();
      else openBoard();
    },
    stop() {
      stopped = true;
      closeBoard();
      closeFull();
      pruneNear(new Set());
    },
  };
}

export function acquireTrailRiderBackupSubscription(
  trailId: string,
  viewerUid: string,
  onRows: (rows: Row[]) => void,
  onError: (error: FirestoreError) => void,
) {
  return createTrailRiderBackupSubscription({
    viewerUid,
    onRows,
    subscribeFull: (publish) => acquireTrailLivePublicationRidesSubscription(trailId, publish, onError, viewerUid),
    subscribeBoard: (publish, fail) => acquireTrailSpectatorBoard(trailId, publish, fail),
    subscribeNear: (uid, publish, fail) => subscribeTrailRiderLiveRide(trailId, uid, publish, fail),
  });
}

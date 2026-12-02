import { SPECTATOR_LIVE_RIDE_STALE_MS } from "../../trail/trailLivePolicy";
import type { TrailLivePublicationRideRow } from "../../trail/trailTypes";
import type { RtdbTrailMotionRow } from "./rtdbTrailMotion";

// Keep small Trails on the existing discovery path. In a crowded Trail,
// each additional high-frequency subscription needs to displace another.
const RIDER_LIMIT = 16;
const RETURN_TO_FULL_AT = 12;
const RETAIN_WITHIN_M = 20;

type Stop = () => void;
type PushRows = (rows: RtdbTrailMotionRow[]) => void;

function isRiderKey(uid: string): boolean {
  return uid.length > 0 && Array.from(uid).every((char) =>
    char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127 && !".#$[]/".includes(char));
}

type ReceiveScopeOptions = {
  uid: string;
  publicationId: string;
  subscribeTrail: (onRows: PushRows, onError: (error: Error) => void) => Stop;
  subscribeRider: (uid: string, onRow: (row: RtdbTrailMotionRow | null) => void) => Stop;
  onRows: PushRows;
  onError: (error: Error) => void;
  onTargetsChange?: (uids: readonly string[] | null, activePeerCount: number) => void;
};

export function createTrailMotionReceiveScope(options: ReceiveScopeOptions) {
  let mode: "full" | "limited" | undefined;
  let stopped = false;
  let stopTrail: Stop | undefined;
  let trailGeneration = 0;
  const riders = new Map<string, { stop?: Stop }>();
  const motion = new Map<string, RtdbTrailMotionRow>();
  const emit = () => options.onRows([...motion.values()].sort((a, b) => a.uid.localeCompare(b.uid)));
  let lastTargetKey: string | null = null;

  function publishTargets(uids: readonly string[] | null, activePeerCount = 0) {
    const key = uids === null ? null : JSON.stringify([uids, activePeerCount]);
    if (lastTargetKey === key) return;
    lastTargetKey = key;
    options.onTargetsChange?.(uids, activePeerCount);
  }

  function openFull() {
    if (mode === "full") return;
    mode = "full";
    for (const entry of riders.values()) entry.stop?.();
    riders.clear();
    const generation = ++trailGeneration;
    stopTrail = options.subscribeTrail((rows) => {
      if (stopped || generation !== trailGeneration) return;
      motion.clear();
      for (const row of rows) motion.set(row.uid, row);
      options.onRows(rows);
    }, (error) => {
      if (stopped || generation !== trailGeneration) return;
      motion.clear();
      options.onError(error);
    });
    publishTargets(null);
  }

  return {
    refresh(rows: readonly TrailLivePublicationRideRow[] | null, selfDistM: number, routeLenM: number, nowMs: number) {
      if (stopped) return;
      if (rows === null) {
        openFull();
        return;
      }
      const active = rows.filter((row) => row.uid !== options.uid && isRiderKey(row.uid) &&
        row.lastSeenAtMs !== null && nowMs - row.lastSeenAtMs <= SPECTATOR_LIVE_RIDE_STALE_MS);
      if (active.length <= (mode === "limited" ? RETURN_TO_FULL_AT : RIDER_LIMIT)) {
        openFull();
        return;
      }

      const ranked = active
        .filter((row) => row.publicationId.trim() === options.publicationId)
        .map((row) => {
          const ageSec = Math.max(0, Math.min(12, (nowMs - row.lastSeenAtMs!) / 1000));
          const drift = row.ridePhase === "live" ? (row.speedMps ?? 0) * ageSec : 0;
          const distM = (row.distMeters ?? row.progressRatio * routeLenM) + drift;
          const retention = riders.has(row.uid) ? RETAIN_WITHIN_M : 0;
          const relativeM = distM - selfDistM;
          return { uid: row.uid, relativeM, score: Math.abs(relativeM) - retention };
        })
        .sort((a, b) => a.score - b.score || a.uid.localeCompare(b.uid));
      const target = new Set<string>();
      // The closest rider on either side drives the existing front/back HUD.
      const ahead = ranked.find((row) => row.relativeM >= 0);
      const behind = ranked.find((row) => row.relativeM < 0);
      if (ahead) target.add(ahead.uid);
      if (behind) target.add(behind.uid);
      for (const row of ranked) {
        if (target.size === RIDER_LIMIT) break;
        target.add(row.uid);
      }

      mode = "limited";
      ++trailGeneration;
      stopTrail?.();
      stopTrail = undefined;
      for (const [uid, entry] of riders) {
        if (target.has(uid)) continue;
        riders.delete(uid);
        entry.stop?.();
      }
      let rowsRemoved = false;
      for (const uid of motion.keys()) {
        if (!target.has(uid)) rowsRemoved = motion.delete(uid) || rowsRemoved;
      }
      if (rowsRemoved) emit();
      for (const uid of target) {
        if (riders.has(uid)) continue;
        const entry: { stop?: Stop } = {};
        riders.set(uid, entry);
        entry.stop = options.subscribeRider(uid, (row) => {
          if (stopped || riders.get(uid) !== entry) return;
          if (row) motion.set(uid, row);
          else if (!motion.delete(uid)) return;
          emit();
        });
      }
      publishTargets([...target].sort(), active.length);
    },
    stop() {
      stopped = true;
      stopTrail?.();
      for (const entry of riders.values()) entry.stop?.();
      riders.clear();
      motion.clear();
    },
  };
}

import { Timestamp, type DocumentSnapshot } from "firebase-admin/firestore";
import { isDiscardableRideRecord } from "../rideRecordPolicy.js";

const MIN_OVERLAP_MS = 5 * 60 * 1000;
const MAX_OBSERVATION_GAP_MS = 40 * 1000;
const MAX_RANGES = 128;
const DAY_MS = 86_400_000;
type RunningRange = { startMs: number; endMs: number };
export type RideObservation = { epoch: number; running: boolean };

export type RideObservationState = {
  trailGeneration: string;
  acquiredAtMs: number;
  last?: RideObservation & { atMs: number };
  ranges: RunningRange[];
};

export function isSocialMember(provider: unknown): boolean {
  return typeof provider === "string" && provider.length > 0 && provider !== "anonymous";
}

export function newRideObservation(trail: DocumentSnapshot, now: number): RideObservationState | null {
  if (!trail.createTime || trail.id === "default") return null;
  const { seconds, nanoseconds } = trail.createTime;
  return { trailGeneration: `${trail.id}:${seconds}:${nanoseconds}`, acquiredAtMs: now, ranges: [] };
}

export function observeRide(
  state: RideObservationState | null | undefined,
  sample: unknown,
  now: number,
): RideObservationState | null {
  if (!state) return null;
  const observation = sample as Partial<RideObservation> | null | undefined;
  if (!observation || typeof observation.epoch !== "number" || !Number.isSafeInteger(observation.epoch)
    || observation.epoch < 1 || typeof observation.running !== "boolean") {
    return { trailGeneration: state.trailGeneration, acquiredAtMs: state.acquiredAtMs, ranges: state.ranges };
  }
  const { epoch, running } = observation;
  const previous = state.last;
  if (previous && (now <= previous.atMs || previous.epoch > epoch
    || (previous.epoch === epoch && !previous.running && running))) return state;

  const ranges = [...state.ranges];
  if (previous?.running && previous.epoch === epoch && now - previous.atMs <= MAX_OBSERVATION_GAP_MS) {
    const tail = ranges.at(-1);
    if (tail?.endMs === previous.atMs) ranges[ranges.length - 1] = { ...tail, endMs: now };
    else ranges.push({ startMs: previous.atMs, endMs: now });
  }
  return { ...state, last: { epoch, running, atMs: now }, ranges: ranges.slice(-MAX_RANGES) };
}

export function hasEvidenceDuration(state: RideObservationState | null | undefined): state is RideObservationState {
  return Boolean(state && state.ranges.reduce((sum, range) => sum + range.endMs - range.startMs, 0) >= MIN_OVERLAP_MS);
}

export function finalizeRideEvidence(
  state: RideObservationState, ride: DocumentSnapshot, uid: string, trailId: string,
) {
  const rideCreatedAt = ride.createTime;
  if (!rideCreatedAt || rideCreatedAt.toMillis() < state.acquiredAtMs
    || ride.get("userId") !== uid || ride.get("trailId") !== trailId || ride.get("status") !== "completed") return null;
  const elapsedSec = Number(ride.get("elapsedSec"));
  if (elapsedSec < MIN_OVERLAP_MS / 1000
    || isDiscardableRideRecord(ride.get("distanceMeters"), elapsedSec, ride.get("intervalWorkouts"))) return null;
  const rideFinishedMs = rideCreatedAt.toMillis();
  const ranges = state.ranges
    .map(({ startMs, endMs }) => ({ startMs, endMs: Math.min(endMs, rideFinishedMs) }))
    .filter(({ startMs, endMs }) => endMs > startMs);
  if (!hasEvidenceDuration({ ...state, ranges })) return null;
  return {
    uid,
    trailId,
    trailGeneration: state.trailGeneration,
    startedAt: Timestamp.fromMillis(ranges[0].startMs),
    endedAt: Timestamp.fromMillis(ranges[ranges.length - 1].endMs),
    runningIntervals: ranges,
    wasGuest: false,
    expiresAt: Timestamp.fromMillis(rideFinishedMs + 30 * DAY_MS),
  };
}

export type RideEvidence = NonNullable<ReturnType<typeof finalizeRideEvidence>>;
export const evidenceCutoff = (now: number) => Timestamp.fromMillis(now - 30 * DAY_MS);

export function ridesOverlap(
  own: RideEvidence, other: RideEvidence, cutoff: number,
): boolean {
  if (own.wasGuest !== false || other.wasGuest !== false || own.uid === other.uid
    || own.trailId !== other.trailId || own.trailGeneration !== other.trailGeneration
    || own.trailId === "default") return false;
  let a = 0;
  let b = 0;
  let total = 0;
  while (a < own.runningIntervals.length && b < other.runningIntervals.length) {
    const first = own.runningIntervals[a];
    const second = other.runningIntervals[b];
    const end = Math.min(first.endMs, second.endMs);
    const start = Math.max(first.startMs, second.startMs, cutoff);
    total += Math.max(0, end - start);
    if (total >= MIN_OVERLAP_MS) return true;
    if (first.endMs <= second.endMs) a++;
    else b++;
  }
  return false;
}

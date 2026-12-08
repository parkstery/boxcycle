const ELIGIBILITY_WINDOW_MS = 30 * 24 * 60 * 60 * 1_000;
const REQUIRED_OVERLAP_MS = 5 * 60 * 1_000;

type Interval = { startMs: number; endMs: number };
type TrailGeneration = { trailId: string; trailGeneration: string };

export type RideProof = TrailGeneration & {
  uid: string;
  wasGuest: boolean;
  runningIntervals: readonly Interval[];
};

export type PublicTrailProof = TrailGeneration & {
  // Only intervals supported by server-side visibility history belong here.
  publicIntervals: readonly Interval[];
};

function sameTrail(a: TrailGeneration, b: TrailGeneration): boolean {
  return a.trailId === b.trailId && a.trailGeneration === b.trailGeneration;
}

function normalize(intervals: readonly Interval[], from: number, to: number): Interval[] {
  const sorted = intervals
    .filter(({ startMs, endMs }) => Number.isFinite(startMs) && Number.isFinite(endMs))
    .map(({ startMs, endMs }) => ({ startMs: Math.max(startMs, from), endMs: Math.min(endMs, to) }))
    .filter(({ startMs, endMs }) => endMs > startMs)
    .sort((a, b) => a.startMs - b.startMs);
  const merged: Interval[] = [];
  for (const interval of sorted) {
    const previous = merged.at(-1);
    if (previous && previous.endMs >= interval.startMs) {
      previous.endMs = Math.max(previous.endMs, interval.endMs);
    } else {
      merged.push(interval);
    }
  }
  return merged;
}

function* intersect(a: Iterable<Interval>, b: Iterable<Interval>): Generator<Interval> {
  const left = a[Symbol.iterator]();
  const right = b[Symbol.iterator]();
  let x = left.next();
  let y = right.next();
  while (!x.done && !y.done) {
    const startMs = Math.max(x.value.startMs, y.value.startMs);
    const endMs = Math.min(x.value.endMs, y.value.endMs);
    if (endMs > startMs) yield { startMs, endMs };
    if (x.value.endMs === endMs) x = left.next();
    if (y.value.endMs === endMs) y = right.next();
  }
}

export function hasPublicCoRide(a: RideProof, b: RideProof, visibility: PublicTrailProof | null, nowMs: number): boolean {
  if (!Number.isFinite(nowMs) || !visibility || a.uid === b.uid || a.wasGuest !== false || b.wasGuest !== false
    || !a.trailId || a.trailId === "default" || !a.trailGeneration || !sameTrail(a, b) || !sameTrail(a, visibility)) {
    return false;
  }
  const from = nowMs - ELIGIBILITY_WINDOW_MS;
  const sharedRunning = intersect(normalize(a.runningIntervals, from, nowMs), normalize(b.runningIntervals, from, nowMs));
  const publicRunning = intersect(sharedRunning, normalize(visibility.publicIntervals, from, nowMs));
  let overlapMs = 0;
  for (const { startMs, endMs } of publicRunning) {
    overlapMs += endMs - startMs;
    if (overlapMs >= REQUIRED_OVERLAP_MS) return true;
  }
  return false;
}

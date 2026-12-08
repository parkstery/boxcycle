import assert from "node:assert/strict";
import test from "node:test";
import { hasPublicCoRide, type PublicTrailProof, type RideProof } from "./publicCoRide.js";

const minute = 60_000;
const day = 24 * 60 * minute;
const now = 60 * day;
const cutoff = now - 30 * day;
const start = now - 20 * minute;
const trail = { trailId: "trail", trailGeneration: "generation-1" };
const interval = (startMs: number, endMs: number) => ({ startMs, endMs });
const ride = (uid: string, ...runningIntervals: RideProof["runningIntervals"]): RideProof => ({
  ...trail, uid, wasGuest: false, runningIntervals,
});
const knownPublic: PublicTrailProof = { ...trail, publicIntervals: [interval(cutoff, now)] };

test("requires at least five minutes of actual shared riding", () => {
  const a = ride("a", interval(start, start + 10 * minute));
  const sharedStart = start + 5 * minute;
  assert.equal(hasPublicCoRide(a, ride("b", interval(sharedStart, now)), knownPublic, now), true);
  assert.equal(hasPublicCoRide(a, ride("b", interval(sharedStart + 1, now)), knownPublic, now), false);
});

test("excludes pauses and counts overlapping intervals only once", () => {
  const a = ride("a", interval(start, start + 10 * minute));
  const first = interval(start, start + 3 * minute);
  const lateStart = start + 6 * minute;
  assert.equal(hasPublicCoRide(a, ride("b", first, first, interval(lateStart, lateStart + minute)), knownPublic, now), false);
  assert.equal(hasPublicCoRide(a, ride("b", interval(lateStart, lateStart + 2 * minute), first), knownPublic, now), true);
});

test("counts only intervals with historical public evidence", () => {
  const running = interval(start, start + 8 * minute);
  const a = ride("a", running);
  const b = ride("b", running);
  assert.equal(hasPublicCoRide(a, b, null, now), false);
  assert.equal(hasPublicCoRide(a, b, { ...trail, publicIntervals: [interval(start, start + 4 * minute)] }, now), false);
  assert.equal(hasPublicCoRide(a, b, { ...trail, publicIntervals: [interval(start + 3 * minute, now)] }, now), true);
});

test("clips overlap to the last thirty days through the evaluation time", () => {
  const unboundedPublic = { ...trail, publicIntervals: [interval(cutoff - day, now + day)] };
  for (const [running, qualifies] of [
    [interval(cutoff - day, cutoff + 5 * minute), true],
    [interval(cutoff - day, cutoff + 5 * minute - 1), false],
    [interval(now - 5 * minute, now + day), true],
    [interval(now - 5 * minute + 1, now + day), false],
  ] as const) {
    assert.equal(hasPublicCoRide(ride("a", running), ride("b", running), unboundedPublic, now), qualifies);
  }
});

test("requires two different members and matching Trail identity and generation", () => {
  const running = interval(start, now);
  const a = ride("a", running);
  const b = ride("b", running);
  assert.equal(hasPublicCoRide(a, a, knownPublic, now), false);
  assert.equal(hasPublicCoRide(a, { ...b, wasGuest: true }, knownPublic, now), false);
  assert.equal(hasPublicCoRide(a, { ...b, trailId: "other" }, knownPublic, now), false);
  assert.equal(hasPublicCoRide(a, { ...b, trailGeneration: "generation-2" }, knownPublic, now), false);
  assert.equal(hasPublicCoRide(a, b, { ...knownPublic, trailGeneration: "generation-2" }, now), false);
});

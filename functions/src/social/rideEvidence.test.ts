import assert from "node:assert/strict";
import { test } from "node:test";
import { Timestamp, type DocumentSnapshot } from "firebase-admin/firestore";
import {
  finalizeRideEvidence, hasEvidenceDuration, isSocialMember, newRideObservation, observeRide, ridesOverlap,
  type RideEvidence,
} from "./rideEvidence.js";

const min = 60_000;
const start = 1_800_000_000_000;
const fakeDoc = (id: string, createdMs: number, data: Record<string, unknown> = {}) => ({
  id, createTime: Timestamp.fromMillis(createdMs), get: (key: string) => data[key],
} as unknown as DocumentSnapshot);

function sampleRide(startMs: number, endMs: number, uid: string, trailId = "trail", generation = "trail:1:0"): RideEvidence {
  return {
    uid, trailId, trailGeneration: generation, startedAt: Timestamp.fromMillis(startMs),
    endedAt: Timestamp.fromMillis(endMs), expiresAt: Timestamp.fromMillis(endMs + min),
    wasGuest: false, runningIntervals: [{ startMs, endMs }],
  };
}

test("only actual server-observed running segments accumulate", () => {
  const trail = fakeDoc("trail", start);
  let observation = newRideObservation(trail, start);
  observation = observeRide(observation, { epoch: 1, running: true }, start + 10_000);
  observation = observeRide(observation, { epoch: 1, running: false }, start + 35_000);
  observation = observeRide(observation, { epoch: 1, running: true }, start + 45_000); // stale retry
  observation = observeRide(observation, { epoch: 2, running: true }, start + 60_000);
  observation = observeRide(observation, { epoch: 2, running: true }, start + 105_000); // missing heartbeat
  observation = observeRide(observation, { epoch: 3, running: true }, start + 120_000); // pause/resume coalesced
  observation = observeRide(observation, { epoch: 3, running: false }, start + 145_000);
  assert.deepEqual(observation?.ranges, [
    { startMs: start + 10_000, endMs: start + 35_000 },
    { startMs: start + 120_000, endMs: start + 145_000 },
  ]);
  assert.equal(hasEvidenceDuration(observation), false);
  assert.equal(newRideObservation(fakeDoc("default", start), start), null);
  assert.equal(isSocialMember("anonymous"), false);
  assert.equal(isSocialMember(undefined), false);
});

test("receipts require a completed non-discarded Ride owned by the lease rider and generation", () => {
  const finish = start + 5 * min;
  const state = {
    trailGeneration: "trail:1:0", acquiredAtMs: start,
    ranges: [{ startMs: start, endMs: finish }],
  };
  const ride = { userId: "a", trailId: "trail", status: "completed", elapsedSec: 300, distanceMeters: 1000 };
  assert.equal(finalizeRideEvidence(state, fakeDoc("r", finish, ride), "a", "trail")?.endedAt.toMillis(), finish);
  assert.equal(finalizeRideEvidence(state, fakeDoc("r", finish, ride), "b", "trail"), null);
  assert.equal(finalizeRideEvidence(state, fakeDoc("r", finish, ride), "a", "another"), null);
  assert.equal(finalizeRideEvidence(state, fakeDoc("r", finish, { ...ride, distanceMeters: 100 }), "a", "trail"), null);
  assert.equal(finalizeRideEvidence(state, fakeDoc("r", finish - 1, ride), "a", "trail"), null);
  assert.equal(finalizeRideEvidence(state, fakeDoc("r", start - 1, ride), "a", "trail"), null);
});

test("five-minute overlap is inclusive and clipped at thirty days for each Ride pair", () => {
  const own = sampleRide(start, start + 8 * min, "a");
  const other = sampleRide(start + 3 * min, start + 10 * min, "b");
  assert.equal(ridesOverlap(own, other, start), true);
  assert.equal(ridesOverlap(own, other, start + 3 * min + 1), false);
  assert.equal(ridesOverlap(own, { ...other, trailGeneration: "trail:2:0" }, start), false);
  assert.equal(ridesOverlap(own, { ...other, trailId: "other" }, start), false);
  assert.equal(ridesOverlap(own, { ...other, runningIntervals: [
    { startMs: start + 3 * min, endMs: start + 5 * min },
    { startMs: start + 6 * min, endMs: start + 10 * min },
  ] }, start), false);
});

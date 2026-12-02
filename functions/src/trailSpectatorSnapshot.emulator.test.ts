import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { spectatorRefreshWindow } from "./trailSpectatorSnapshot.js";

const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST ?? "";
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "";
const tasksHost = process.env.CLOUD_TASKS_EMULATOR_HOST ?? "";
const project = process.env.GCLOUD_PROJECT ?? "demo-trail-spectator";
if (!project.startsWith("demo-") ||
  ![firestoreHost, authHost, tasksHost].every((host) => /^(127\.0\.0\.1|localhost):\d+$/.test(host))) {
  throw new Error("Local Auth, Firestore and Tasks emulators and a demo project are required");
}
initializeApp({ projectId: project });
const db = getFirestore();

async function waitFor<T>(read: () => Promise<T | undefined>, timeoutMs = 35_000): Promise<T> {
  const until = Date.now() + timeoutMs;
  do {
    const value = await read();
    if (value !== undefined) return value;
    await delay(350);
  } while (Date.now() < until);
  throw new Error("Snapshot was not refreshed before the timeout");
}

test("refresh windows use one named task per Trail and bucket", () => {
  const first = spectatorRefreshWindow("a", 8000);
  assert.equal(first.at, 16000);
  assert.equal(first.id, spectatorRefreshWindow("a", 15999).id);
  assert.notEqual(first.id, spectatorRefreshWindow("a", 16000).id);
  assert.notEqual(first.id, spectatorRefreshWindow("b", 8000).id);
});

test("live changes enqueue a shared board, Rules preserve access, and shrink removes the rows", { timeout: 85_000 }, async () => {
  const id = "snapshot-emulator";
  const trail = db.collection("trails").doc(id);
  const board = trail.collection("trailSpectatorSnapshots").doc("current");
  const listing = db.collection("openTrailListings").doc(id);
  const batch = db.batch();
  batch.set(trail, { visibility: "open", status: "open", publicationId: "emulator-route", hostUid: "rider-0" });
  batch.set(listing, { riderCount: 20 });
  const now = Date.now();
  const rides = Array.from({ length: 20 }, (_, i) => trail.collection("livePublicationRides").doc(`rider-${i}`));
  rides.forEach((ride, i) => batch.set(ride, {
    publicationId: "emulator-route", progressRatio: i / 20, distMeters: i * 20, speedMps: 6,
    lastSeenAt: Timestamp.fromMillis(now), ridePhase: i === 0 ? "paused" : "live", displayName: `Rider ${i}`,
    activeRideId: "never-copy-private-source-fields",
  }));
  await batch.commit();
  const captured = await waitFor(async () => {
    const snap = await board.get();
    const data = snap.data();
    return data?.rows?.length === 20 ? data : undefined;
  });
  const rider = captured.rows.find((row: { uid: string }) => row.uid === "rider-0");
  assert.equal(rider.ridePhase, "paused");
  assert.equal(rider.lastSeenAtMs, now);
  assert.equal(rider.displayName, "Rider 0");
  assert.equal("activeRideId" in rider, false);

  const registration = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ returnSecureToken: true }),
  });
  assert.equal(registration.ok, true);
  const { idToken } = await registration.json() as { idToken: string };
  assert.ok(idToken);
  const url = `http://${firestoreHost}/v1/projects/${project}/databases/(default)/documents/${board.path}`;
  const headers = { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" };
  assert.equal((await fetch(url)).status, 403);
  assert.equal((await fetch(url, { headers })).status, 200);
  assert.equal((await fetch(url, { method: "PATCH", headers, body: JSON.stringify({ fields: {} }) })).status, 403);

  const shrink = db.batch();
  for (const ride of rides.slice(0, 6)) shrink.delete(ride);
  await shrink.commit();
  await waitFor(async () => {
    const data = (await board.get()).data();
    return data?.rows === null && data.generatedAtMs > captured.generatedAtMs ? true : undefined;
  });
  await board.update({ generatedAtMs: Date.now() - 241_000 });
  assert.equal((await fetch(url, { headers })).status, 403);
});

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer } from "vite";

const NOW = 1_760_000_000_000;
let server;
let createScope;
before(async () => {
  server = await createServer({
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "error",
  });
  ({ createTrailMotionReceiveScope: createScope } = await server.ssrLoadModule(
    "/src/lib/peerMotion/repo/trailMotionReceiveScope.ts",
  ));
});
after(async () => { await server?.close(); });

function rosterRow(uid, distMeters, patch = {}) {
  return { uid, distMeters, publicationId: "route", lastSeenAtMs: NOW, ridePhase: "live", speedMps: 0, ...patch };
}

function harness() {
  const full = [];
  const riders = new Map();
  const delivered = [];
  const errors = [];
  const scope = createScope({
    uid: "self",
    publicationId: "route",
    subscribeTrail: (push, fail) => {
      const handle = { push, fail, closed: false };
      full.push(handle);
      return () => { handle.closed = true; };
    },
    subscribeRider: (uid, push) => {
      assert.equal(full.some((handle) => !handle.closed), false);
      riders.set(uid, push);
      return () => { riders.delete(uid); };
    },
    onRows: (rows) => delivered.push(rows.map(({ uid }) => uid)),
    onError: (error) => errors.push(error),
  });
  return { scope, full, riders, delivered, errors };
}

const crowd = Array.from({ length: 24 }, (_, i) => rosterRow(`ahead-${i}`, 102 + i));

test("a known crowded Trail opens only 16 UID paths and keeps an ahead and behind rider", () => {
  const { scope, full, riders } = harness();
  const rows = [...crowd, rosterRow("behind", 60), rosterRow("self", 100),
    rosterRow("other-course", 100, { publicationId: "other" }), rosterRow("invalid/uid", 100),
    rosterRow("stale", 100, { lastSeenAtMs: NOW - 31_000 })];
  scope.refresh(rows, 100, 300, NOW);
  assert.equal(full.length, 0);
  assert.equal(riders.size, 16);
  for (const uid of ["ahead-0", "behind"]) assert.ok(riders.has(uid));
  for (const uid of ["self", "other-course", "invalid/uid", "stale"]) assert.ok(!riders.has(uid));
  const handle = riders.get("ahead-0");
  scope.refresh(rows, 100.1, 300, NOW + 1000);
  assert.equal(riders.get("ahead-0"), handle);
});

test("switches from the whole Trail without accepting late callbacks, then recovers full discovery", () => {
  const { scope, full, riders, delivered, errors } = harness();
  scope.refresh(null, 100, 300, NOW);
  const first = full[0];
  first.push([{ uid: "ahead-0" }, { uid: "ahead-23" }]);
  scope.refresh(crowd, 100, 300, NOW);
  assert.equal(first.closed, true);
  assert.deepEqual(delivered.at(-1), ["ahead-0"]);
  first.push([{ uid: "late" }]);
  first.fail(new Error("late"));
  assert.deepEqual(delivered.at(-1), ["ahead-0"]);
  assert.deepEqual(errors, []);
  const oldRider = riders.get("ahead-0");
  scope.refresh(crowd.slice(0, 14), 100, 300, NOW);
  assert.equal(full.length, 1);
  scope.refresh(crowd.slice(0, 12), 100, 300, NOW);
  assert.equal(full.length, 2);
  assert.equal(riders.size, 0);
  oldRider({ uid: "late" });
  assert.deepEqual(delivered.at(-1), ["ahead-0"]);
  scope.stop();
  full[1].push([{ uid: "stopped" }]);
  assert.deepEqual(delivered.at(-1), ["ahead-0"]);
  assert.equal(full[1].closed, true);
});

test("one UID removal keeps other streams present and unavailable discovery reopens the full subscription", () => {
  const { scope, full, riders, delivered } = harness();
  scope.refresh(crowd, 100, 300, NOW);
  riders.get("ahead-0")({ uid: "ahead-0" });
  riders.get("ahead-1")({ uid: "ahead-1" });
  riders.get("ahead-0")(null);
  assert.deepEqual(delivered.at(-1), ["ahead-1"]);
  scope.refresh(null, 100, 300, NOW + 1000);
  assert.equal(riders.size, 0);
  assert.equal(full.length, 1);
});

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer } from "vite";

let server;
let decode;
let subscribe;
before(async () => {
  server = await createServer({ optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false }, appType: "custom", logLevel: "error" });
  const module = await server.ssrLoadModule("/src/lib/trail/repo/trailSpectatorSubscription.ts");
  decode = module.decodeTrailSpectatorSnapshot;
  subscribe = module.subscribeSpectatorRows;
});
after(async () => { await server?.close(); });

function crowd(lastSeenAtMs = Date.now()) {
  return Array.from({ length: 20 }, (_, i) => ({
    uid: String(i), publicationId: "route", progressRatio: i / 20, lastSeenAtMs,
    distMeters: i, speedMps: 5, displayName: null, ridePhase: "live",
  }));
}

function harness() {
  const raw = [];
  const boards = [];
  const delivered = [];
  const stop = subscribe({
    viewerUid: "0",
    onRows: (rows) => delivered.push(rows),
    subscribeRaw: (push) => {
      const listener = { push, closed: false };
      raw.push(listener);
      push([]);
      return () => { listener.closed = true; };
    },
    subscribeBoard: (push, fail) => {
      const listener = { push, fail, closed: false };
      boards.push(listener);
      return () => { listener.closed = true; };
    },
  });
  return { raw, boards, delivered, stop };
}

test("sparse Trails keep one original query and never attach a board", () => {
  const { raw, boards, delivered, stop } = harness();
  raw[0].push(crowd().slice(0, 2));
  assert.equal(boards.length, 0);
  assert.equal(delivered.at(-1).length, 2);
  stop();
  assert.equal(raw[0].closed, true);
});

test("a dense Trail switches on a usable board and keeps the display until raw fallback arrives", () => {
  const { raw, boards, delivered, stop } = harness();
  const rows = crowd();
  raw[0].push(rows);
  boards[0].push(null);
  assert.equal(raw[0].closed, false);
  boards[0].push({ generatedAtMs: Date.now(), rows });
  assert.equal(raw[0].closed, true);
  assert.equal(delivered.at(-1).length, 19);
  assert.ok(delivered.at(-1).every((row) => row.uid !== "0"));
  boards[0].push(null);
  assert.equal(raw.length, 2);
  assert.equal(delivered.at(-1).length, 19);
  raw[0].push([]);
  assert.equal(delivered.at(-1).length, 19);
  raw[1].push([]);
  assert.equal(delivered.at(-1).length, 0);
  stop();
  assert.equal(boards[0].closed, true);
  assert.equal(raw[1].closed, true);
});

test("timed-out boards reopen raw, permission errors release the board", async () => {
  const { raw, boards, stop } = harness();
  raw[0].push(crowd());
  boards[0].push({ generatedAtMs: Date.now() - 23_995, rows: crowd() });
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(raw.length, 2);
  boards[0].fail();
  assert.equal(boards[0].closed, true);
  raw[1].push(crowd());
  assert.equal(boards.length, 1);
  stop();
});

test("board decoder rejects stale and incomplete payloads and preserves original sample age", () => {
  const now = Date.now();
  const rows = crowd(now - 5_000);
  const result = decode({ version: 1, generatedAtMs: now - 2_000, rows }, now);
  assert.equal(result.rows[0].lastSeenAtMs, now - 5000);
  assert.equal(result.rows[0].receivedAtLocalMs, now - 3000);
  assert.equal(decode({ version: 1, generatedAtMs: now - 25_000, rows }, now), null);
  assert.equal(decode({ version: 1, generatedAtMs: now, rows: null }, now), null);
});

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer } from "vite";

let server;
let createBackup;
before(async () => {
  server = await createServer({ optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false }, appType: "custom", logLevel: "error" });
  ({ createTrailRiderBackupSubscription: createBackup } = await server.ssrLoadModule("/src/lib/trail/repo/trailRiderBackupSubscription.ts"));
});
after(async () => { await server?.close(); });

const row = (uid, distMeters = 10) => ({ uid, distMeters });
const board = (generatedAtMs = Date.now()) => ({
  generatedAtMs,
  rows: ["self", "a", "b", "c", ...Array.from({ length: 22 }, (_, i) => `other-${i}`)]
    .map((uid) => ({ ...row(uid), lastSeenAtMs: generatedAtMs })),
});

function harness(t) {
  const full = [];
  const boards = [];
  const targets = new Map();
  const delivered = [];
  const backup = createBackup({
    viewerUid: "self",
    onRows: (rows) => delivered.push(new Map(rows.map((entry) => [entry.uid, entry.distMeters]))),
    subscribeFull: (push) => {
      const listener = { push, closed: false };
      full.push(listener);
      push([]);
      return () => { listener.closed = true; };
    },
    subscribeBoard: (push, fail) => {
      const listener = { push, fail, closed: false };
      boards.push(listener);
      return () => { listener.closed = true; };
    },
    subscribeNear: (uid, push, fail) => {
      const listener = { push, fail, closed: false };
      targets.set(uid, listener);
      return () => { listener.closed = true; };
    },
  });
  t.after(backup.stop);
  return { backup, full, boards, targets, delivered };
}

test("the whole backup remains open until every near document has a server answer", (t) => {
  const { backup, full, boards, targets, delivered } = harness(t);
  full[0].push([row("a"), row("b")]);
  backup.setTargets(["a", "b"]);
  boards[0].push(board());
  targets.get("a").push(row("a", 30));
  assert.equal(full[0].closed, false);
  targets.get("b").push(row("b", 40));
  assert.equal(full[0].closed, true);
  assert.deepEqual([...delivered.at(-1)].slice(0, 3), [["a", 30], ["b", 40], ["c", 10]]);
  assert.equal(delivered.at(-1).has("self"), false);
  targets.get("a").push(null);
  boards[0].push(board());
  assert.equal(delivered.at(-1).has("a"), false);
  assert.equal(delivered.at(-1).get("b"), 40);
});

test("a board for a smaller crowd does not replace the whole backup", (t) => {
  const { backup, full, boards, targets } = harness(t);
  backup.setTargets(["a"]);
  const snapshot = board();
  boards[0].push({ ...snapshot, rows: snapshot.rows.slice(0, 20) });
  assert.equal(targets.size, 0);
  assert.equal(full[0].closed, false);
});

test("a change of targets preserves warmed listeners until the replacements arrive", (t) => {
  const { backup, boards, targets, delivered } = harness(t);
  backup.setTargets(["a", "b"]);
  boards[0].push(board());
  const old = targets.get("a");
  old.push(row("a", 20));
  targets.get("b").push(row("b", 20));
  backup.setTargets(["b", "c"]);
  assert.equal(old.closed, false);
  old.push(row("a", 30));
  assert.equal(delivered.at(-1).get("a"), 30);
  targets.get("c").push(row("c", 40));
  assert.equal(old.closed, true);
  old.push(row("a", 99));
  assert.equal(delivered.at(-1).get("a"), 10);
  assert.equal(delivered.at(-1).get("c"), 40);
});

test("a slow replacement opens the whole query while preserving the previous backup", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { backup, boards, targets, full } = harness(t);
  backup.setTargets(["a"]);
  boards[0].push(board());
  const previous = targets.get("a");
  previous.push(row("a"));
  backup.setTargets(["b"]);
  t.mock.timers.tick(2_501);
  assert.equal(full.length, 2);
  assert.equal(previous.closed, false);
  targets.get("b").push(row("b"));
  assert.equal(full[1].closed, true);
  assert.equal(previous.closed, true);
});

test("stale boards reopen the original query before releasing the warm backup", async (t) => {
  const { backup, full, boards, targets, delivered } = harness(t);
  backup.setTargets(["a"]);
  boards[0].push(board(Date.now() - 23_995));
  const listener = targets.get("a");
  listener.push(row("a", 20));
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(full.length, 2);
  assert.equal(listener.closed, false);
  assert.equal(delivered.at(-1).get("a"), 20);
  full[1].push([row("a", 40)]);
  assert.equal(listener.closed, true);
  assert.equal(delivered.at(-1).get("a"), 40);
  boards[0].push(board());
  const replacement = targets.get("a");
  assert.notEqual(replacement, listener);
  assert.equal(full[1].closed, false);
  replacement.push(row("a", 55));
  assert.equal(full[1].closed, true);
  assert.equal(delivered.at(-1).get("a"), 55);
});

test("near listen errors restore the whole query and obsolete callbacks are ignored", (t) => {
  const { backup, full, boards, targets, delivered } = harness(t);
  backup.setTargets(["a"]);
  boards[0].push(board());
  const listener = targets.get("a");
  listener.push(row("a", 20));
  listener.fail();
  assert.equal(full.length, 2);
  full[1].push([row("a", 50)]);
  assert.equal(listener.closed, true);
  listener.push(row("a", 90));
  boards[0].push(board());
  assert.equal(delivered.at(-1).get("a"), 50);
  backup.stop();
  assert.equal(full[1].closed, true);
  assert.equal(boards[0].closed, true);
});

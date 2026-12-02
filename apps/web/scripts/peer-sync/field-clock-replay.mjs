import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const paths = process.argv.slice(2);
if (paths.length !== 2) throw new Error("Pass the two completed peer diagnostic JSON paths in capture order.");

const captures = await Promise.all(paths.map(async (path) => JSON.parse(await readFile(path, "utf8"))));
for (const capture of captures) {
  if (!capture.ingest?.length || !capture.frames?.length ||
    capture.frames.some((frame) => !Number.isFinite(frame.frameRenderMs))) {
    throw new Error("The replay requires received packets and locked display times.");
  }
}
const median = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];
const renderOffset = (capture) => median(capture.frames.map((frame) => frame.frameRenderMs - frame.atMs));
const clockDifferenceMs = renderOffset(captures[1]) - renderOffset(captures[0]);
const server = await createServer({
  root: fileURLToPath(new URL("../../", import.meta.url)),
  server: { middlewareMode: true, ws: false },
  appType: "custom",
  logLevel: "error",
});

function replay(mod, capture, renderShiftMs) {
  const [firstPacket] = capture.ingest;
  const packet = (row) => ({
    uid: "peer", publicationId: "route", distM: row.distM, speedMps: row.speedMps,
    phase: "live", serverAtMs: row.tSrv, tSrv: row.tSrv, tSrvQuality: row.tSrvQuality,
  });
  let now = firstPacket.atMs;
  let nextPacket = 0;
  let entity;
  let priorDist;
  let held = 0;
  let frames = 0;
  let maxJumpM = 0;
  let maxObservedDifferenceM = 0;
  const replayFrom = firstPacket.atMs + 3000;
  const realNow = Date.now;
  Date.now = () => now;
  try {
    for (const frame of capture.frames) {
      while (capture.ingest[nextPacket]?.atMs <= frame.atMs) {
        const row = capture.ingest[nextPacket++];
        now = row.atMs;
        if (entity) mod.applyPeerMotionIngest(entity, packet(row), "peer");
        else entity = mod.createPeerMotionEntity(packet(row), "peer");
      }
      if (!entity) continue;
      now = frame.atMs;
      mod.stepPeerMotionEntity(entity, frame.dtMs / 1000, 0, now, {
        lockedRenderTimeMs: frame.frameRenderMs + renderShiftMs,
      });
      const dist = entity.displayDistM;
      if (priorDist !== undefined && now >= replayFrom) {
        const jump = Math.abs(dist - priorDist);
        frames++;
        if (jump < 0.00001) held++;
        maxJumpM = Math.max(jump, maxJumpM);
        maxObservedDifferenceM = Math.max(maxObservedDifferenceM, Math.abs(dist - frame.peerRawDistM));
      }
      priorDist = dist;
    }
  } finally {
    Date.now = realNow;
  }
  return { frames, held, maxJumpM, maxObservedDifferenceM };
}

try {
  const mod = await server.ssrLoadModule("/src/lib/peerMotion/integrator.ts");
  console.log(JSON.stringify({
    clockDifferenceMs,
    recordedClock: captures.map((capture) => replay(mod, capture, 0)),
    // A controlled replay of view 2 only, leaving packets and frame intervals intact.
    secondViewShiftedClock: replay(mod, captures[1], -clockDifferenceMs),
  }, null, 2));
} finally {
  await server.close();
}

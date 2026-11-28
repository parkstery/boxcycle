import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";

const args = process.argv.slice(2), outIndex = args.indexOf("--out");
const out = outIndex < 0 ? null : args.splice(outIndex, 2)[1];
if (!args.length) throw new Error("분석할 passlog 절대경로를 지정하세요.");
const reports = args.map((path) => {
  const log = JSON.parse(readFileSync(path, "utf8"));
  const stats = new Map(), previous = new Map();
  for (const frame of log.frames) for (const row of frame.r) {
    const uid = row[0];
    const stat = stats.get(uid) ?? { uid, fullUid: row[15] ?? null, frames: 0, staleFrames: 0,
      maxHeadingStepDeg: 0, maxOffsetStepM: 0, maxForwardStepM: 0, backwardFrames: 0,
      headingFlipsOver03Deg: 0, headingStepsOver12Deg: 0, frozenWhileMoving: 0,
      targetChanges: [], worstHeadingFrames: [], longFrames60ms: 0, previousHeadingDelta: 0 };
    stat.frames++; if (!row[10]) stat.staleFrames++;
    if (frame.dt >= 0.06) stat.longFrames60ms++;
    const old = previous.get(uid);
    if (old) {
      const delta = row[8] - old[8], step = Math.abs(delta), forward = row[1] - old[1];
      stat.maxHeadingStepDeg = Math.max(stat.maxHeadingStepDeg, step);
      stat.maxOffsetStepM = Math.max(stat.maxOffsetStepM, Math.abs(row[6] - old[6]));
      stat.maxForwardStepM = Math.max(stat.maxForwardStepM, forward);
      if (forward < -0.001) stat.backwardFrames++;
      if (step > 1.2) stat.headingStepsOver12Deg++;
      if (forward === 0 && Math.abs(old[7]) > 0.005) stat.frozenWhileMoving++;
      if (Math.abs(delta) > 0.3) {
        if (stat.previousHeadingDelta * delta < 0) stat.headingFlipsOver03Deg++;
        stat.previousHeadingDelta = delta;
      }
      if (row[5] !== old[5]) stat.targetChanges.push({ tMs: frame.t, fromM: old[5], toM: row[5] });
      stat.worstHeadingFrames.push({ tMs: frame.t, dtSec: frame.dt, stepDeg: step,
        displayDistM: row[1], targetM: row[5], offsetM: row[6], headingOffsetDeg: row[8], fresh: row[10] });
      stat.worstHeadingFrames.sort((a, b) => b.stepDeg - a.stepDeg);
      stat.worstHeadingFrames.length = Math.min(5, stat.worstHeadingFrames.length);
    }
    stats.set(uid, stat); previous.set(uid, row);
  }
  return { path, file: basename(path), savedAt: log.savedAt, version: log.version ?? 1,
    frames: log.frames.length, riders: [...stats.values()].map(({ previousHeadingDelta: _previous, ...stat }) => stat) };
});
const result = JSON.stringify(reports, null, 2);
if (out) writeFileSync(out, result + "\n");
else process.stdout.write(result + "\n");

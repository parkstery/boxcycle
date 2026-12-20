import assert from "node:assert/strict";
import test from "node:test";
import {
  alignGhostRun,
  createGhostTrackRecorder,
  finishGhostTrack,
  ghostChipView,
  ghostGapForRun,
  ghostMetersAtSec,
  ghostRouteLengthMatches,
  ghostSecAtMeters,
  ghostSpeedMpsAtSec,
  ghostTrackEndM,
  noteGhostTrack,
  parseGhostTrack,
  rideGhostKey,
  type GhostTrack,
} from "../../src/lib/ride/ghost/ghostTrack.ts";

/** 일정 속도(m/s)로 `meters` 를 달린 기록. 걸음은 0.1초 */
function ride(startM: number, meters: number, mps: number): GhostTrack {
  const rec = createGhostTrackRecorder(startM);
  let ms = 0;
  let m = startM;
  while (m < startM + meters) {
    ms += 100;
    m += mps * 0.1;
    noteGhostTrack(rec, ms, m);
  }
  const track = finishGhostTrack(rec);
  assert.ok(track);
  return track;
}

test("50 m 마다 지난 초를 남긴다 — 10 m/s 면 5초 간격", () => {
  const track = ride(0, 1000, 10);
  assert.equal(track.stepM, 50);
  assert.equal(track.startM, 0);
  assert.equal(track.secs.length, 21);
  assert.equal(track.secs[0], 0);
  assert.equal(track.secs[1], 5);
  assert.equal(track.secs[20], 100);
  assert.equal(ghostTrackEndM(track), 1000);
});

test("일시정지(시간·거리 그대로)는 기록을 늘리지 않고, 50 m 미만이면 기록 없음", () => {
  const rec = createGhostTrackRecorder(0);
  noteGhostTrack(rec, 1000, 10);
  noteGhostTrack(rec, 1000, 10);
  noteGhostTrack(rec, 2000, 40);
  assert.equal(finishGhostTrack(rec), null);
  noteGhostTrack(rec, 3000, 60);
  const track = finishGhostTrack(rec);
  assert.ok(track);
  assert.deepEqual(track.secs, [0, 2.5]);
});

test("초 ↔ 위치 보간과 기록 밖 처리", () => {
  const track = ride(0, 500, 5);
  assert.equal(ghostSecAtMeters(track, 125), 25);
  assert.equal(ghostMetersAtSec(track, 25), 125);
  assert.equal(ghostMetersAtSec(track, -3), 0);
  assert.equal(ghostMetersAtSec(track, 9999), 500);
  assert.equal(ghostSecAtMeters(track, 501), null);
  assert.equal(ghostSpeedMpsAtSec(track, 10), 5);
  assert.equal(ghostSpeedMpsAtSec(track, 200), 0);
});

test("늦으면 분홍 「늦어요 · 앞」, 빠르면 파랑 「빨라요 · 뒤」", () => {
  const run = alignGhostRun(ride(0, 2000, 10), 0);
  assert.ok(run);
  // 지난번은 10 m/s. 지금 60초에 520 m → 지난번은 600 m, 520 m 를 52초에 지났다.
  const slow = ghostGapForRun(run, 60, 520);
  assert.ok(slow);
  assert.equal(Math.round(slow.gapM), 80);
  assert.equal(Math.round(slow.deltaSec), 8);
  assert.deepEqual(ghostChipView(slow), { tone: "behind", text: "지난번보다 8초 늦어요", distance: "앞 80 m" });
  const fast = ghostGapForRun(run, 60, 720);
  assert.ok(fast);
  assert.deepEqual(ghostChipView(fast), { tone: "ahead", text: "지난번보다 12초 빨라요", distance: "뒤 120 m" });
  const tie = ghostGapForRun(run, 60, 600.4);
  assert.ok(tie);
  assert.equal(ghostChipView(tie).tone, "tie");
  const far = ghostGapForRun(run, 200, 700);
  assert.ok(far);
  assert.equal(ghostChipView(far).text, "지난번보다 2분 10초 늦어요");
  assert.equal(ghostChipView(far).distance, "앞 1.3 km");
  // 기록 끝을 지나면 비교하지 않는다
  assert.equal(ghostGapForRun(run, 300, 2100), null);
});

test("이어 달리기 — 내 출발 지점을 그 기록의 같은 지점에 맞춘다", () => {
  const track = ride(0, 3000, 10);
  const run = alignGhostRun(track, 1000);
  assert.ok(run);
  assert.equal(run.offsetSec, 100);
  const gap = ghostGapForRun(run, 10, 1100);
  assert.ok(gap);
  assert.equal(Math.round(gap.gapM), 0);
  assert.equal(Math.round(gap.deltaSec), 0);
  // 지난 기록이 내 출발 지점을 지나지 않았으면 고스트 없음
  assert.equal(alignGhostRun(ride(1500, 500, 10), 1000), null);
  assert.equal(alignGhostRun(track, 2990), null);
});

test("저장 형식 검사·같은 경로 키·경로 길이 허용 범위", () => {
  const track = ride(100, 300, 8);
  assert.deepEqual(parseGhostTrack(JSON.parse(JSON.stringify(track))), track);
  assert.equal(parseGhostTrack({ ...track, v: 2 }), null);
  assert.equal(parseGhostTrack({ ...track, secs: [0, 5, 3] }), null);
  assert.equal(parseGhostTrack({ ...track, secs: [0] }), null);
  assert.equal(rideGhostKey(" r1 ", "p1"), "r:r1");
  assert.equal(rideGhostKey(null, "p1"), "p:p1");
  assert.equal(rideGhostKey("", null), null);
  assert.equal(ghostRouteLengthMatches(10000, 10150), true);
  assert.equal(ghostRouteLengthMatches(10000, 10300), false);
  assert.equal(ghostRouteLengthMatches(0, 0), false);
});

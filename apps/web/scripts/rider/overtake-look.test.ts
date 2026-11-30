import assert from "node:assert/strict";
import test from "node:test";
import { OvertakeLookDetector } from "../../src/lib/riderPrototype/overtakeLook.ts";
import type { OvertakeFrame, OvertakePeer } from "../../src/lib/riderPrototype/overtakeThumbsRuntime.ts";

function peer(gapM: number, overrides: Partial<OvertakePeer> = {}): OvertakePeer {
  return { id: "approaching", label: "동행", distanceM: 100 - gapM, speedMps: 24 / 3.6, headingDeg: 0, fresh: true, ...overrides };
}

function frame(nowMs: number, peers: OvertakePeer[], selfSpeedKmh = 20): OvertakeFrame {
  return { nowMs, selfDistanceM: 100, selfSpeedMps: selfSpeedKmh / 3.6, selfHeadingDeg: 0, peers };
}

test("500ms 동안 간격이 줄어들고 좌우가 확인되면 한 번만 돌아본다", () => {
  const detector = new OvertakeLookDetector();
  for (const time of [0, 100, 200, 300, 400, 500]) {
    assert.equal(detector.update(frame(time, [peer(6 - time / 1000)]), () => null), null);
  }
  assert.equal(detector.update(frame(600, [peer(5.4)]), () => "right"), "right");
  detector.suspend();
  for (const time of [800, 900, 1000, 1100, 1200, 1300]) {
    assert.equal(detector.update(frame(time, [peer(5 - (time - 800) / 1000)]), () => "right"), null);
  }
  detector.update(frame(1500, [peer(-13)]), () => "right");
  detector.update(frame(11600, [peer(-13)]), () => "right");
  for (const time of [11700, 11800, 11900, 12000, 12100]) {
    assert.equal(detector.update(frame(time, [peer(6 - (time - 11700) / 1000)]), () => "left"), null);
  }
  assert.equal(detector.update(frame(12200, [peer(5.5)]), () => "left"), "left");
});

test("저속·작은 속도 차·오래된 위치·역방향·지나친 거리·유지되는 간격은 제외한다", () => {
  const situations: [number, (ms: number) => OvertakePeer][] = [
    [14.9, (ms) => peer(6 - ms / 1000)],
    [20, (ms) => peer(6 - ms / 1000, { speedMps: 23.9 / 3.6 })],
    [20, (ms) => peer(6 - ms / 1000, { fresh: false })],
    [20, (ms) => peer(6 - ms / 1000, { headingDeg: 180 })],
    [20, (ms) => peer(8 - ms / 1000)],
    [20, (ms) => peer(2.9 - ms / 1000)],
    [20, (ms) => peer(-4 - ms / 1000)],
    [20, () => peer(5)],
    [20, (ms) => peer(5 + ms / 400)],
  ];
  for (const [speed, sample] of situations) {
    const detector = new OvertakeLookDetector();
    for (let ms = 0; ms <= 600; ms += 100) {
      assert.equal(detector.update(frame(ms, [sample(ms)], speed), () => "left"), null);
    }
  }
});

test("동시에 접근한 동행은 가장 가까운 한 명만 선택하고 입력 순서에 영향을 받지 않는다", () => {
  for (const reversed of [false, true]) {
    const detector = new OvertakeLookDetector();
    const advance = (ms: number) => {
      const peers = [peer(6.5 - ms / 1000), peer(5.5 - ms / 1000, { id: "near" })];
      return detector.update(frame(ms, reversed ? peers.reverse() : peers), (id) => id === "near" ? "left" : "right");
    };
    for (const ms of [0, 100, 200, 300, 400]) assert.equal(advance(ms), null);
    assert.equal(advance(500), "left");
    assert.equal(advance(600), null);
  }
});

test("좌우가 나중에 확인돼도 접근이 멈췄으면 돌아보지 않는다", () => {
  const detector = new OvertakeLookDetector();
  for (let ms = 0; ms <= 1100; ms += 100) {
    const gapM = 6 - Math.min(ms, 500) / 1000;
    assert.equal(detector.update(frame(ms, [peer(gapM)]), () => ms >= 1000 ? "right" : null), null);
  }
});

import assert from "node:assert/strict";
import test from "node:test";
import { RiderPassingMotion, type PassingRider } from "../../src/lib/riderPrototype/riderPassingMotion.ts";
import type { RiderGlbModelSpec } from "../../src/lib/riderPrototype/iso2dMarker.ts";

function replay(packed = false, frameSeconds?: number) {
  const uids = ["r003", "r007", "r010", "r014", "r018", "r021", "r025", "r029", "r032", "r036", "r043", "r047", "r050", "r054", "r058", "r061", "r065", "r069", "r072", "r076", "r083", "r087", "r090", "r094", "r098", "r102", "r106", "r111", "r115", "r119"];
  const a = new RiderPassingMotion(), b = new RiderPassingMotion();
  const distances = Array.from({ length: 30 }, (_, i) => packed ? (29 - i) * 4 : Math.floor(i / 3) * 50 + (2 - i % 3) * 12);
  type Packet = { t: number; due: number; d: number; v: number };
  const received: Packet[][] = distances.map((d, i) => [{ t: 0, due: 0, d, v: 4.5 + i % 3 * 0.7 }]);
  const pending: Packet[][] = distances.map(() => []);
  let nextPacketS = 0.2;
  const previous = new Map<string, { offset: number; angle: number; sign: number }>();
  const turns = Array(30).fill(0) as number[], times: number[] = [];
  let worst = {};
  let minShoulderM = Infinity, maxAngleStepDeg = 0, maxViewErrorM = 0, overlaps = 0, alongside = 0;
  for (let frame = 0, t = 0; t < 60; frame++) {
    const dt = frameSeconds ?? (frame % 2 ? 0.03 : 0.02); t += dt;
    const send = t + 1e-9 >= nextPacketS;
    if (send) nextPacketS += 0.2;
    const riders: PassingRider[] = distances.map((d, i) => {
      const speed = 4.5 + i % 3 * 0.7 + Math.sin(Math.floor(t) * 7 + i) * 0.2;
      distances[i] = d + speed * dt;
      if (send) pending[i].push({ t, due: t + 0.04 + i % 4 * 0.03, d: distances[i], v: speed });
      let delivered = false;
      while (pending[i][0]?.due <= t) { received[i].push(pending[i].shift()!); delivered = true; }
      // 공통 표시 시각 t-600ms의 표시 거리. 두 역할 모두 같은 보간 결과를 받는다.
      const displayS = Math.max(0, t - 0.6), history = received[i];
      const right = history.findIndex((packet) => packet.t >= displayS);
      const lo = history[Math.max(0, right - 1)], hi = history[right] ?? history.at(-1)!;
      const displayD = hi.t > lo.t ? lo.d + (hi.d - lo.d) * (displayS - lo.t) / (hi.t - lo.t) : hi.d;
      return { uid: uids[i], distanceM: displayD, speedMps: history.at(-1)!.v,
        headingDeg: 90, fresh: !delivered }; // 수신 직후 한 프레임만 낡다고 표시해도 흔들리면 안 된다.
    });
    const start = performance.now();
    const out = a.update(riders, dt); times.push(performance.now() - start);
    // 같은 표시 거리, 역할 교환 뒤 순간 속도와 수신 신선도만 다르게 공급한다.
    const other = b.update([...riders].reverse().map((r, i) => ({ ...r, speedMps: i === 0 ? 12 : 0,
      fresh: i % 2 === 0 })), dt);
    riders.forEach((r, i) => {
      const pose = out.get(r.uid)!;
      maxViewErrorM = Math.max(maxViewErrorM, Math.abs(pose.offsetM - other.get(r.uid)!.offsetM));
      const prev = previous.get(r.uid);
      const sign = Math.abs(pose.headingOffsetDeg) > 0.3 ? Math.sign(pose.headingOffsetDeg) : prev?.sign ?? 0;
      if (prev) {
        if (sign && prev.sign && sign !== prev.sign) turns[i]++;
        maxAngleStepDeg = Math.max(maxAngleStepDeg, Math.abs(pose.headingOffsetDeg - prev.angle));
      }
      previous.set(r.uid, { offset: pose.offsetM, angle: pose.headingOffsetDeg, sign });
      for (let j = i + 1; j < riders.length; j++) if (Math.abs(r.distanceM - riders[j].distanceM) <= 1.5) {
        const gap = Math.abs(pose.offsetM - out.get(riders[j].uid)!.offsetM);
        alongside++; if (gap < minShoulderM) worst = { t, i, j, gap, d: r.distanceM - riders[j].distanceM, a: pose.offsetM, b: out.get(riders[j].uid)!.offsetM }; minShoulderM = Math.min(minShoulderM, gap);
        if (gap < 0.85 - 1e-9) overlaps++;
      }
    });
  }
  times.sort((x, y) => x - y);
  return { worst, turns, maxAngleStepDeg, minShoulderM, maxViewErrorM, overlaps, alongside,
    p95FrameMs: times[Math.floor(times.length * 0.95)], maxFrameMs: times.at(-1)! };
}

test("30명 혼합: 1초 출렁임·20/30ms·5Hz 지연·한 프레임 낡음·역할 교환", () => {
  const cases = [false, true].map((packed) => ({ packed, ...replay(packed) }));
  for (const metrics of cases) console.log("SEAT_METRICS", JSON.stringify(metrics));
  for (const metrics of cases) {
    assert.ok(metrics.alongside > 100, "나란한 표본이 실제로 있어야 한다");
    assert.ok(metrics.maxViewErrorM < 1e-9, `두 화면 차이 ${metrics.maxViewErrorM}m`);
    assert.ok(metrics.maxAngleStepDeg <= 1.2, `각도 ${metrics.maxAngleStepDeg}°`);
    assert.ok(metrics.minShoulderM >= 0.85, `최소 어깨 간격 ${metrics.minShoulderM}m, 위반 ${metrics.overlaps}`);
    assert.ok(Math.max(...metrics.turns) <= 6, `라이더별 좌우 전환 ${metrics.turns}`);
    assert.ok(metrics.p95FrameMs < 5, `30명 p95 ${metrics.p95FrameMs}ms`);
  }
});

test("모바일30fps에서도 30명 자리배정의 역할대칭·간격·횡각도 예산 유지", () => {
  for (const packed of [false, true]) {
    const metrics = replay(packed, 1 / 30);
    assert.ok(metrics.alongside > 100);
    assert.ok(metrics.maxViewErrorM < 1e-9);
    assert.ok(metrics.maxAngleStepDeg <= 1.2, `각도 ${metrics.maxAngleStepDeg}°`);
    assert.ok(metrics.minShoulderM >= 0.85, `최소 어깨간격 ${metrics.minShoulderM}m`);
    assert.ok(Math.max(...metrics.turns) <= 6);
  }
});

test("30명 apply: 순간 속도가 다른 두 화면에서 UID별 메시·이름표 배치가 같다", () => {
  const a = new RiderPassingMotion(), b = new RiderPassingMotion();
  const ids = ["r003", "r007", ...Array.from({ length: 28 }, (_, i) => `apply-${i}`)];
  const at: [number, number] = [127, 37];
  let moved = false;
  for (let frame = 0; frame < 400; frame++) {
    const t = frame / 40, dt = frame ? (frame % 2 ? 0.03 : 0.02) : 0;
    const distances = ids.map((_, i) => i === 0 ? 12 + 5 * t : i === 1 ? 7 * t : 100 + i * 20 + 6 * t);
    const screen = (motion: RiderPassingMotion, self: number) => {
      const specs: RiderGlbModelSpec[] = ids.map((uid, i) => ({ id: i === self ? "live-self" : uid,
        kind: i === self ? "self" : "peer", lngLat: [...at], bearingDeg: 90, speedMps: i === self ? 12 : 1 }));
      const peers = ids.flatMap((id, i) => i === self ? [] : [{ geometry: { coordinates: [...at] as [number, number] },
        properties: { id, displayDistM: distances[i], speedMps: 1, hdg: 90, phaseRev: 0 } }]);
      const markers = peers.map((f) => ({ ...f, geometry: { ...f.geometry } }));
      motion.apply(specs, ids[self], distances[self], peers, () => frame % 8 !== 0, dt, markers);
      for (const marker of markers) assert.deepEqual(marker.geometry.coordinates, specs.find((s) => s.id === marker.properties.id)!.lngLat);
      return specs;
    };
    const one = screen(a, 0), two = screen(b, 1);
    for (let i = 0; i < ids.length; i++) {
      assert.deepEqual(one[i].lngLat, two[i].lngLat);
      assert.equal(one[i].bearingDeg, two[i].bearingDeg);
    }
    if (one[1].lngLat[1] > at[1] + 0.000005) moved = true;
  }
  assert.ok(moved, "공통 표시 위치로 실제 추월 이동을 거쳐야 한다");
});

test("이동 중 표시 거리가 정지하면 옆미끄럼이 없다", () => {
  const motion = new RiderPassingMotion();
  let out = motion.update([{ uid: "r007", distanceM: 0, speedMps: 7, headingDeg: 90 },
    { uid: "r003", distanceM: 12, speedMps: 5, headingDeg: 90 }], 0);
  let distance = 0;
  for (let frame = 1; frame <= 90; frame++) {
    distance = 7 * frame / 60;
    out = motion.update([{ uid: "r007", distanceM: distance, speedMps: 7, headingDeg: 90 },
      { uid: "r003", distanceM: 12 + 5 * frame / 60, speedMps: 5, headingDeg: 90 }], 1 / 60);
  }
  const before = out.get("r007")!.offsetM;
  assert.ok(before < -0.05 && before > -0.95, "옆 이동 중 정지하는 시험");
  for (let i = 0; i < 60; i++) {
    out = motion.update([{ uid: "r007", distanceM: distance, speedMps: 7, headingDeg: 90 },
      { uid: "r003", distanceM: 19.5, speedMps: 5, headingDeg: 90 }], 1 / 60);
    assert.equal(out.get("r007")!.offsetM, before);
  }
});

test("11-29 ridingman12 3인 실기록: 60~170ms 긴 프레임도 몸 방향 변화가 1.2° 이하", async () => {
  const { readFile } = await import("node:fs/promises");
  const fixture = JSON.parse(await readFile(new URL("./fixtures/passlog-20261129-three-rider-seats.json", import.meta.url), "utf8")) as {
    uids: string[]; selfUid: string; frames: [number, [number, number, number, number, number][]][];
  };
  const motion = new RiderPassingMotion();
  const previous = new Map<string, number>();
  let maxStep = 0, selfMaxStep = 0, moved = 0, longFrames = 0;
  for (const [dt, rows] of fixture.frames) {
    const riders = rows.map(([id, distanceM, speedMps, headingDeg, fresh]) => ({ uid: fixture.uids[id], distanceM, speedMps, headingDeg, fresh: fresh === 1 }));
    const output = motion.update(riders, dt);
    if (rows.length && dt >= 0.06) longFrames++;
    for (const [uid, pose] of output) {
      const last = previous.get(uid);
      if (last != null) {
        const step = Math.abs(pose.headingOffsetDeg - last);
        maxStep = Math.max(maxStep, step);
        if (uid === fixture.selfUid) selfMaxStep = Math.max(selfMaxStep, step);
      }
      if (uid === fixture.selfUid) moved = Math.max(moved, Math.abs(pose.offsetM));
      previous.set(uid, pose.headingOffsetDeg);
    }
  }
  console.log("FIELD_SEAT_REPLAY", JSON.stringify({ maxStep, selfMaxStep, moved, longFrames }));
  assert.ok(longFrames > 500, "현장의 긴 프레임을 포함한다");
  assert.ok(moved > 0.9, "추월 자리 이동을 실제로 거친다");
  assert.ok(maxStep <= 1.2, `현장 프레임당 몸 방향 변화 ${maxStep}°`);
});

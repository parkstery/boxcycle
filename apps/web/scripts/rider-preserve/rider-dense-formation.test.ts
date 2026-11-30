import assert from "node:assert/strict";
import test from "node:test";
import { RiderPassingMotion, type PassingRider } from "../../src/lib/riderPrototype/riderPassingMotion.ts";
import type { RiderGlbModelSpec } from "../../src/lib/riderPrototype/iso2dMarker.ts";
import { getDistanceMeters, getPointOnRouteByDistance, lineStringLengthMeters, offsetLngLatLateral,
  smoothedCurveHeadingAtRouteDistanceMeters, smoothedRoutePoint, type LineStringGeometry } from "../../src/lib/geo/geo.ts";
import { RIDER_CURVE_HALF_SPAN_M, shortestAngleDeltaDeg } from "../../src/lib/rider/riderTurn.ts";
import { RiderDenseFormation } from "../../src/lib/riderPrototype/riderDenseFormation.ts";

/**
 * 11-29 4열 앞뒤 엇갈림 회귀시험 (Supervisor 감리 09 재작업 기준 반영).
 * 핵심: 보정량끼리가 아니라 「실제 표시목표거리 = raw 거리 + 앞뒤 보정」로 간격을 본다.
 */
type Pose = { offsetM: number; headingOffsetDeg: number; longitudinalOffsetM?: number };

const MAX_SPEED_MPS = 1.2;
const ROW_STEP_M = 2.5;
const uids = (n: number) => Array.from({ length: n }, (_, i) => `u${String(i).padStart(2, "0")}`);

function ridersAt(ids: string[], distances: number[], speed = 5): PassingRider[] {
  return ids.map((uid, i) => ({ uid, distanceM: distances[i], speedMps: speed, headingDeg: 90, fresh: true }));
}

/** 실제 표시목표거리(raw + 앞뒤 보정) 기준 분리 검사. */
function assertDisplaySeparated(out: Map<string, Pose>, raw: Map<string, number>, label: string) {
  const ids = [...out.keys()];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = out.get(ids[i])!, b = out.get(ids[j])!;
      const lateral = Math.abs(a.offsetM - b.offsetM);
      const gap = Math.abs((raw.get(ids[i])! + (a.longitudinalOffsetM ?? 0)) - (raw.get(ids[j])! + (b.longitudinalOffsetM ?? 0)));
      assert.ok(lateral >= 0.85 - 1e-6 || gap >= 2 - 1e-6,
        `${label}: ${ids[i]}/${ids[j]} 옆 ${lateral.toFixed(3)}m 실제앞뒤 ${gap.toFixed(3)}m`);
    }
  }
}

/** 두 묶음의 최종 좌표 사이 최소 거리(m). 물리 간격 판정용. */
function minPairGap(a: [number, number][], b: [number, number][]): number {
  let min = Infinity;
  for (const p of a) for (const q of b) min = Math.min(min, getDistanceMeters(p, q));
  return min;
}

test("11-29 감리1: 실제 표시목표거리 기준 5/6/8/12/13/16/30명 동률·근접이 겹치지 않는다", () => {
  for (const count of [5, 6, 8, 12, 13, 16, 30]) {
    for (const spread of [0, 0.4]) {
      const motion = new RiderPassingMotion();
      const ids = uids(count);
      let out = new Map<string, Pose>();
      let raw = new Map<string, number>();
      for (let f = 0; f < 900; f++) {
        const t = f / 30;
        const distances = ids.map((_, i) => 100 + i * spread + 5 * t);
        raw = new Map(ids.map((uid, i) => [uid, distances[i]]));
        out = motion.update(ridersAt(ids, distances), f === 0 ? 0 : 1 / 30) as Map<string, Pose>;
      }
      assertDisplaySeparated(out, raw, `${count}명 spread${spread}`);
    }
  }
});

test("11-29 감리2: 처음부터 정지한 6명은 생성즉시 분리된다(앞뒤 보정 0 아님)", () => {
  const motion = new RiderPassingMotion();
  const ids = uids(6);
  const out = motion.update(ridersAt(ids, ids.map(() => 100), 0), 0) as Map<string, Pose>;
  const longitudinals = ids.map((uid) => out.get(uid)!.longitudinalOffsetM ?? 0);
  assert.ok(new Set(longitudinals.map((v) => Math.round(v * 10) / 10)).size >= 2,
    `줄이 배정돼야 한다 ${JSON.stringify(longitudinals)}`);
  const lateral = ids.map((uid) => out.get(uid)!.offsetM);
  assert.ok(new Set(lateral).size >= 4, `열이 배정돼야 한다 ${JSON.stringify(lateral)}`);
  const raw = new Map(ids.map((uid) => [uid, 100]));
  assertDisplaySeparated(out, raw, "정지 6명");
});

test("11-29 감리3: 6→4 해제때 앞뒤 step이 상한(1.2/30m)을 넘지 않는다", () => {
  const fps = 30, dt = 1 / fps, speed = 5;
  const motion = new RiderPassingMotion();
  const ids = uids(6);
  const previous = new Map<string, number>();
  let out = new Map<string, Pose>();
  let maxStep = 0;
  for (let f = 0; f < 900; f++) {
    const t = f / fps;
    const list = f < 600 ? ids : ids.filter((uid) => uid >= "u02");
    const distances = list.map((uid) => 100 + ids.indexOf(uid) * 0.4 + speed * t);
    out = motion.update(ridersAt(list, distances), f === 0 ? 0 : dt) as Map<string, Pose>;
    for (const [uid, pose] of out) {
      const now = pose.longitudinalOffsetM ?? 0;
      const before = previous.get(uid);
      if (before != null) maxStep = Math.max(maxStep, Math.abs(now - before));
      previous.set(uid, now);
    }
  }
  console.log("DENSE_RELEASE_STEP", JSON.stringify({ maxStep }));
  assert.ok(maxStep <= MAX_SPEED_MPS / fps + 1e-6, `해제 중 앞뒤 step ${maxStep.toFixed(4)}m`);
  for (const [uid, pose] of out) assert.ok(Math.abs(pose.longitudinalOffsetM ?? 0) < 0.05, `${uid} 보정 복귀`);
});

test("11-29 감리4: 패킷 순간속도가 달라도 같은 UID 집합·같은 raw 거리는 같은 배치다", () => {
  const fps = 30, speed = 5;
  const ids = uids(6);
  const run = (packetSpeed: (i: number) => number) => {
    const motion = new RiderPassingMotion();
    let out = new Map<string, Pose>();
    for (let f = 0; f < 600; f++) {
      const t = f / fps;
      const distances = ids.map((_, i) => 100 + i * 0.4 + speed * t);
      const list = ids.map((uid, i) => ({ uid, distanceM: distances[i], speedMps: packetSpeed(i), headingDeg: 90, fresh: true }));
      out = motion.update(list, f === 0 ? 0 : 1 / fps) as Map<string, Pose>;
    }
    return out;
  };
  const a = run(() => 12);
  const b = run((i) => (i === 0 ? 12 : 0));
  for (const uid of ids) assert.deepEqual(a.get(uid), b.get(uid), `${uid} 패킷 속도 무관`);
});

test("11-29 감리5: 잠깐 결측 뒤 복귀해도 위치가 튀지 않는다", () => {
  const fps = 30, speed = 5, dt = 1 / fps;
  const motion = new RiderPassingMotion();
  const ids = uids(6);
  const previous = new Map<string, number>();
  let maxStep = 0;
  for (let f = 0; f < 900; f++) {
    const t = f / fps;
    const list = f >= 300 && f < 330 ? ids.filter((uid) => uid !== "u04") : ids;
    const distances = list.map((uid) => 100 + ids.indexOf(uid) * 0.4 + speed * t);
    const out = motion.update(ridersAt(list, distances), f === 0 ? 0 : dt) as Map<string, Pose>;
    for (const [uid, pose] of out) {
      const now = pose.longitudinalOffsetM ?? 0;
      const before = previous.get(uid);
      if (before != null) maxStep = Math.max(maxStep, Math.abs(now - before));
      previous.set(uid, now);
    }
  }
  assert.ok(maxStep <= MAX_SPEED_MPS / fps + 1e-6, `복귀 step ${maxStep.toFixed(4)}m`);
});

test("11-29 감리7: 넓은 행렬(10m 간격 5명)은 밀집이 아니다", () => {
  const motion = new RiderPassingMotion();
  const ids = uids(5);
  let out = new Map<string, Pose>();
  for (let f = 0; f < 300; f++) {
    const t = f / 30;
    const distances = ids.map((_, i) => 100 + i * 10 + 5 * t);
    out = motion.update(ridersAt(ids, distances), f === 0 ? 0 : 1 / 30) as Map<string, Pose>;
  }
  for (const pose of out.values()) assert.equal(pose.longitudinalOffsetM ?? 0, 0);
});

test("11-29 감리8: 경로 샘플은 같은 곡선 커널(13.5m 반폭)을 쓴다(0이든 아니든)", () => {
  // 반지름 200m 사분원 호. 보정 0인 자리와 보정 ≠0인 자리가 같은 커널로 샘플되어야 한다.
  //   곡선 커널 반폭은 앱과 동일한 RIDER_CURVE_HALF_SPAN_M(13.5m) 를 쓴다.
  const R = 200, latScale = 111320, lngScale = 111320 * Math.cos((37 * Math.PI) / 180);
  const coords: [number, number][] = [];
  for (let i = 0; i <= 20; i++) {
    const a = (i / 20) * (Math.PI / 2);
    coords.push([127 + (R * Math.sin(a)) / lngScale, 37 + (R * (1 - Math.cos(a))) / latScale]);
  }
  const route: LineStringGeometry = { type: "LineString", coordinates: coords };
  const routeLenM = lineStringLengthMeters(route);
  const motion = new RiderPassingMotion();
  const ids = uids(6);
  const rawDistance = ids.map((_, i) => 12 + i * 0.4);
  const specs: RiderGlbModelSpec[] = ids.map((uid, i) => ({
    id: i === 0 ? "live-self" : uid, kind: i === 0 ? "self" : "peer",
    lngLat: getPointOnRouteByDistance(route, rawDistance[i]) ?? [127, 37], bearingDeg: 90, speedMps: 5,
  }));
  const peers = ids.slice(1).map((uid, i) => ({
    geometry: { coordinates: specs[i + 1].lngLat },
    properties: { id: uid, displayDistM: rawDistance[i + 1], speedMps: 5, hdg: 90, phaseRev: 0 },
  }));
  for (let f = 0; f < 600; f++) {
    const t = f / 30;
    for (let i = 1; i < ids.length; i++) peers[i - 1].properties.displayDistM = rawDistance[i] + 5 * t;
    // 매 프레임 실제 앱처럼 raw에서 새 스펙을 만든다(누적 apply 금지).
    const fresh: RiderGlbModelSpec[] = ids.map((uid, i) => ({
      id: i === 0 ? "live-self" : uid, kind: i === 0 ? "self" : "peer",
      lngLat: getPointOnRouteByDistance(route, rawDistance[i] + 5 * t) ?? [127, 37], bearingDeg: 90, speedMps: 5,
    }));
    motion.apply(fresh, ids[0], rawDistance[0] + 5 * t, peers, () => true, f === 0 ? 0 : 1 / 30, [],
      { geometry: route, lengthM: routeLenM });
    for (let i = 0; i < ids.length; i++) { specs[i].lngLat = fresh[i].lngLat; specs[i].bearingDeg = fresh[i].bearingDeg; }
  }
  // 표시 계약(독립 기준): 줄 anchor = 그룹 맨 앞 raw 거리.
  //   첫 줄 4명은 anchor 에, 둘째 줄은 anchor-2.5m 에 놓인다(옛 raw+row offset 계약이 아니다).
  const column = [-2, -1, 0, 1, -2, -1];
  const lastT = 599 / 30;
  const anchor = rawDistance[0] + 5 * lastT;
  for (let i = 0; i < ids.length; i++) {
    const distance = i >= 4 ? anchor - ROW_STEP_M : anchor;
    const point = smoothedRoutePoint(route, distance, RIDER_CURVE_HALF_SPAN_M, routeLenM) ?? getPointOnRouteByDistance(route, distance)!;
    const tangent = smoothedCurveHeadingAtRouteDistanceMeters(route, distance, RIDER_CURVE_HALF_SPAN_M, routeLenM)!;
    const expected = offsetLngLatLateral(point, tangent, column[i]);
    assert.ok(getDistanceMeters(expected, specs[i].lngLat) < 0.5,
      `${ids[i]} 경로 샘플 위치 오차 ${getDistanceMeters(expected, specs[i].lngLat).toFixed(3)}m`);
    assert.ok(Math.abs(shortestAngleDeltaDeg(specs[i].bearingDeg, tangent)) < 3,
      `${ids[i]} 접선 ${specs[i].bearingDeg.toFixed(2)} vs ${tangent.toFixed(2)}`);
  }
  // 실제 행거리 간격: 같은 열의 앞줄/뒷줄은 ROW_STEP_M(2.5m) 간격이다.
  for (const [front, back] of [[0, 4], [1, 5]]) {
    const gap = getDistanceMeters(specs[front].lngLat, specs[back].lngLat);
    assert.ok(Math.abs(gap - ROW_STEP_M) < 0.05,
      `${ids[front]}/${ids[back]} 실제 행거리 ${gap.toFixed(3)}m (기대 ${ROW_STEP_M}m)`);
  }
});

test("11-29 감리10: 표시 전용 — 원본 거리·속도·geometry·이름표 원본은 불변이다", () => {
  const at: [number, number] = [127, 37];
  const ids = uids(6);
  const motion = new RiderPassingMotion();
  const rawSnapshot = ids.map((_, i) => 1000 + i * 0.4);
  const peers = ids.slice(1).map((uid, i) => ({
    geometry: { coordinates: [...at] as [number, number] },
    properties: { id: uid, displayDistM: rawSnapshot[i + 1], speedMps: 5, hdg: 90, phaseRev: 0 },
  }));
  const markers = peers.map((f) => ({ ...f, geometry: { ...f.geometry } }));
  const before = peers.map((p) => ({ ...p.properties }));
  for (let f = 0; f < 300; f++) {
    // 매 프레임 실제 앱처럼 원본에서 새 스펙을 만든다(누적 apply 금지).
    const fresh: RiderGlbModelSpec[] = ids.map((uid, i) => ({
      id: i === 0 ? "live-self" : uid, kind: i === 0 ? "self" : "peer",
      lngLat: [...at] as [number, number], bearingDeg: 90, speedMps: 5,
    }));
    motion.apply(fresh, ids[0], 1000, peers, () => true, f === 0 ? 0 : 1 / 30, markers);
    for (let i = 0; i < ids.length; i++) {
      const marker = markers.find((m) => m.properties.id === ids[i]);
      if (marker) assert.deepEqual(marker.geometry.coordinates, fresh.find((s) => s.id === ids[i])!.lngLat,
        `${ids[i]} 이름표는 최종 모델 위치`);
    }
  }
  for (let i = 0; i < peers.length; i++) {
    assert.deepEqual(peers[i].properties, before[i], "원본 peer 속성 불변");
    assert.deepEqual(peers[i].geometry.coordinates, at, "원본 geometry 불변");
  }
  assert.ok(ROW_STEP_M > 0);
});

test("11-29 감리12: 4명이 10초 달린 뒤 2명이 합류해도 기존 UID 의 옆/앞뒤 step 은 상한 안이다", () => {
  const fps = 30, dt = 1 / fps, speed = 5;
  const motion = new RiderPassingMotion();
  const ids = uids(6);
  const previous = new Map<string, { lateral: number; longitudinal: number }>();
  let maxLateral = 0, maxLongitudinal = 0;
  let out = new Map<string, Pose>();
  for (let f = 0; f < 900; f++) {
    const t = f / fps;
    const list = f < 300 ? ids.slice(0, 4) : ids;
    const distances = list.map((uid) => 100 + ids.indexOf(uid) * 0.4 + speed * t);
    out = motion.update(ridersAt(list, distances), f === 0 ? 0 : dt) as Map<string, Pose>;
    for (const uid of ids.slice(0, 4)) {
      const pose = out.get(uid);
      if (!pose) continue;
      const now = { lateral: pose.offsetM, longitudinal: pose.longitudinalOffsetM ?? 0 };
      const before = previous.get(uid);
      if (before) {
        maxLateral = Math.max(maxLateral, Math.abs(now.lateral - before.lateral));
        maxLongitudinal = Math.max(maxLongitudinal, Math.abs(now.longitudinal - before.longitudinal));
      }
      previous.set(uid, now);
    }
  }
  console.log("DENSE_JOIN_STEP", JSON.stringify({ maxLateral, maxLongitudinal }));
  // 옆 보정 속도 상한 0.35m/s, 앞뒤 보정 속도 상한 1.2m/s (프레임당).
  assert.ok(maxLateral <= 0.35 / fps + 1e-6, `기존 UID 옆 step ${maxLateral.toFixed(5)}m`);
  assert.ok(maxLongitudinal <= 1.2 / fps + 1e-6, `기존 UID 앞뒤 step ${maxLongitudinal.toFixed(5)}m`);
  // 합류 후 기존 4명은 첫 줄 열(-2,-1,0,1) 로 수렴한다(순간이동 없음).
  assert.deepEqual(ids.slice(0, 4).map((uid) => out.get(uid)!.offsetM), [-2, -1, 0, 1]);
});

test("11-29 감리13: 경로 시작(0)과 끝에서 6명 최종좌표가 실제로 물리적으로 분리된다", () => {
  const R = 200, latScale = 111320, lngScale = 111320 * Math.cos((37 * Math.PI) / 180);
  const coords: [number, number][] = [];
  for (let i = 0; i <= 20; i++) {
    const a = (i / 20) * (Math.PI / 2);
    coords.push([127 + (R * Math.sin(a)) / lngScale, 37 + (R * (1 - Math.cos(a))) / latScale]);
  }
  const route: LineStringGeometry = { type: "LineString", coordinates: coords };
  const routeLenM = lineStringLengthMeters(route);
  const ids = uids(6);
  const column = [-2, -1, 0, 1, -2, -1];
  for (const start of [0, routeLenM - 3]) {
    const motion = new RiderPassingMotion();
    const raw = ids.map((_, i) => start + i * 0.4);
    const peers = ids.slice(1).map((uid, i) => ({
      geometry: { coordinates: getPointOnRouteByDistance(route, raw[i + 1]) ?? ([127, 37] as [number, number]) },
      properties: { id: uid, displayDistM: raw[i + 1], speedMps: 0, hdg: 90, phaseRev: 0 },
    }));
    let specs: RiderGlbModelSpec[] = [];
    for (let f = 0; f < 60; f++) {
      specs = ids.map((uid, i) => ({
        id: i === 0 ? "live-self" : uid, kind: i === 0 ? "self" : "peer",
        lngLat: getPointOnRouteByDistance(route, raw[i]) ?? ([127, 37] as [number, number]), bearingDeg: 90, speedMps: 0,
      }));
      motion.apply(specs, ids[0], raw[0], peers, () => true, f === 0 ? 0 : 1 / 30, [], { geometry: route, lengthM: routeLenM });
    }
    // 앞줄 4명은 기준점(맨 앞 raw 거리 = frontRaw)에 정렬된다 — 해석기가 기존 멤버를 옮기지 않는다.
    const frontAnchor = raw[0];
    for (let i = 0; i < 4; i++) {
      const point = smoothedRoutePoint(route, frontAnchor, RIDER_CURVE_HALF_SPAN_M, routeLenM) ?? getPointOnRouteByDistance(route, frontAnchor)!;
      const tangent = smoothedCurveHeadingAtRouteDistanceMeters(route, frontAnchor, RIDER_CURVE_HALF_SPAN_M, routeLenM)!;
      const expected = offsetLngLatLateral(point, tangent, column[i]);
      const err = getDistanceMeters(expected, specs[i].lngLat);
      assert.ok(err < 0.5, `start${start.toFixed(1)} ${ids[i]} 앞줄 좌표 오차 ${err.toFixed(3)}m`);
    }
    // 실제 물리 간격(최종 좌표) — 경로거리로 판정하지 않는다.
    const gap = minPairGap(specs.slice(0, 4).map((s) => s.lngLat), specs.slice(4).map((s) => s.lngLat));
    console.log("DENSE_EDGE_GAP", JSON.stringify({ start, gap }));
    assert.ok(gap >= 2 - 1e-6, `start${start.toFixed(1)} 물리 간격 ${gap.toFixed(3)}m`);
    assert.ok(gap >= 2.4, `start${start.toFixed(1)} 물리 간격 목표(2.5m) 미달 ${gap.toFixed(3)}m`);
  }
});

test("11-29 감리14: 출발점 정지 중 4→6명 합류 — 기존 멤버 불변, 신규 2명은 따로 배치된다", () => {
  const fps = 30, dt = 1 / fps;
  const motion = new RiderPassingMotion();
  const ids = uids(6);
  const first = ids.slice(0, 4);
  let out = new Map<string, Pose>();
  // 4명이 raw 거리 0 · 정지 상태로 60프레임(감리 재현 조건).
  for (let f = 0; f < 60; f++) {
    out = motion.update(ridersAt(first, first.map(() => 0), 0), f === 0 ? 0 : dt, 500) as Map<string, Pose>;
  }
  const before = new Map(first.map((uid) => [uid, out.get(uid)!]));
  // 6명(신규 2명 합류)으로 60프레임 더.
  for (let f = 0; f < 60; f++) {
    out = motion.update(ridersAt(ids, ids.map(() => 0), 0), f === 0 ? 0 : dt, 500) as Map<string, Pose>;
  }
  for (const uid of first) {
    const now = out.get(uid)!;
    const was = before.get(uid)!;
    assert.ok(Math.abs(now.offsetM - was.offsetM) < 1e-9, `${uid} 옆위치 불변 ${was.offsetM} → ${now.offsetM}`);
    assert.ok(Math.abs((now.longitudinalOffsetM ?? 0) - (was.longitudinalOffsetM ?? 0)) < 1e-9,
      `${uid} 앞뒤보정 불변 ${was.longitudinalOffsetM} → ${now.longitudinalOffsetM}`);
  }
  // 신규 2명은 기존 4명과 다른 앞뒤 위치에 배치된다(겹치지 않는다).
  const base = out.get(first[0])!.longitudinalOffsetM ?? 0;
  for (const uid of ids.slice(4)) {
    const lon = out.get(uid)!.longitudinalOffsetM ?? 0;
    assert.ok(Math.abs(lon - base) > 1.5, `${uid} 앞뒤보정 ${lon} (기존 ${base})`);
  }
  console.log("DENSE_STOPPED_JOIN", JSON.stringify({
    old: first.map((uid) => ({ uid, lat: out.get(uid)!.offsetM, lon: out.get(uid)!.longitudinalOffsetM ?? 0 })),
    added: ids.slice(4).map((uid) => ({ uid, lat: out.get(uid)!.offsetM, lon: out.get(uid)!.longitudinalOffsetM ?? 0 })),
  }));
});

test("11-29 감리15: 출발점 정지 중 4→6명 합류의 최종좌표가 실제로 물리 분리된다", () => {
  const R = 200, latScale = 111320, lngScale = 111320 * Math.cos((37 * Math.PI) / 180);
  const coords: [number, number][] = [];
  for (let i = 0; i <= 20; i++) {
    const a = (i / 20) * (Math.PI / 2);
    coords.push([127 + (R * Math.sin(a)) / lngScale, 37 + (R * (1 - Math.cos(a))) / latScale]);
  }
  const route: LineStringGeometry = { type: "LineString", coordinates: coords };
  const routeLenM = lineStringLengthMeters(route);
  const ids = uids(6);
  const motion = new RiderPassingMotion();
  const peers = ids.slice(1).map((uid) => ({
    geometry: { coordinates: getPointOnRouteByDistance(route, 0) ?? ([127, 37] as [number, number]) },
    properties: { id: uid, displayDistM: 0, speedMps: 0, hdg: 90, phaseRev: 0 },
  }));
  let specs: RiderGlbModelSpec[] = [];
  const frame = (active: number) => {
    const list = ids.slice(0, active);
    specs = list.map((uid, i) => ({
      id: i === 0 ? "live-self" : uid, kind: i === 0 ? "self" : "peer",
      lngLat: getPointOnRouteByDistance(route, 0) ?? ([127, 37] as [number, number]), bearingDeg: 90, speedMps: 0,
    }));
    const peersNow = list.slice(1).map((uid, i) => ({ ...peers[i], properties: { ...peers[i].properties } }));
    motion.apply(specs, ids[0], 0, peersNow, () => true, 1 / 30, [], { geometry: route, lengthM: routeLenM });
  };
  for (let f = 0; f < 60; f++) frame(4);
  const oldPositions = specs.map((s) => s.lngLat);
  for (let f = 0; f < 60; f++) frame(6);
  const gap = minPairGap(oldPositions, specs.slice(4).map((s) => s.lngLat));
  console.log("DENSE_STOPPED_GAP", JSON.stringify({ gap }));
  assert.ok(gap >= 2 - 1e-6, `정지 합류 물리 간격 ${gap.toFixed(3)}m`);
  assert.ok(gap >= 2.4, `정지 합류 물리 간격 목표(2.5m) 미달 ${gap.toFixed(3)}m`);
});

test("11-29 감리16: 이탈 grace 만료 후 멤버가 정리되고 같은 자리에 새 UID 가 들어간다", () => {
  const dense = new RiderDenseFormation();
  const ids = uids(6);
  const mk = (list: string[], t: number) => list.map((uid, i) => ({
    uid, distanceM: 100 + i * 0.4 + 5 * t, displaySpeedMps: 5, headingDeg: 90, isNew: false, lateralM: 0,
  }));
  let poses = dense.update(mk(ids, 0), 0);
  for (let f = 1; f < 60; f++) poses = dense.update(mk(ids, f / 30), 1 / 30);
  const u05Lateral = poses.get("u05")!.lateralM;
  const without = ids.filter((uid) => uid !== "u05");
  // grace(3초) 초과 이탈 → u05 자리는 정리된다.
  for (let f = 60; f < 210; f++) poses = dense.update(mk(without, f / 30), 1 / 30);
  const newcomer = "u99";
  const list = [...without, newcomer];
  for (let f = 0; f < 10; f++) poses = dense.update(mk(list, 7), 1 / 30);
  console.log("DENSE_GRACE_SLOT", JSON.stringify({ freedLateral: u05Lateral, newLateral: poses.get(newcomer)?.lateralM }));
  assert.equal(poses.get(newcomer)?.lateralM, u05Lateral, `새 UID 가 정리된 자리(옆 ${u05Lateral}m)를 사용`);
  assert.equal(poses.get(newcomer)?.row, 1, "정리된 자리는 둘째 줄");
});

test("11-29 감리17: 30명 행 해석 계산 시간을 기록한다", () => {
  const motion = new RiderPassingMotion();
  const ids = uids(30);
  const started = Date.now();
  for (let f = 0; f < 300; f++) {
    const t = f / 30;
    motion.update(ridersAt(ids, ids.map((_, i) => 100 + i * 0.4 + 5 * t), 5), f === 0 ? 0 : 1 / 30);
  }
  const totalMs = Date.now() - started;
  console.log("DENSE_30_MS", JSON.stringify({ totalMs, perFrameMs: totalMs / 300 }));
  assert.ok(totalMs / 300 < 20, `30명 프레임당 ${(totalMs / 300).toFixed(2)}ms`);
});

test("11-29 감리18: 이동 중 5→6명 합류 첫 프레임에 신규 UID 가 legacy 자리로 출력되지 않는다", () => {
  const fps = 30, dt = 1 / fps, speed = 5;
  const motion = new RiderPassingMotion();
  const ids = uids(6);
  const first = ids.slice(0, 5);
  const raw = (uid: string, t: number) => 100 + ids.indexOf(uid) * 0.1 + speed * t;
  let out = new Map<string, Pose>();
  for (let f = 0; f < 300; f++) {
    out = motion.update(ridersAt(first, first.map((uid) => raw(uid, f / fps)), speed), f === 0 ? 0 : dt) as Map<string, Pose>;
  }
  const before = new Map(first.map((uid) => [uid, out.get(uid)!]));
  // f300 에 u05 신규 합류(표시거리 이력이 아직 없다 → 표시속도 미확정).
  const t = 300 / fps;
  out = motion.update(ridersAt(ids, ids.map((uid) => raw(uid, t)), speed), dt) as Map<string, Pose>;
  const born = out.get("u05")!;
  assert.ok(born != null, "신규 u05 가 첫 프레임에 배치된다");
  // 첫 출력부터 밀집 슬롯(4열) 안이고 legacy 한 칸 자리가 아니다.
  assert.ok([-2, -1, 0, 1].includes(born.offsetM), `신규 첫 출력 옆위치 ${born.offsetM} 는 4열 안이어야 한다`);
  const frontShown = raw("u00", t) + (out.get("u00")!.longitudinalOffsetM ?? 0);
  const bornShown = raw("u05", t) + (born.longitudinalOffsetM ?? 0);
  const bornGap = Math.abs(frontShown - bornShown);
  console.log("DENSE_NEWBORN", JSON.stringify({
    lateral: born.offsetM, longitudinal: born.longitudinalOffsetM ?? 0, bornGap,
  }));
  assert.ok(bornGap >= 2 - 1e-6, `신규 UID 첫 프레임 실제 앞뒤 간격 ${bornGap.toFixed(3)}m`);
  // 기존 UID 는 불필요 왕복하지 않는다(옆/앞뒤 step 상한 유지).
  const prev = new Map<string, Pose>(before);
  let maxLateral = 0, maxLongitudinal = 0;
  for (let f = 301; f < 600; f++) {
    out = motion.update(ridersAt(ids, ids.map((uid) => raw(uid, f / fps)), speed), dt) as Map<string, Pose>;
    for (const uid of first) {
      const now = out.get(uid)!;
      const was = prev.get(uid)!;
      maxLateral = Math.max(maxLateral, Math.abs(now.offsetM - was.offsetM));
      maxLongitudinal = Math.max(maxLongitudinal, Math.abs((now.longitudinalOffsetM ?? 0) - (was.longitudinalOffsetM ?? 0)));
      prev.set(uid, now);
    }
  }
  console.log("DENSE_NEWBORN_STEP", JSON.stringify({ maxLateral, maxLongitudinal }));
  assert.ok(maxLateral <= 0.35 / fps + 1e-6, `기존 UID 옆 step ${maxLateral.toFixed(5)}m`);
  assert.ok(maxLongitudinal <= 1.2 / fps + 1e-6, `기존 UID 앞뒤 step ${maxLongitudinal.toFixed(5)}m`);
});

test("11-29 감리19: 이동 중 5→6명 합류 첫 프레임의 최종좌표도 실제로 분리된다", () => {
  const R = 200, latScale = 111320, lngScale = 111320 * Math.cos((37 * Math.PI) / 180);
  const coords: [number, number][] = [];
  for (let i = 0; i <= 20; i++) {
    const a = (i / 20) * (Math.PI / 2);
    coords.push([127 + (R * Math.sin(a)) / lngScale, 37 + (R * (1 - Math.cos(a))) / latScale]);
  }
  const route: LineStringGeometry = { type: "LineString", coordinates: coords };
  const routeLenM = lineStringLengthMeters(route);
  const ids = uids(6);
  const motion = new RiderPassingMotion();
  const raw = (uid: string, t: number) => 100 + ids.indexOf(uid) * 0.1 + 5 * t;
  const peers = ids.slice(1).map((uid) => ({
    geometry: { coordinates: getPointOnRouteByDistance(route, raw(uid, 0)) ?? ([127, 37] as [number, number]) },
    properties: { id: uid, displayDistM: raw(uid, 0), speedMps: 5, hdg: 90, phaseRev: 0 },
  }));
  const frame = (list: string[], t: number) => {
    const specs = list.map((uid, i) => ({
      id: i === 0 ? "live-self" : uid, kind: i === 0 ? "self" : "peer",
      lngLat: getPointOnRouteByDistance(route, raw(uid, t)) ?? ([127, 37] as [number, number]), bearingDeg: 90, speedMps: 5,
    }));
    const peersNow = peers.map((p, i) => ({ ...p, properties: { ...p.properties, displayDistM: raw(list[i + 1], t) } }));
    motion.apply(specs, ids[0], raw(ids[0], t), peersNow, () => true, 1 / 30, [], { geometry: route, lengthM: routeLenM });
    return specs;
  };
  for (let f = 0; f < 300; f++) frame(ids.slice(0, 5), f / 30);
  const specs = frame(ids, 300 / 30);
  // 앞줄(순위 0~3)과 신규 UID 의 최종좌표 물리 간격 — 같은 열끼리 2.5m 어긋나야 한다.
  const gapFront = minPairGap(specs.slice(0, 4).map((s) => s.lngLat), specs.slice(5).map((s) => s.lngLat));
  // 둘째 줄 기존 멤버(u04)와는 같은 줄 인접 열이라 옆 1m 가 설계값이다(겹침 아님).
  const gapSameRow = minPairGap(specs.slice(4, 5).map((s) => s.lngLat), specs.slice(5, 6).map((s) => s.lngLat));
  console.log("DENSE_NEWBORN_GAP", JSON.stringify({ gapFront, gapSameRow }));
  assert.ok(gapFront >= 2 - 1e-6, `신규 UID 첫 프레임 앞줄과의 물리 간격 ${gapFront.toFixed(3)}m`);
  assert.ok(gapSameRow >= 0.85, `같은 줄 인접 열 간격 ${gapSameRow.toFixed(3)}m`);
});

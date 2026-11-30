import { offsetLngLatByBearingMeters, offsetLngLatLateral, getDistanceMeters,
  getPointOnRouteByDistance, smoothedCurveHeadingAtRouteDistanceMeters, smoothedRoutePoint,
  type LineStringGeometry, type LngLat } from "../geo/geo";
import { publishRiderLateralOffsets } from "./overtakeThumbsRuntime";
import { resolveGlbPedalPose } from "../rider/riderGlbPedalPose";
import { RiderTurnSmoother, RIDER_CURVE_HALF_SPAN_M, RIDER_TURN_HEADING_TAU_ROUTE_S, shortestAngleDeltaDeg } from "../rider/riderTurn";
import { DENSE_COLUMNS, DENSE_MEMBER_GRACE_S, DENSE_ROW_ACCEPT_GAP_M, DENSE_ROW_STEP_M,
  RiderDenseFormation, type DenseRowResolver } from "./riderDenseFormation";
import type { RiderGlbModelSpec } from "./iso2dMarker";

/** 경로 위가 아닌 라이더(다른 노선)를 경로 샘플로 옮길 때 허용하는 거리(m). */
const DENSE_ROUTE_SNAP_MAX_M = 60;
/** 보정 0인 자리를 같은 커널로 다시 샘플할 때 허용하는 거리(m). */
const DENSE_ROUTE_SNAP_NEAR_M = 3;

export type PassingRider = { uid: string; distanceM: number; speedMps: number; headingDeg: number; fresh?: boolean };
type PassingState = {
  offsetM: number; targetM: number; lateralMps: number; speedEmaMps: number;
  distanceM: number; displaySpeedMps: number; lane: number; holdUntil: number; headingOffsetDeg: number; hasDisplaySpeed: boolean;
};
const LATERAL_ACCEL_MPS2 = 1.5;
const LATERAL_SPRING_RAD_S = 6;
const LATERAL_SUBSTEP_S = 1 / 60;
const LATERAL_FRAME_ANGLE_BUDGET_RAD = 1.1 * Math.PI / 180;
const SEATS = [-2, -1, 0, 1] as const;
/**
 * 11-29 감리: 새 행을 놓을 때의 제한 탐색 거리(m).
 * 앞줄에서 얼마나 더 떨어뜨릴지 후보다. 0(기본 2.5m)부터 조금씩 늘린다.
 */
const DENSE_ROW_SEARCH_STEPS = [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.75, 1,
  1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.5, 4, 5, 6, 8];
const DECISION_INTERVAL_S = 1;
const MIN_SEAT_HOLD_S = 4;
const RETURN_MPS = 0.35;
/** UID만으로 기본 자리를 정한다. self/peer 역할과 입력 순서에 무관하다. */
function riderBaseSeatM(uid: string): number {
  let hash = 2166136261;
  for (let i = 0; i < uid.length; i++) hash = Math.imul(hash ^ uid.charCodeAt(i), 16777619);
  return SEATS[(hash >>> 0) % SEATS.length];
}

/** 거리순 자리 예약. 각 자리 앞뒤 예약을 O(log n)에 찾아 전체 배정을 O(n log n)으로 제한한다. */
class SeatReservations {
  private readonly tree: number[];
  private readonly size: number;
  constructor(size: number) { this.size = size; this.tree = Array(size + 1).fill(0); }
  add(index: number, delta = 1): void {
    for (let i = index + 1; i <= this.size; i += i & -i) this.tree[i] += delta;
  }
  private count(end: number): number {
    let n = 0;
    for (let i = end; i > 0; i -= i & -i) n += this.tree[i];
    return n;
  }
  private at(rank: number): number {
    let index = 0;
    for (let bit = 2 ** Math.floor(Math.log2(Math.max(1, this.size))); bit; bit = Math.floor(bit / 2)) {
      const next = index + bit;
      if (next <= this.size && this.tree[next] < rank) { index = next; rank -= this.tree[next]; }
    }
    return index;
  }
  neighbors(index: number): number[] {
    const before = this.count(index), total = this.count(this.size);
    return [...(before ? [this.at(before)] : []), ...(before < total ? [this.at(before + 1)] : [])];
  }
}
type PeerDisplayFeature = { geometry: { coordinates: LngLat }; properties: {
  id: string; phaseRev: number; hdg: number; speedMps?: number; displayDistM?: number;
} };
const compareUid = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

/**
 * 11-29 감리: 행별 raw 경로 매개변수 해석기(순수 계산).
 * 같은 13.5 m 곡선 커널로 「최종 좌표」를 만들어 앞줄과 물리 간격(옆 오프셋 포함)을 확보한다.
 * 경로 끝처럼 커널 창이 잘리면 같은 raw 거리 간격으로는 물리 간격이 줄므로,
 * 그때는 raw 경로 매개변수를 조정해 최종 좌표 간격을 맞춘다(원본 거리는 바꾸지 않는다).
 */
function buildRowResolver(route: { geometry: LineStringGeometry; lengthM: number }): DenseRowResolver {
  const geometry = route.geometry;
  const routeLen = route.lengthM;
  const rowPositions = (paramM: number, laterals: number[]): LngLat[] => {
    const point = smoothedRoutePoint(geometry, paramM, RIDER_CURVE_HALF_SPAN_M, routeLen)
      ?? getPointOnRouteByDistance(geometry, paramM);
    if (!point) return [];
    const tangent = smoothedCurveHeadingAtRouteDistanceMeters(geometry, paramM, RIDER_CURVE_HALF_SPAN_M, routeLen) ?? 0;
    return laterals.map((lateral) => offsetLngLatLateral(point, tangent, lateral));
  };
  const minGap = (a: LngLat[], b: LngLat[]): number => {
    let min = Infinity;
    for (const p of a) for (const q of b) min = Math.min(min, getDistanceMeters(p, q));
    return min;
  };
  return (req) => {
    const params = new Map<number, number>();
    const rows = req.rows;
    if (!rows.length) return params;
    const base = Math.max(0, Math.min(routeLen, req.baseM));
    params.set(rows[0], base);
    let prevParam = base;
    let prevPositions = rowPositions(prevParam, req.lateralByRow.get(rows[0]) ?? []);
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const laterals = req.lateralByRow.get(row) ?? [];
      const nominal = prevParam - req.backward * DENSE_ROW_STEP_M;
      let chosen = nominal;
      let bestParam = nominal;
      let bestGap = -1;
      for (const extra of DENSE_ROW_SEARCH_STEPS) {
        const param = nominal - req.backward * extra;
        if (param < 0 || param > routeLen) continue;
        const gap = minGap(prevPositions, rowPositions(param, laterals));
        if (gap > bestGap) { bestGap = gap; bestParam = param; }
        if (gap >= DENSE_ROW_ACCEPT_GAP_M) { chosen = param; break; }
      }
      if (bestGap < DENSE_ROW_ACCEPT_GAP_M) chosen = bestParam;
      params.set(row, chosen);
      prevParam = chosen;
      prevPositions = rowPositions(chosen, laterals);
    }
    return params;
  };
}

/** 위치·속도 패킷은 유지하고 라이더 메시의 옆 위치와 접선 방향만 보정한다. 왼쪽은 음수. */
export class RiderPassingMotion {
  private readonly states = new Map<string, PassingState>();
  /** 11-29: 5명 이상 포화 그룹 전용 앞뒤 엇갈림 레이어(표시 전용). */
  private readonly dense = new RiderDenseFormation();
  /** 결측 grace: 잠깐 측정이 빠진 라이더의 상태 유지 시간. */
  private readonly missingSinceS = new Map<string, number>();

  private elapsedS = 0;
  private nextDecisionS = 0;

  update(riders: readonly PassingRider[], dtSec: number, routeLengthM?: number,
    resolver?: DenseRowResolver): Map<string, { offsetM: number; headingOffsetDeg: number; longitudinalOffsetM: number }> {
    const dt = Number.isFinite(dtSec) ? Math.max(0, Math.min(0.5, dtSec)) : 0;
    this.elapsedS += dt;
    const live = new Set(riders.map((r) => r.uid));
    // 11-29 감리: 잠깐 결측(측정 빠짐)한 라이더의 상태는 grace 동안 지우지 않는다.
    //   되돌아오면 새 라이더로 취급하지 않아야 자리·pose가 이어진다.
    for (const uid of [...this.states.keys()]) {
      if (live.has(uid)) { this.missingSinceS.delete(uid); continue; }
      const since = this.missingSinceS.get(uid) ?? this.elapsedS;
      this.missingSinceS.set(uid, since);
      if (this.elapsedS - since > DENSE_MEMBER_GRACE_S) {
        this.states.delete(uid);
        this.missingSinceS.delete(uid);
      }
    }
    const added = new Set<string>();
    const ordered = riders.filter((r) => Number.isFinite(r.distanceM)).slice()
      .sort((a, b) => a.distanceM - b.distanceM || compareUid(a.uid, b.uid));
    for (const r of ordered) {
      let state = this.states.get(r.uid);
      if (!state) {
        const base = riderBaseSeatM(r.uid);
        state = { offsetM: base, targetM: base, lateralMps: 0, speedEmaMps: 0,
          distanceM: r.distanceM, displaySpeedMps: 0, lane: SEATS.indexOf(base as typeof SEATS[number]), holdUntil: 0, headingOffsetDeg: 0, hasDisplaySpeed: false };
        this.states.set(r.uid, state); added.add(r.uid);
      } else if (dt > 0) {
        // 공통 표시 거리의 변화만 쓴다. 순간 패킷 속도·한 프레임 fresh 변경으로 제동하지 않는다.
        const speed = Math.max(0, Math.min(30, (r.distanceM - state.distanceM) / dt));
        state.displaySpeedMps = speed;
        if (!state.hasDisplaySpeed && speed > 0.05) { state.speedEmaMps = speed; state.hasDisplaySpeed = true; }
        else state.speedEmaMps += (speed - state.speedEmaMps) * (1 - Math.exp(-dt / 1.5));
      }
      state.distanceM = r.distanceM;
    }
    // 11-29: 밀집(5명 이상 포화) 그룹은 전용 열·앞뒤 줄을 쓴다.
    // 속도는 패킷 순간속도가 아니라 raw 공통거리에서 얻은 표시속도로 판단한다(self/peer 역할 무관).
    const densePoses = this.dense.update(ordered.map((r) => ({
      uid: r.uid, distanceM: r.distanceM,
      displaySpeedMps: this.states.get(r.uid)?.displaySpeedMps ?? 0,
      headingDeg: r.headingDeg,
      // 현재 실제 옆위치(행 간 물리 간격 계산용). 새 멤버는 밀집 레이어가 지정 열을 쓴다.
      lateralM: this.states.get(r.uid)?.offsetM ?? 0,
      // snap 은 「이번에 처음 생성된 라이더」만 가능하다(신규 그룹 ≠ 신규 라이더).
      isNew: added.has(r.uid),
    })), dt, routeLengthM, resolver);
    if (this.elapsedS + 1e-9 >= this.nextDecisionS || added.size) {
      this.nextDecisionS = Math.floor(this.elapsedS + 1e-9) + DECISION_INTERVAL_S;
      const seats = SEATS.map(() => new SeatReservations(ordered.length));
      const indices = new Map(ordered.map((r, i) => [r.uid, i]));
      const footprints = new Map<string, number[]>();
      const reserve = (r: PassingRider, lane: number) => {
        const state = this.states.get(r.uid)!;
        const occupied: number[] = [];
        const lo = Math.min(state.offsetM, SEATS[lane]), hi = Math.max(state.offsetM, SEATS[lane]);
        for (let l = 0; l < SEATS.length; l++) if (SEATS[l] >= lo - 0.85 && SEATS[l] <= hi + 0.85) {
          occupied.push(l); seats[l].add(indices.get(r.uid)!);
        }
        footprints.set(r.uid, occupied);
      };
      // 11-29: 포화 그룹은 자기 열을 먼저 잡는다. 다른 이가 같은 열을 뺏지 못하게 먼저 예약한다.
      const denseLanes = new Map<string, number>();
      for (const r of ordered) {
        const pose = densePoses.get(r.uid);
        if (!pose || pose.lateralM == null) continue;
        const lane = DENSE_COLUMNS.indexOf(pose.lateralM as -2 | -1 | 0 | 1);
        if (lane < 0) continue;
        denseLanes.set(r.uid, lane);
        const state = this.states.get(r.uid)!;
        state.lane = lane;
        state.targetM = DENSE_COLUMNS[lane];
        seats[lane].add(indices.get(r.uid)!);
      }
      // 보이는 메시가 지나가는 자리도 예약한다. 목표만 예약하면 복귀 도중 자리를 빼앗게 된다.
      for (const r of ordered) if (!added.has(r.uid) && !denseLanes.has(r.uid)) reserve(r, this.states.get(r.uid)!.lane);
      // 느린 쪽부터 예약하고 빠른 쪽은 빈 왼쪽을 우선한다. 첫 표본은 표시 속도가 없으므로 UID로 정한다.
      const priority = [...ordered].sort((a, b) => this.states.get(a.uid)!.speedEmaMps - this.states.get(b.uid)!.speedEmaMps
        || compareUid(a.uid, b.uid));
      for (const r of priority) {
        const state = this.states.get(r.uid)!;
        const index = indices.get(r.uid)!;
        // 포화 그룹은 전용 열을 유지한다(무작위 재배열 금지, 자리 유지).
        if (denseLanes.has(r.uid)) {
          state.lane = denseLanes.get(r.uid)!;
          state.targetM = DENSE_COLUMNS[state.lane];
          continue;
        }
        for (const lane of footprints.get(r.uid) ?? []) seats[lane].add(index, -1);
        const free = (lane: number, clearance = 2.5, yielding = false, returning = false) => seats[lane].neighbors(index).every((j) => {
          const other = ordered[j], gap = other.distanceM - r.distanceM;
          if (Math.abs(gap) > 10 || Math.abs(shortestAngleDeltaDeg(r.headingDeg, other.headingDeg)) > 45) return true;
          const relative = state.speedEmaMps - this.states.get(other.uid)!.speedEmaMps;
          if (returning && gap >= -3 && (gap <= 3 || relative >= -0.3)) return false;
          if (yielding && (relative < -0.15 || (Math.abs(relative) <= 0.15 && compareUid(r.uid, other.uid) < 0))) return true;
          const closest = relative === 0 ? Math.abs(gap) : Math.abs(gap - relative * Math.max(0, Math.min(6, gap / relative)));
          return closest > clearance;
        });
        const reachable = (lane: number, clearance = 2.5, returning = false) => {
          if (!free(lane, clearance, false, returning)) return false;
          if (added.has(r.uid)) return true;
          for (let l = Math.min(state.lane, lane) + 1; l < Math.max(state.lane, lane); l++) if (!free(l, clearance, false, returning)) return false;
          return true;
        };
        const base = SEATS.indexOf(riderBaseSeatM(r.uid) as typeof SEATS[number]);
        let lane = state.lane;
        if (this.elapsedS + 1e-9 >= state.holdUntil) {
          if (free(lane, 2.5, true)) {
            if (reachable(base, 3, true)) lane = base;
          } else {
            const choices = [...Array(lane).keys()].reverse().concat([...Array(SEATS.length - lane - 1).keys()].map((i) => lane + i + 1));
            const next = choices.find((l) => reachable(l));
            lane = next ?? lane; // 빈 자리가 없으면 도로 폭을 넘기지 않고 기존 자리를 유지한다.
          }
        }
        if (lane !== state.lane) { state.lane = lane; state.holdUntil = this.elapsedS + MIN_SEAT_HOLD_S; }
        state.targetM = SEATS[lane];
        if (added.has(r.uid)) state.offsetM = state.targetM;
        reserve(r, lane);
      }
    }
    const output = new Map<string, { offsetM: number; headingOffsetDeg: number; longitudinalOffsetM: number }>();
    for (const me of ordered) {
      const state = this.states.get(me.uid)!;
      const target = state.targetM;
      const speed = state.speedEmaMps;
      const densePose = densePoses.get(me.uid);
      const longitudinalOffsetM = densePose?.longitudinalM ?? 0;
      const longitudinalV = densePose?.longitudinalSpeedMps ?? 0;
      // 최초 생성(밀집 그룹 시작)만 분리된 목표 위치로 즉시 초기화한다. 이후 합류는 미끄러진다.
      if (densePose?.initialized && densePose.lateralM != null) {
        state.targetM = densePose.lateralM;
        state.offsetM = state.targetM;
        state.lateralMps = 0;
      }
      // 화면 속도 = 주행 속도 + 앞뒤 보정 속도. 몸방향은 이 실제 속도를 따른다.
      const screenSpeed = Math.max(0.05, speed + longitudinalV);
      const returning = target === riderBaseSeatM(me.uid);
      const rate = state.displaySpeedMps > 0.05 ? Math.min(returning ? RETURN_MPS : 0.8, Math.max(0.25, speed * 0.07)) : 0;
      let lateral = state.lateralMps;
      const steps = dt > 0 ? Math.ceil(dt / LATERAL_SUBSTEP_S - 1e-9) : 0;
      const h = steps > 0 ? dt / steps : 0;
      if (rate === 0) lateral = 0; // 표시 거리가 정지하면 옆미끄럼도 멈춘다.
      for (let i = 0; i < steps && rate > 0; i++) {
        const accel = LATERAL_SPRING_RAD_S ** 2 * (target - state.offsetM) - 2 * LATERAL_SPRING_RAD_S * lateral;
        // 3창 현장 기록은 60~170ms 프레임도 있다. 소단계 적분만으로는 화면 한 장의
        // 방향 변화가 제한되지 않으므로 실제 횡가속도에도 프레임당 각도 예산을 적용한다.
        const frameAccel = dt > 0 ? screenSpeed * LATERAL_FRAME_ANGLE_BUDGET_RAD / dt : LATERAL_ACCEL_MPS2;
        const maxAccel = Math.min(LATERAL_ACCEL_MPS2, speed * 0.4, frameAccel);
        lateral += Math.max(-maxAccel, Math.min(maxAccel, accel)) * h;
        lateral = Math.max(-rate, Math.min(rate, lateral));
        state.offsetM += lateral * h;
      }
      if (rate > 0 && Math.abs(target - state.offsetM) < 0.002 && Math.abs(lateral) < 0.01) { state.offsetM = target; lateral = 0; }
      state.lateralMps = lateral;
      state.headingOffsetDeg = speed > 0.05
        ? Math.max(-12, Math.min(12, Math.atan2(lateral, screenSpeed) * 180 / Math.PI)) : 0;
      output.set(me.uid, { offsetM: state.offsetM, headingOffsetDeg: state.headingOffsetDeg, longitudinalOffsetM });
    }
    return output;
  }

  apply(specs: RiderGlbModelSpec[], selfUid: string | undefined, selfDistanceM: number | null,
    peers: readonly PeerDisplayFeature[], fresh: (uid: string) => boolean, dt: number,
    markers: { geometry: { coordinates: LngLat }; properties: { id: string } }[],
    route?: { geometry: LineStringGeometry; lengthM: number }): { selfLngLat: LngLat | null } {
    const distances = new Map(peers.map((p) => [p.properties.id, p.properties.displayDistM]));
    const riders = specs.filter((s) => s.kind !== "pacer").flatMap((s) => {
      const distanceM = s.id === "live-self" ? selfDistanceM : distances.get(s.id);
      return distanceM == null ? [] : [{ uid: s.id === "live-self" ? selfUid ?? "local-self" : s.id,
        distanceM, speedMps: s.speedMps ?? 0, headingDeg: s.bearingDeg, fresh: s.id === "live-self" || fresh(s.id) }];
    });
    const positions = this.update(riders, dt, route?.lengthM, route ? buildRowResolver(route) : undefined);
    const selfKey = selfUid ?? "local-self";
    publishRiderLateralOffsets(positions.get(selfKey)?.offsetM ?? null,
      new Map([...positions].filter(([uid]) => uid !== selfKey).map(([uid, pose]) => [uid, pose.offsetM])));
    let selfLngLat: LngLat | null = null;
    for (const spec of specs) {
      if (spec.kind === "pacer") continue;
      const pose = positions.get(spec.id === "live-self" ? selfUid ?? "local-self" : spec.id);
      if (!pose) continue;
      const longitudinal = pose.longitudinalOffsetM ?? 0;
      let base = spec.lngLat;
      let bearing = spec.bearingDeg;
      const rawDistance = spec.id === "live-self" ? selfDistanceM : distances.get(spec.id);
      if (route && rawDistance != null) {
        // 경로가 있으면 보정 거리(0이든 아니든)의 접선을 항상 쓴다(옆오프셋 방향이 도로를 따라야 한다).
        const routeDistance = Math.max(0, Math.min(route.lengthM, rawDistance + longitudinal));
        // 11-29 감리: raw 와 앞뒤 보정거리는 같은 곡선 커널(13.5m 반폭)로 샘플한다.
        const sampled = smoothedRoutePoint(route.geometry, routeDistance, RIDER_CURVE_HALF_SPAN_M, route.lengthM)
          ?? getPointOnRouteByDistance(route.geometry, routeDistance);
        const rawPoint = smoothedRoutePoint(route.geometry, Math.max(0, Math.min(route.lengthM, rawDistance)),
          RIDER_CURVE_HALF_SPAN_M, route.lengthM) ?? getPointOnRouteByDistance(route.geometry, rawDistance);
        const onSameRoute = rawPoint != null && getDistanceMeters(rawPoint, spec.lngLat) < DENSE_ROUTE_SNAP_MAX_M;
        // 보정 0인 자리도 같은 커널로 샘플한다(근접 점이면 위치가 튀지 않는다).
        const adopt = sampled != null && (onSameRoute
          || (Math.abs(longitudinal) <= 1e-6 && getDistanceMeters(sampled, spec.lngLat) < DENSE_ROUTE_SNAP_NEAR_M));
        if (adopt && sampled) base = sampled;
        bearing = smoothedCurveHeadingAtRouteDistanceMeters(route.geometry, routeDistance,
          RIDER_CURVE_HALF_SPAN_M, route.lengthM) ?? bearing;
      }
      if (Math.abs(longitudinal) > 1e-6 && base === spec.lngLat) {
        // 경로가 없는 단위 하네스·다른 노선은 진행방향 투영으로 대체한다(경도/위도 단순 덧셈 아님).
        base = offsetLngLatByBearingMeters(spec.lngLat,
          (bearing + (longitudinal < 0 ? 180 : 0) + 360) % 360, Math.abs(longitudinal));
      }
      spec.lngLat = offsetLngLatLateral(base, bearing, pose.offsetM);
      spec.bearingDeg = (bearing + pose.headingOffsetDeg + 360) % 360;
      if (spec.id === "live-self") selfLngLat = spec.lngLat;
    }
    const positionsById = new Map(specs.map((spec) => [spec.id, spec.lngLat]));
    for (const marker of markers) {
      const position = positionsById.get(marker.properties.id);
      if (position) marker.geometry.coordinates = position;
    }
    return { selfLngLat };
  }
}

/** 동행 조립을 레이어 밖으로 분리해 passing 배선이 MapView 크기 상한을 늘리지 않게 한다. */
export function appendPeerDisplaySpecs(specs: RiderGlbModelSpec[], features: readonly PeerDisplayFeature[],
  turns: RiderTurnSmoother, previousDistances: Map<string, number>, dt: number, turnDt: number, liveIds: string[]): void {
  for (const f of features) {
    const p = f.properties;
    let speed = 0;
    if (typeof p.speedMps === "number" && Number.isFinite(p.speedMps)) speed = Math.max(0, p.speedMps);
    else if (typeof p.displayDistM === "number" && Number.isFinite(p.displayDistM)) {
      const previous = previousDistances.get(p.id);
      previousDistances.set(p.id, p.displayDistM);
      if (previous != null && dt > 0) speed = Math.max(0, (p.displayDistM - previous) / dt);
    }
    const turn = turns.update(p.id, p.hdg, speed, turnDt, RIDER_TURN_HEADING_TAU_ROUTE_S);
    specs.push({ id: p.id, kind: "peer", lngLat: f.geometry.coordinates, bearingDeg: turn.headingDeg,
      pedalPose: resolveGlbPedalPose(p.phaseRev), phaseRev: p.phaseRev, leanDeg: turn.leanDeg, speedMps: speed });
    liveIds.push(p.id);
  }
}

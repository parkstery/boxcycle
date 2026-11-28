import { offsetLngLatLateral, type LngLat } from "../geo/geo";
import { publishRiderLateralOffsets } from "./overtakeThumbsRuntime";
import { resolveGlbPedalPose } from "../rider/riderGlbPedalPose";
import { RiderTurnSmoother, RIDER_TURN_HEADING_TAU_ROUTE_S, shortestAngleDeltaDeg } from "../rider/riderTurn";
import type { RiderGlbModelSpec } from "./iso2dMarker";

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

/** 위치·속도 패킷은 유지하고 라이더 메시의 옆 위치와 접선 방향만 보정한다. 왼쪽은 음수. */
export class RiderPassingMotion {
  private readonly states = new Map<string, PassingState>();

  private elapsedS = 0;
  private nextDecisionS = 0;

  update(riders: readonly PassingRider[], dtSec: number): Map<string, { offsetM: number; headingOffsetDeg: number }> {
    const dt = Number.isFinite(dtSec) ? Math.max(0, Math.min(0.5, dtSec)) : 0;
    this.elapsedS += dt;
    const live = new Set(riders.map((r) => r.uid));
    for (const uid of this.states.keys()) if (!live.has(uid)) this.states.delete(uid);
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
      // 보이는 메시가 지나가는 자리도 예약한다. 목표만 예약하면 복귀 도중 자리를 빼앗게 된다.
      for (const r of ordered) if (!added.has(r.uid)) reserve(r, this.states.get(r.uid)!.lane);
      // 느린 쪽부터 예약하고 빠른 쪽은 빈 왼쪽을 우선한다. 첫 표본은 표시 속도가 없으므로 UID로 정한다.
      const priority = [...ordered].sort((a, b) => this.states.get(a.uid)!.speedEmaMps - this.states.get(b.uid)!.speedEmaMps
        || compareUid(a.uid, b.uid));
      for (const r of priority) {
        const state = this.states.get(r.uid)!;
        const index = indices.get(r.uid)!;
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
    const output = new Map<string, { offsetM: number; headingOffsetDeg: number }>();
    for (const me of ordered) {
      const state = this.states.get(me.uid)!;
      const target = state.targetM;
      const speed = state.speedEmaMps;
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
        const frameAccel = dt > 0 ? speed * LATERAL_FRAME_ANGLE_BUDGET_RAD / dt : LATERAL_ACCEL_MPS2;
        const maxAccel = Math.min(LATERAL_ACCEL_MPS2, speed * 0.4, frameAccel);
        lateral += Math.max(-maxAccel, Math.min(maxAccel, accel)) * h;
        lateral = Math.max(-rate, Math.min(rate, lateral));
        state.offsetM += lateral * h;
      }
      if (rate > 0 && Math.abs(target - state.offsetM) < 0.002 && Math.abs(lateral) < 0.01) { state.offsetM = target; lateral = 0; }
      state.lateralMps = lateral;
      state.headingOffsetDeg = speed > 0.05 ? Math.max(-12, Math.min(12, Math.atan2(lateral, speed) * 180 / Math.PI)) : 0;
      output.set(me.uid, { offsetM: state.offsetM, headingOffsetDeg: state.headingOffsetDeg });
    }
    return output;
  }

  apply(specs: RiderGlbModelSpec[], selfUid: string | undefined, selfDistanceM: number | null,
    peers: readonly PeerDisplayFeature[], fresh: (uid: string) => boolean, dt: number,
    markers: { geometry: { coordinates: LngLat }; properties: { id: string } }[]): void {
    const distances = new Map(peers.map((p) => [p.properties.id, p.properties.displayDistM]));
    const riders = specs.filter((s) => s.kind !== "pacer").flatMap((s) => {
      const distanceM = s.id === "live-self" ? selfDistanceM : distances.get(s.id);
      return distanceM == null ? [] : [{ uid: s.id === "live-self" ? selfUid ?? "local-self" : s.id,
        distanceM, speedMps: s.speedMps ?? 0, headingDeg: s.bearingDeg, fresh: s.id === "live-self" || fresh(s.id) }];
    });
    const positions = this.update(riders, dt);
    const selfKey = selfUid ?? "local-self";
    publishRiderLateralOffsets(positions.get(selfKey)?.offsetM ?? null,
      new Map([...positions].filter(([uid]) => uid !== selfKey).map(([uid, pose]) => [uid, pose.offsetM])));
    for (const spec of specs) {
      if (spec.kind === "pacer") continue;
      const pose = positions.get(spec.id === "live-self" ? selfUid ?? "local-self" : spec.id);
      if (!pose) continue;
      spec.lngLat = offsetLngLatLateral(spec.lngLat, spec.bearingDeg, pose.offsetM);
      spec.bearingDeg = (spec.bearingDeg + pose.headingOffsetDeg + 360) % 360;
    }
    const positionsById = new Map(specs.map((spec) => [spec.id, spec.lngLat]));
    for (const marker of markers) {
      const position = positionsById.get(marker.properties.id);
      if (position) marker.geometry.coordinates = position;
    }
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

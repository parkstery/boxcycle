/**
 * 11-29 Chief 승인(4열 앞뒤 엇갈림) + Supervisor 감리 09 재작업 기준.
 *
 * 핵심 계약
 * - 좌우 4열 [-2,-1,0,+1]m 유지. 포화 그룹은 두 번째 줄부터 앞뒤로 2.5m씩 엇갈린다.
 * - 줄(행) anchor는 그룹의 실제 표시목표거리(=raw거리 + 보정)에 묶인다. 고정 오프셋만으로
 *   간격을 보장하지 않는다(원거리 차이가 row 보정을 상쇄할 수 있음).
 * - 앞뒤 보정량은 그룹의 맨 앞 사람의 raw 거리 기준(frontRaw - row*2.5m)으로 매 프레임 갱신된다.
 *   그룹이 움직이면 줄도 같이 움직여 개인 속도 차이가 화면에서 튀지 않는다.
 * - 표시 전용(DISPLAY ONLY). 원본 거리·Registry·네트워크·주행기록·추월 판정을 바꾸지 않는다.
 * - 같은 UID 집합·같은 거리 이력은 입력 순서·self/peer 역할과 무관하게 같은 배치다.
 */

export type DenseFormationRider = {
  uid: string;
  /** raw 공통 표시 거리(m). 보정 전 거리. */
  distanceM: number;
  /** raw 공통 표시 거리에서 얻은 속도(m/s). 패킷 순간속도가 아니다. */
  displaySpeedMps: number;
  headingDeg: number;
  /** 이 라이더가 지금 처음 생성되었는가(앱 상태 기준). 처음 생성된 라이더만 snap 가능. */
  isNew: boolean;
  /** 현재 실제 옆위치(m). 행 간 물리간격 계산에 쓴다(없으면 0). */
  lateralM?: number;
};

/**
 * 행별 raw 경로 매개변수 해석 요청(순수 계산).
 * 앞줄 기준(baseM)과 행별 실제 옆위치를 주고, 각 행이 설 raw 경로거리를 돌려준다.
 */
type DenseRowResolveRequest = {
  /** 앞줄 기준 raw 거리(그룹 맨 앞 raw 거리). */
  baseM: number;
  /** 행 번호 오름차순(0 = 기준줄). */
  rows: number[];
  /** 행별 구성원의 실제 옆위치(m). */
  lateralByRow: Map<number, number[]>;
  /** 새 행 방향: 1 = 진행방향 뒤쪽, -1 = 진행방향 앞쪽. 그룹 생성 시 정하고 유지한다. */
  backward: 1 | -1;
  /** 경로 길이(m). 경로가 없으면 undefined. */
  routeLengthM?: number;
};
/** 행 → raw 경로 매개변수(m). */
export type DenseRowResolver = (req: DenseRowResolveRequest) => Map<number, number>;


export type DenseFormationPose = {
  groupId: string | null;
  row: number;
  column: number;
  /** 최종 옆위치(m). 그룹 밖이면 null(기존 자리 배정 사용). */
  lateralM: number | null;
  /** 최종 앞뒤 보정(m). */
  longitudinalM: number;
  longitudinalSpeedMps: number;
  targetLongitudinalM: number;
  /** 최초 생성이라 목표 위치로 즉시 초기화해도 되는가(순간이동 허용은 최초 생성뿐). */
  initialized: boolean;
  releasing: boolean;
};

/** 좌우 4열. 좌측이 음수. */
export const DENSE_COLUMNS = [-2, -1, 0, 1] as const;
/** 줄 간격(m). 두 번째 줄부터 이 값만큼 뒤로 물러난다. */
export const DENSE_ROW_STEP_M = 2.5;
/** 한 줄에 설 수 있는 인원. */
const DENSE_ROW_CAPACITY = DENSE_COLUMNS.length;
/** 밀집으로 인정하는 최소 인원. */
const DENSE_MIN_RIDERS = 5;
/** 인접 판정 간격(m). 이보다 먼 쪽은 같은 덩어리가 아니다. */
const DENSE_ADJACENT_GAP_M = 2.5;
/** 밀집 진입 기준: 5명 이상이 이 폭 안에 들어가야 한다(넓은 행렬은 밀집이 아니다). */
const DENSE_ENTRY_SPAN_M = 2;
/** 한 덩어리(그룹 후보)의 최대 앞뒤 범위(m). 연쇄 근접을 무한히 묶지 않는다. */
const DENSE_MAX_SPAN_M = 30;
/** 한 그룹 최대 인원. 40명 = 10줄. */
const DENSE_MAX_GROUP = 40;
/** 같은 그룹으로 묶는 방향 허용(도). */
const DENSE_HEADING_TOLERANCE_DEG = 45;
/** 같은 그룹으로 묶는 속도 차 허용(m/s, raw 공통거리 기준). */
const DENSE_SPEED_SPREAD_MPS = 2;
/** 자리 최소 유지 시간(s). */
const DENSE_GROUP_HOLD_S = 4;
/** 밀집 해제 확인 시간(s). 이 시간 동안 계속 밀집이 아니어야 풀린다. */
const DENSE_GROUP_RELEASE_S = 2;
/** 잠깐 결측(측정 빠짐) 허용 시간(s). 이 시간이 지나면 자리를 반납한다. */
export const DENSE_MEMBER_GRACE_S = 3;
/** 앞뒤 보정 최대 속도(m/s). */
const LONGITUDINAL_MAX_SPEED_MPS = 1.2;
/** 앞뒤 보정 최대 가속도(m/s²). */
const LONGITUDINAL_MAX_ACCEL_MPS2 = 1;
/** 이 속도 이하에서는 앞뒤 보정이 멈춘다(정지 중 자동 미끄러짐 방지). */
const LONGITUDINAL_STOP_SPEED_MPS = 0.15;
/** 앞뒤 보정 최대 크기(m). 30명 그룹(8줄)에서는 뒤줄이 약 29m 뒤까지 필요하다. */
const LONGITUDINAL_MAX_CORRECTION_M = 40;
/** 바로 앞 줄에서 떨어져 있어도 그대로 받아들이는 간격(m). 곡률·옆오프셋 손실분. */
export const DENSE_ROW_ACCEPT_GAP_M = 2.45;

const compareUid = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const shortestAngleDeltaDeg = (a: number, b: number): number => ((a - b) % 360 + 540) % 360 - 180;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** 줄 번호 → 앞줄 기준 뒤로 물러나는 거리(m). */
function denseRowOffsetM(row: number): number {
  return row <= 0 ? 0 : row * DENSE_ROW_STEP_M;
}

type Member = {
  uid: string;
  row: number;
  column: number;
  /** 현재 앞뒤 보정(m). */
  offsetM: number;
  velocityMps: number;
  /** 목표 앞뒤 보정(m). 줄 anchor - 자신의 raw 거리. */
  targetM: number;
  /** 마지막으로 본 raw 거리(m). */
  rawM: number;
  lastSeenS: number;
  initialized: boolean;
};
type Group = {
  id: string;
  members: Map<string, Member>;
  createdAtS: number;
  lastDenseS: number;
  /** 해제 진행 중(구성원은 자리로 되돌아가는 중). */
  releasing: boolean;
  /** 새 행 방향(1=뒤쪽, -1=앞쪽). 그룹 생성 시 정하고 유지한다(매 프레임 뒤집지 않는다). */
  backward: 1 | -1;
  /** 행별 raw 경로 매개변수(해석 결과). */
  rowParams: Map<number, number>;
};

export class RiderDenseFormation {
  private readonly groups = new Map<string, Group>();
  private elapsedS = 0;

  update(riders: readonly DenseFormationRider[], dtSec: number, routeLengthM?: number,
    resolver?: DenseRowResolver): Map<string, DenseFormationPose> {
    const dt = Number.isFinite(dtSec) ? Math.max(0, Math.min(0.5, dtSec)) : 0;
    this.elapsedS += dt;
    const ordered = riders
      .filter((r) => Number.isFinite(r.distanceM) && Number.isFinite(r.displaySpeedMps))
      .slice()
      .sort((a, b) => a.distanceM - b.distanceM || compareUid(a.uid, b.uid));
    const byUid = new Map(ordered.map((r) => [r.uid, r]));

    // 0) 이탈 grace 만료 구성원은 자리(슬롯)를 먼저 반납한다.
    //    행 배정 전에 정리해야 새 UID 가 그 자리를 다시 쓸 수 있다.
    for (const group of this.groups.values()) {
      for (const [uid, member] of [...group.members]) {
        if (!byUid.has(uid) && this.elapsedS - member.lastSeenS > DENSE_MEMBER_GRACE_S) {
          group.members.delete(uid);
        }
      }
    }

    // 1) raw 공통 표시 거리로 밀집 덩어리를 찾는다(연쇄 근접을 무한히 묶지 않는다).
    const clusters: string[][] = [];
    let current: string[] = [];
    let clusterStart = 0;
    for (const r of ordered) {
      if (current.length === 0) {
        current = [r.uid];
        clusterStart = r.distanceM;
        continue;
      }
      const prev = byUid.get(current[current.length - 1])!;
      const gap = r.distanceM - prev.distanceM;
      const headingDelta = Math.abs(shortestAngleDeltaDeg(r.headingDeg, prev.headingDeg));
      if (gap <= DENSE_ADJACENT_GAP_M && headingDelta <= DENSE_HEADING_TOLERANCE_DEG
        && r.distanceM - clusterStart <= DENSE_MAX_SPAN_M && current.length < DENSE_MAX_GROUP) {
        current.push(r.uid);
      } else {
        clusters.push(current);
        current = [r.uid];
        clusterStart = r.distanceM;
      }
    }
    if (current.length) clusters.push(current);

    // 2) 밀집 진입 조건: 덩어리 안에 「5명이 2m 이내」인 창이 있으면 밀집으로 본다.
    //    (넓은 행렬 10m 간격 5명이나 30명 4m 간격은 창이 없어 밀집이 아니다)
    const dense: string[][] = [];
    for (const cluster of clusters) {
      if (cluster.length < DENSE_MIN_RIDERS) continue;
      let window = false;
      for (let i = 0; i + DENSE_MIN_RIDERS <= cluster.length && !window; i++) {
        const slice = cluster.slice(i, i + DENSE_MIN_RIDERS);
        const distances = slice.map((uid) => byUid.get(uid)!.distanceM);
        if (Math.max(...distances) - Math.min(...distances) <= DENSE_ENTRY_SPAN_M) window = true;
      }
      if (!window) continue;
      // 11-29 감리 14: 진짜 신규 UID(첫 프레임)의 표시속도는 아직 **미확정**(0)이다.
      //   정지 0 으로 확정된 값이 아니므로 그룹 진입 speed spread 판정에서 제외한다.
      //   그 0 을 그대로 넣으면 기존 이동그룹(공통속도 5 m/s)이 「속도차 큼」으로 오판되어
      //   신규 모델이 미배정(legacy 자리) 상태로 한 프레임 먼저 그려진다.
      //   known(기존 멤버) 이 0/1 명이면 미확정 때문에 거부하지 않는다.
      const known = cluster.map((uid) => byUid.get(uid)!).filter((r) => !r.isNew);
      if (known.length >= 2) {
        const speeds = known.map((r) => r.displaySpeedMps);
        if (Math.max(...speeds) - Math.min(...speeds) > DENSE_SPEED_SPREAD_MPS) continue;
      }
      dense.push(cluster);
    }

    // 3) 기존 그룹과 매칭(같은 UID 집합이면 같은 그룹). 이탈자가 있어도 그룹은 이어받는다.
    const usedGroups = new Set<string>();
    const matched: { group: Group; uids: string[]; groupIsNew: boolean }[] = [];
    const orderedCandidates = dense
      .map((uids) => ({ uids, key: uids.slice().sort(compareUid).join("|") }))
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    for (const candidate of orderedCandidates) {
      let best: Group | null = null;
      let bestOverlap = 0;
      for (const group of this.groups.values()) {
        if (usedGroups.has(group.id)) continue;
        let overlap = 0;
        for (const uid of candidate.uids) if (group.members.has(uid)) overlap++;
        if (overlap > bestOverlap) { best = group; bestOverlap = overlap; }
      }
      if (best && bestOverlap >= Math.max(1, Math.ceil(candidate.uids.length / 2))) {
        usedGroups.add(best.id);
        matched.push({ group: best, uids: candidate.uids, groupIsNew: false });
      } else {
        const id = candidate.uids.slice().sort(compareUid)[0];
        const group: Group = { id, members: new Map(), createdAtS: this.elapsedS, lastDenseS: this.elapsedS, releasing: false, backward: 1, rowParams: new Map() };
        this.groups.set(id, group);
        usedGroups.add(id);
        matched.push({ group, uids: candidate.uids, groupIsNew: true });
      }
    }

    // 4) 줄(행) anchor 배정: 맨 앞 사람의 raw 거리 기준(frontRaw - row*2.5m).
    for (const { group, uids } of matched) {
      group.releasing = false;
      group.lastDenseS = this.elapsedS;
      const visible = uids.slice().sort((a, b) => byUid.get(a)!.distanceM - byUid.get(b)!.distanceM || compareUid(a, b));
      const frontRaw = byUid.get(visible[0])!.distanceM;
      // 보이는 사람: raw 거리 순으로 줄을 배정하고 줄 안에서는 UID 순으로 열을 준다.
      const perRow = new Map<number, string[]>();
      visible.forEach((uid, rank) => {
        const row = Math.floor(rank / DENSE_ROW_CAPACITY);
        const list = perRow.get(row) ?? [];
        list.push(uid);
        perRow.set(row, list);
      });
      const usedSlots = new Set<string>();
      for (const member of group.members.values()) usedSlots.add(`${member.row}:${member.column}`);
      for (const [row, list] of perRow) {
        const sorted = list.slice().sort(compareUid);
        sorted.forEach((uid, index) => {
          const member = group.members.get(uid);
          if (member) {
            // 기존 구성원은 자리를 유지한다(압축·재정렬 금지).
            usedSlots.add(`${member.row}:${member.column}`);
            return;
          }
          const column = index % DENSE_ROW_CAPACITY;
          const key = `${row}:${column}`;
          if (usedSlots.has(key)) return;
          usedSlots.add(key);
          group.members.set(uid, {
            uid, row, column, offsetM: 0, velocityMps: 0, targetM: 0,
            rawM: byUid.get(uid)!.distanceM, lastSeenS: this.elapsedS, initialized: byUid.get(uid)!.isNew,
          });
        });
      }
      // 남는 사람이 자리가 없으면 빈 자리를 찾는다(같은 열/같은 줄 중복 금지).
      for (const uid of visible) {
        if (group.members.has(uid)) continue;
        let placed = false;
        const maxRows = Math.ceil((group.members.size + 1) / DENSE_ROW_CAPACITY) + 1;
        for (let row = 0; row < maxRows && !placed; row++) {
          for (let column = 0; column < DENSE_ROW_CAPACITY; column++) {
            const key = `${row}:${column}`;
            if (usedSlots.has(key)) continue;
            usedSlots.add(key);
            group.members.set(uid, {
              uid, row, column, offsetM: 0, velocityMps: 0, targetM: 0,
              rawM: byUid.get(uid)!.distanceM, lastSeenS: this.elapsedS, initialized: byUid.get(uid)!.isNew,
            });
            placed = true;
            break;
          }
        }
      }
      // 구성원의 목표 보정 = 행 raw 매개변수 - 자신의 raw 거리(실제 표시목표거리 기준).
      //   11-29 감리: 그룹 맨 앞 raw 거리(frontRaw)를 기준점으로 쓴다. 기존 멤버를 옮기지 않기 위해
      //   기준점을 경로 안으로 당기지(clamp) 않는다. 대신 새 행은 가용공간 쪽(앞/뒤)으로 놓는다.
      const rows = [...new Set([...group.members.values()].map((m) => m.row))].sort((a, b) => a - b);
      const lateralByRow = new Map<number, number[]>();
      for (const member of group.members.values()) {
        const rider = byUid.get(member.uid);
        if (rider) member.rawM = rider.distanceM;
        // 새 멤버는 지정 열로 snap 한다. 기존 멤버는 실제 옆위치(스프링 결과)를 쓴다.
        const lateral = member.initialized
          ? DENSE_COLUMNS[member.column]
          : (rider?.lateralM ?? DENSE_COLUMNS[member.column]);
        const list = lateralByRow.get(member.row) ?? [];
        list.push(lateral);
        lateralByRow.set(member.row, list);
      }
      // 방향은 2번째 줄이 생기는 순간 한 번만 정한다(그룹 유지 중 뒤집지 않는다).
      if (group.rowParams.size === 0 && rows.length > 1) {
        group.backward = frontRaw - DENSE_ROW_STEP_M >= 0 ? 1 : -1;
      }
      let params: Map<number, number>;
      if (resolver) {
        params = resolver({ baseM: frontRaw, rows, lateralByRow, backward: group.backward, routeLengthM });
        if (params.size === 0) params.set(rows[0] ?? 0, frontRaw);
      } else {
        // 경로 해석기가 없는 순수 거리 공간 계약: 앞줄 = frontRaw, 다음 줄 = 앞줄 ± 2.5m.
        params = new Map<number, number>();
        for (const row of rows) {
          params.set(row, frontRaw - group.backward * denseRowOffsetM(row));
        }
      }
      group.rowParams = params;
      for (const member of group.members.values()) {
        const param = params.get(member.row) ?? frontRaw;
        member.targetM = clamp(param - member.rawM, -LONGITUDINAL_MAX_CORRECTION_M, LONGITUDINAL_MAX_CORRECTION_M);
      }
    }

    // 5) 해제: 밀집이 사라져도 자리 최소 유지 시간과 지속 해제 조건을 만족해야 풀린다.
    //    해제 중에도 구성원을 버리지 않는다(보정 상태를 0으로 되돌린 뒤 폐기).
    for (const [id, group] of [...this.groups]) {
      const denseFor = this.elapsedS - group.lastDenseS;
      const aged = this.elapsedS - group.createdAtS;
      if (!group.releasing && denseFor > DENSE_GROUP_RELEASE_S && aged >= DENSE_GROUP_HOLD_S) {
        group.releasing = true;
        for (const member of group.members.values()) member.targetM = 0;
      }
      if (group.releasing) {
        let settled = true;
        for (const member of group.members.values()) {
          if (Math.abs(member.offsetM) > 0.01 || Math.abs(member.velocityMps) > 0.05) { settled = false; break; }
        }
        if (settled) this.groups.delete(id);
      }
      // grace 만료 구성원은 자리를 반납한다(빈 자리가 영원히 사라지지 않게).
      for (const [uid, member] of [...group.members]) {
        if (!byUid.has(uid) && this.elapsedS - member.lastSeenS > DENSE_MEMBER_GRACE_S) {
          group.members.delete(uid);
        }
      }
    }

    // 6) 앞뒤 보정 이동: 제한 속도·가속도, 최초 생성만 즉시 초기화, 정지 중에는 멈춘다.
    const output = new Map<string, DenseFormationPose>();
    for (const rider of ordered) {
      let pose: DenseFormationPose | undefined;
      for (const group of this.groups.values()) {
        const member = group.members.get(rider.uid);
        if (!member) continue;
        member.lastSeenS = this.elapsedS;
        const target = member.targetM;
        const error = target - member.offsetM;
        const justInitialized = member.initialized;
        if (member.initialized) {
          // 최초 생성: 분리된 목표 위치로 초기화(최초 생성만 순간이동 허용).
          member.offsetM = target;
          member.velocityMps = 0;
          member.initialized = false;
        } else if (rider.displaySpeedMps > LONGITUDINAL_STOP_SPEED_MPS) {
          // 보정 속도는 원래 전진속도보다 작아야 한다(모델이 뒤로 가지 않게).
          const maxRate = Math.min(LONGITUDINAL_MAX_SPEED_MPS, Math.max(0, rider.displaySpeedMps - 0.05));
          const desired = clamp(error * 1.5, -maxRate, maxRate);
          const dv = LONGITUDINAL_MAX_ACCEL_MPS2 * dt;
          member.velocityMps += clamp(desired - member.velocityMps, -dv, dv);
          member.offsetM += member.velocityMps * dt;
          if ((error > 0 && member.offsetM > target) || (error < 0 && member.offsetM < target)) {
            member.offsetM = target;
            member.velocityMps = 0;
          }
          if (Math.abs(target - member.offsetM) < 0.01 && Math.abs(member.velocityMps) < 0.05) {
            member.offsetM = target;
            member.velocityMps = 0;
          }
        } else {
          member.velocityMps = 0; // 정지 중에는 자동 미끄러지지 않는다.
        }
        pose = {
          groupId: group.id,
          row: member.row,
          column: member.column,
          lateralM: DENSE_COLUMNS[member.column],
          longitudinalM: member.offsetM,
          longitudinalSpeedMps: member.velocityMps,
          targetLongitudinalM: target,
          initialized: justInitialized,
          releasing: group.releasing,
        };
      }
      if (!pose) {
        pose = {
          groupId: null, row: 0, column: 0, lateralM: null, longitudinalM: 0,
          longitudinalSpeedMps: 0, targetLongitudinalM: 0, initialized: false, releasing: false,
        };
      }
      output.set(rider.uid, pose);
    }
    return output;
  }

  reset(): void {
    this.groups.clear();
    this.elapsedS = 0;
  }
}

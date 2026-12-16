import { estimateCrankRpmFromSpeedKmh } from "../../sensor/crankRpm";
import { mulberry32 } from "./pacerPrng";

export type PacerId = "pacer-a" | "pacer-b";

export type PacerState = {
  id: PacerId;
  /** 나와의 경로 거리 차(앞 +, 뒤 −) */
  gapM: number;
  /** 페이서 자체 속도 조절분 — 페이서 속도 = `baseSpeedMps` + 이 값 */
  relVMps: number;
  /** 페이서가 보고 있는 내 속도(지연 반영). 내 속도가 바뀌어도 `PACER_SPEED_LAG_SEC` 뒤에야 따라온다 */
  baseSpeedMps: number;
  /** 지연 기준을 이 세계 나이(초)보다 앞으로 당기지 않는다(등장 시점) */
  lagFloorSec: number;
  targetGapM: number;
  retargetInSec: number;
  /** 차선 오프셋(오른쪽 +) */
  laneM: number;
  /** 크랭크 위상(렌더용, 연속값) */
  phaseRev: number;
  /** 세계 나이(주행 초)가 이 값에 닿으면 등장. 0 = 처음부터 */
  appearAtSec: number;
  /** 등장 전에는 움직이지도 그려지지도 않는다 */
  entered: boolean;
};

export type PacerWorld = {
  pacers: PacerState[];
  rng: () => number;
  /** 세계가 생긴 뒤 흐른 주행 초(일시정지 제외) */
  ageSec: number;
  /** 내 속도 기록(지연 반영용). t = ageSec */
  selfSpeedLog: { t: number; v: number }[];
};

export const PACER_MAX_GAP_M = 20;
export const PACER_SOFT_GAP_M = 18;
const PACER_MIN_TARGET_ABS_M = 4;
const PACER_RETARGET_SEC = [15, 40] as const;
const PACER_CROSS_PROB = 0.7;
/**
 * 목표 근처 감속 비례 이득. 실제 접근 속도는 제동 곡선(`pacerApproachSpeedMps`)이 함께 묶는다.
 * 비례 이득만 키우면 가속 상한 때문에 목표를 지나쳐 ±20 경계에 부딪힌다(Cursor 초안의 gain 2 가 그랬다).
 */
const PACER_GAIN_PER_SEC = 0.5;
/** 제동 곡선 여유 — 1 보다 작아야 상한 가속으로 목표 안에서 선다 */
const PACER_BRAKE_MARGIN = 0.9;
/** 상대속도 절대 상한. 실제 상한은 `pacerMaxRelVMps`. */
export const PACER_MAX_REL_V_MPS = 1.5;
const PACER_REL_V_FLOOR_MPS = 0.3;
const PACER_REL_V_SPEED_FACTOR = 0.2;
export const PACER_MAX_ACCEL_MPS2 = 0.4;
export const PACER_DT_MAX_SEC = 0.25;
/** 이 속도 미만이면 함께 선다 */
const PACER_STOP_SELF_MPS = 0.5;
/** 페달 위상을 멈추는 속도(km/h) — 동행 마커와 같은 문턱 */
const PACER_PHASE_HOLD_KMH = 0.38;

const PACER_LANE_M: Record<PacerId, number> = {
  "pacer-a": 1.2,
  "pacer-b": -1.2,
};

const PACER_INITIAL_GAP_M: Record<PacerId, number> = {
  "pacer-a": -8,
  "pacer-b": 6,
};

/**
 * 주행 시작과 동시에 둘이 함께 떠 있으면 어색하다(2026-10-08 Chief) — 5초 뒤 한 명, 10초 뒤 한 명.
 * 일시정지 시간은 세지 않는다.
 */
export const PACER_ENTRY_DELAY_SEC: Record<PacerId, number> = {
  "pacer-a": 5,
  "pacer-b": 10,
};

/**
 * 내 속도 변화가 페이서에 닿기까지의 지연(2026-12-16 Chief: 약 5초).
 * 급가속하면 페이서가 늦게 따라와 자연스럽게 추월당하고, 이후 목표 간격 제어가 다시 앞지른다.
 * 둘이 같은 순간 반응하지 않게 조금 어긋나게 둔다.
 */
export const PACER_SPEED_LAG_SEC: Record<PacerId, number> = {
  "pacer-a": 4.5,
  "pacer-b": 5.5,
};
const PACER_SPEED_LOG_KEEP_SEC = 7;

/** 등장 위치 — 뒤에서 따라붙어 들어온다(제자리에 툭 나타나지 않게) */
const PACER_ENTRY_GAP_M = -PACER_SOFT_GAP_M;

const PACER_IDS: readonly PacerId[] = ["pacer-a", "pacer-b"];

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

function uniform(rng: () => number, lo: number, hi: number): number {
  return lo + (hi - lo) * rng();
}

/** min(1.5, max(0.3, 0.2 × selfSpeed)) */
function pacerMaxRelVMps(selfSpeedMps: number): number {
  const speed = Number.isFinite(selfSpeedMps) ? Math.max(0, selfSpeedMps) : 0;
  return Math.min(
    PACER_MAX_REL_V_MPS,
    Math.max(PACER_REL_V_FLOOR_MPS, PACER_REL_V_SPEED_FACTOR * speed),
  );
}

/**
 * 목표까지 남은 거리 `remainM` 안에서 가속 상한으로 설 수 있는 최대 접근 속도.
 * v ≤ √(2·a·d). 이 곡선을 따르면 목표(≤ 18 m)를 넘지 않으므로 ±20 경계는 안전장치로만 남는다.
 */
function pacerApproachSpeedMps(remainM: number): number {
  return PACER_BRAKE_MARGIN * Math.sqrt(2 * PACER_MAX_ACCEL_MPS2 * Math.max(0, remainM));
}

function pickTarget(p: PacerState, rng: () => number, forceOpposite: boolean): void {
  const ahead = p.gapM >= 0;
  const cross = forceOpposite || rng() < PACER_CROSS_PROB;
  const positive = cross ? !ahead : ahead;
  const mag = uniform(rng, PACER_MIN_TARGET_ABS_M, PACER_SOFT_GAP_M);
  p.targetGapM = positive ? mag : -mag;
  p.retargetInSec = uniform(rng, PACER_RETARGET_SEC[0], PACER_RETARGET_SEC[1]);
}

/**
 * `staggerEntry` 가 참이면 `PACER_ENTRY_DELAY_SEC` 에 맞춰 차례로 뒤에서 등장한다.
 * 거짓(기본)이면 처음부터 초기 간격에 둘 다 있다(모션 단위 시험의 기준 상태).
 */
export function createPacerWorld(seed: number, opts?: { staggerEntry?: boolean }): PacerWorld {
  const rng = mulberry32(seed);
  const stagger = opts?.staggerEntry === true;
  const pacers = PACER_IDS.map((id): PacerState => ({
    id,
    gapM: PACER_INITIAL_GAP_M[id],
    relVMps: 0,
    baseSpeedMps: 0,
    lagFloorSec: 0,
    targetGapM: PACER_INITIAL_GAP_M[id],
    retargetInSec: uniform(rng, PACER_RETARGET_SEC[0], PACER_RETARGET_SEC[1]),
    laneM: PACER_LANE_M[id],
    phaseRev: 0,
    appearAtSec: stagger ? PACER_ENTRY_DELAY_SEC[id] : 0,
    entered: !stagger,
  }));
  return { pacers, rng, ageSec: 0, selfSpeedLog: [] };
}

/** `atSec` 시점의 내 속도(그 이전 마지막 기록). 기록이 없으면 `fallback` */
function loggedSelfSpeedAt(log: { t: number; v: number }[], atSec: number, fallback: number): number {
  let lo = 0;
  let hi = log.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (log[mid]!.t <= atSec) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found >= 0 ? log[found]!.v : (log[0]?.v ?? fallback);
}

/** 지금 그려야 하는 페이서 */
export function enteredPacers(world: PacerWorld): PacerState[] {
  return world.pacers.filter((p) => p.entered);
}

export function stepPacerWorld(
  world: PacerWorld,
  input: { dtSec: number; selfSpeedMps: number; status: "running" | "paused" },
): void {
  if (input.status === "paused") return;
  const rawDt = input.dtSec;
  const dt = Number.isFinite(rawDt) ? clamp(rawDt, 0, PACER_DT_MAX_SEC) : 0;
  const selfSpeed = Number.isFinite(input.selfSpeedMps) ? Math.max(0, input.selfSpeedMps) : 0;
  const stopped = selfSpeed < PACER_STOP_SELF_MPS;
  const maxRel = pacerMaxRelVMps(selfSpeed);
  world.ageSec += dt;
  const log = world.selfSpeedLog;
  log.push({ t: world.ageSec, v: selfSpeed });
  let drop = 0;
  while (drop < log.length - 1 && log[drop]!.t < world.ageSec - PACER_SPEED_LOG_KEEP_SEC) drop += 1;
  if (drop > 0) log.splice(0, drop);

  for (const p of world.pacers) {
    if (!p.entered) {
      if (world.ageSec < p.appearAtSec) continue;
      // 뒤에서 들어와 원래 자리(초기 간격)로 따라붙는다. 제동 곡선이 넘침을 막는다.
      p.entered = true;
      p.gapM = PACER_ENTRY_GAP_M;
      p.relVMps = 0;
      p.lagFloorSec = world.ageSec;
      p.targetGapM = PACER_INITIAL_GAP_M[p.id];
      p.retargetInSec = uniform(world.rng, PACER_RETARGET_SEC[0], PACER_RETARGET_SEC[1]);
    }
    p.retargetInSec -= dt;
    if (p.retargetInSec <= 0) pickTarget(p, world.rng, false);

    // 내가 서면 함께 선다(지연 없음). 달리는 동안은 지연된 내 속도를 기준으로 삼는다.
    p.baseSpeedMps = stopped
      ? selfSpeed
      : loggedSelfSpeedAt(log, Math.max(world.ageSec - PACER_SPEED_LAG_SEC[p.id], p.lagFloorSec), selfSpeed);

    const desired = stopped
      ? 0
      : (() => {
          const err = p.targetGapM - p.gapM;
          const mag = Math.min(maxRel, PACER_GAIN_PER_SEC * Math.abs(err), pacerApproachSpeedMps(Math.abs(err)));
          return Math.sign(err) * mag;
        })();

    if (stopped) {
      // 가속 상한으로 감속하면 상대속도 1.5 m/s 가 수 미터를 더 밀고 간다.
      // 정지 구간 간격 변화 < 1 m 와 「함께 선다」를 같이 지키려고 즉시 0 으로 둔다.
      p.relVMps = 0;
    } else {
      const maxDelta = PACER_MAX_ACCEL_MPS2 * dt;
      p.relVMps += clamp(desired - p.relVMps, -maxDelta, maxDelta);
      if (p.relVMps < -p.baseSpeedMps) p.relVMps = -p.baseSpeedMps;
    }

    p.gapM += (p.baseSpeedMps + p.relVMps - selfSpeed) * dt;
    // 안전장치 — 제동 곡선이 지켜지면 닿지 않는다(U8 이 경계 상태를 직접 넣어 시험).
    if (p.gapM > PACER_MAX_GAP_M || p.gapM < -PACER_MAX_GAP_M) {
      p.gapM = clamp(p.gapM, -PACER_MAX_GAP_M, PACER_MAX_GAP_M);
      p.relVMps = 0;
      // 지연 때문에 경계에 붙어 있는 동안 매 프레임 목표를 다시 뽑지 않는다
      if (Math.sign(p.targetGapM) === Math.sign(p.gapM)) pickTarget(p, world.rng, true);
    }

    const speedKmh = pacerSpeedMps(selfSpeed, p) * 3.6;
    if (speedKmh > PACER_PHASE_HOLD_KMH) {
      const rpm = estimateCrankRpmFromSpeedKmh(speedKmh);
      p.phaseRev += (rpm / 60) * dt;
    }
  }
}

export function resolvePacerDistM(selfDistM: number, gapM: number, routeLenM: number): number {
  const hi = Number.isFinite(routeLenM) ? Math.max(0, routeLenM) : 0;
  const raw = (Number.isFinite(selfDistM) ? selfDistM : 0) + (Number.isFinite(gapM) ? gapM : 0);
  return clamp(raw, 0, hi);
}

/** 페이서 실제 속도. `selfSpeedMps` 는 지연 기준이 아직 없을 때(등장 전)만 쓴다. */
export function pacerSpeedMps(selfSpeedMps: number, p: PacerState): number {
  const self = Number.isFinite(selfSpeedMps) ? selfSpeedMps : 0;
  const base = p.entered ? p.baseSpeedMps : self;
  return Math.max(0, base + p.relVMps);
}

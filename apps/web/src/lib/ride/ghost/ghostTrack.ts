/**
 * 고스트(지난번의 나) — 순수 계산.
 *
 * 주행마다 경로 위치 `GHOST_TRACK_STEP_M` 마다 「몇 초째였나」(일시정지 제외)를 남긴다.
 * 다음에 같은 경로를 달리면 그 기록이 같은 주행 시간에 있던 자리를 고스트로 보여 준다.
 * 경로 위치는 `virtualDistanceMeters`(이어 달리기 offset 포함 누적) 축이다.
 */

const GHOST_TRACK_STEP_M = 50;
/** 200 km — 문서 크기 상한(숫자 4000개 ≈ 수십 KB) */
const GHOST_TRACK_MAX_POINTS = 4000;
/** 같은 경로라도 길이가 이만큼 넘게 다르면(경로 수정) 고스트로 쓰지 않는다 */
const GHOST_ROUTE_LENGTH_TOLERANCE = 0.02;
/** 이 차이 안이면 「같아요」 */
const GHOST_TIE_SEC = 1;

export type GhostTrack = {
  v: 1;
  stepM: number;
  /** secs[0] 의 경로 위치(m) */
  startM: number;
  /** secs[i] = startM + i·stepM 지점을 지난 주행 초(일시정지 제외, 0.1초 단위). secs[0] = 0 */
  secs: number[];
};

export type GhostTrackRecorder = {
  startM: number;
  secs: number[];
  lastMs: number;
  lastM: number;
};

export function createGhostTrackRecorder(startM: number): GhostTrackRecorder {
  const start = Number.isFinite(startM) && startM > 0 ? startM : 0;
  return { startM: start, secs: [0], lastMs: 0, lastM: start };
}

/** 주행 한 걸음마다 부른다. 50 m 눈금을 지난 시각을 선형 보간으로 남긴다. */
export function noteGhostTrack(rec: GhostTrackRecorder, accumulatedMs: number, meters: number): void {
  if (!Number.isFinite(accumulatedMs) || !Number.isFinite(meters)) return;
  if (meters <= rec.lastM || accumulatedMs < rec.lastMs) {
    rec.lastMs = Math.max(rec.lastMs, accumulatedMs);
    return;
  }
  while (rec.secs.length < GHOST_TRACK_MAX_POINTS) {
    const mark = rec.startM + rec.secs.length * GHOST_TRACK_STEP_M;
    if (meters < mark) break;
    const t = (mark - rec.lastM) / (meters - rec.lastM);
    const ms = rec.lastMs + (accumulatedMs - rec.lastMs) * Math.max(0, Math.min(1, t));
    const prev = rec.secs[rec.secs.length - 1] ?? 0;
    rec.secs.push(Math.max(prev, Math.round(ms / 100) / 10));
  }
  rec.lastMs = accumulatedMs;
  rec.lastM = meters;
}

/** 두 눈금 이상(≥ 50 m) 남았을 때만 기록으로 친다 */
export function finishGhostTrack(rec: GhostTrackRecorder): GhostTrack | null {
  if (rec.secs.length < 2) return null;
  return { v: 1, stepM: GHOST_TRACK_STEP_M, startM: rec.startM, secs: rec.secs.slice() };
}

export function parseGhostTrack(raw: unknown): GhostTrack | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1) return null;
  const stepM = Number(r.stepM);
  const startM = Number(r.startM);
  if (!Number.isFinite(stepM) || stepM <= 0 || !Number.isFinite(startM) || startM < 0) return null;
  if (!Array.isArray(r.secs) || r.secs.length < 2 || r.secs.length > GHOST_TRACK_MAX_POINTS) return null;
  const secs: number[] = [];
  let prev = -Infinity;
  for (const v of r.secs) {
    const n = typeof v === "number" ? v : Number.NaN;
    if (!Number.isFinite(n) || n < 0 || n < prev) return null;
    secs.push(n);
    prev = n;
  }
  return { v: 1, stepM, startM, secs };
}

export function ghostTrackEndM(track: GhostTrack): number {
  return track.startM + (track.secs.length - 1) * track.stepM;
}

/** 경로 위치 → 그 기록에서 지난 초. 기록 범위 밖이면 null */
export function ghostSecAtMeters(track: GhostTrack, meters: number): number | null {
  if (!Number.isFinite(meters)) return null;
  const endM = ghostTrackEndM(track);
  if (meters < track.startM - 1e-6 || meters > endM + 1e-6) return null;
  const f = Math.max(0, Math.min(track.secs.length - 1, (meters - track.startM) / track.stepM));
  const i = Math.min(track.secs.length - 2, Math.floor(f));
  const a = track.secs[i]!;
  const b = track.secs[i + 1]!;
  return a + (b - a) * (f - i);
}

/** 기록에서 지난 초 → 경로 위치. 끝을 지나면 끝 지점에 멈춘다 */
export function ghostMetersAtSec(track: GhostTrack, sec: number): number {
  const secs = track.secs;
  if (!Number.isFinite(sec) || sec <= 0) return track.startM;
  const last = secs.length - 1;
  if (sec >= secs[last]!) return ghostTrackEndM(track);
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (secs[mid]! <= sec) lo = mid;
    else hi = mid;
  }
  const a = secs[lo]!;
  const b = secs[hi]!;
  const t = b > a ? (sec - a) / (b - a) : 1;
  return track.startM + (lo + t) * track.stepM;
}

/** 그 기록의 `sec` 무렵 속도(m/s) — 페달 위상용. 끝났으면 0 */
export function ghostSpeedMpsAtSec(track: GhostTrack, sec: number): number {
  const secs = track.secs;
  if (!Number.isFinite(sec) || sec >= secs[secs.length - 1]!) return 0;
  let i = 0;
  while (i < secs.length - 2 && secs[i + 1]! <= sec) i += 1;
  const dt = secs[i + 1]! - secs[i]!;
  return dt > 0 ? track.stepM / dt : 0;
}

/** 이번 주행에 쓸 고스트 — 내 출발 지점을 그 기록의 같은 지점에 맞춘다 */
export type GhostRun = {
  track: GhostTrack;
  /** 내 출발 지점을 지난 그 기록의 초 */
  offsetSec: number;
  startM: number;
};

export function alignGhostRun(track: GhostTrack, myStartM: number): GhostRun | null {
  const start = Number.isFinite(myStartM) && myStartM > 0 ? myStartM : 0;
  const offsetSec = ghostSecAtMeters(track, start);
  // 출발 지점이 기록 끝이면 따라갈 것이 없다
  if (offsetSec == null || ghostTrackEndM(track) - start < track.stepM) return null;
  return { track, offsetSec, startM: start };
}

/** 내 주행 초 → 고스트 경로 위치 */
export function ghostMetersForRun(run: GhostRun, mySec: number): number {
  return ghostMetersAtSec(run.track, run.offsetSec + Math.max(0, mySec));
}

export type GhostGap = {
  /** 고스트 − 나(m). 앞 + */
  gapM: number;
  /** 같은 지점을 지난 시각 차(내가 늦으면 +). 그 지점이 기록 밖이면 null */
  deltaSec: number;
  ghostM: number;
};

export function ghostGapForRun(run: GhostRun, mySec: number, myM: number): GhostGap | null {
  if (!Number.isFinite(mySec) || !Number.isFinite(myM)) return null;
  const ghostSecHere = ghostSecAtMeters(run.track, myM);
  if (ghostSecHere == null) return null;
  const ghostM = ghostMetersForRun(run, mySec);
  return { gapM: ghostM - myM, deltaSec: mySec - (ghostSecHere - run.offsetSec), ghostM };
}

export type GhostChipView = {
  tone: "behind" | "ahead" | "tie";
  text: string;
  distance: string;
};

function formatGhostDelta(sec: number): string {
  const s = Math.round(Math.abs(sec));
  if (s < 60) return `${s}초`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r === 0 ? `${m}분` : `${m}분 ${r}초`;
}

function formatGhostDistance(m: number): string {
  const a = Math.abs(m);
  return a >= 1000 ? `${(a / 1000).toFixed(1)} km` : `${Math.round(a)} m`;
}

/** 「지난번보다 8초 늦어요 · 앞 31 m」 — 늦으면 분홍, 빠르면 파랑 */
export function ghostChipView(gap: GhostGap): GhostChipView {
  const distance = `${gap.gapM >= 0 ? "앞" : "뒤"} ${formatGhostDistance(gap.gapM)}`;
  if (Math.abs(gap.deltaSec) < GHOST_TIE_SEC) return { tone: "tie", text: "지난번과 같아요", distance };
  return gap.deltaSec > 0
    ? { tone: "behind", text: `지난번보다 ${formatGhostDelta(gap.deltaSec)} 늦어요`, distance }
    : { tone: "ahead", text: `지난번보다 ${formatGhostDelta(gap.deltaSec)} 빨라요`, distance };
}

/** 같은 경로 판정 키 — 저장 경로 우선, 없으면 공개 코스 */
export function rideGhostKey(savedRouteId: string | null | undefined, publicationId: string | null | undefined): string | null {
  const r = typeof savedRouteId === "string" ? savedRouteId.trim() : "";
  if (r) return `r:${r}`;
  const p = typeof publicationId === "string" ? publicationId.trim() : "";
  return p ? `p:${p}` : null;
}

export function ghostRouteLengthMatches(a: number, b: number): boolean {
  if (!(a > 0) || !(b > 0)) return false;
  return Math.abs(a - b) / Math.max(a, b) <= GHOST_ROUTE_LENGTH_TOLERANCE;
}

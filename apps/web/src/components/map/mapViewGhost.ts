import type { LineStringGeometry } from "../../lib/geo/geo";
import { offsetLngLatLateral, smoothedCurveHeadingAtRouteDistanceMeters, smoothedRoutePoint } from "../../lib/geo/geo";
import { RIDER_CURVE_HALF_SPAN_M } from "../../lib/rider/riderTurn";
import { estimateCrankRpmFromSpeedKmh } from "../../lib/sensor/crankRpm";
import { ghostMetersForRun, ghostSpeedMpsAtSec, type GhostRun } from "../../lib/ride/ghost/ghostTrack";
import { GHOST_MARKER_ID, type PeerDomGJFeature } from "./riderDomMarkers";

/** 내가 이만큼 넘게 앞서면 고스트는 카메라 쪽(뒤)이라 그리지 않는다 — 칩·동그라미로만 */
const GHOST_HIDE_BEHIND_M = 1.5;
const GHOST_PHASE_HOLD_KMH = 0.38;
/** 같은 줄이면 바로 앞 고스트가 내 라이더에 가린다 — 왼쪽으로 비켜 달린다(시안, 오른쪽 +) */
const GHOST_LANE_M = -1.4;

export type GhostFrameState = { phaseRev: number };

/**
 * 고스트 한 프레임 — 주행 시계(일시정지 제외)로 그 기록의 같은 시간 자리.
 * 기록이 끝났거나 내가 앞서 있으면 null.
 */
export function buildGhostFrameFeature(input: {
  run: GhostRun;
  clockSec: number;
  selfDistM: number;
  geometry: LineStringGeometry;
  routeLenM: number;
  dtSec: number;
  running: boolean;
  state: GhostFrameState;
}): PeerDomGJFeature | null {
  const { run, clockSec, selfDistM, geometry, routeLenM, state } = input;
  const ghostSec = run.offsetSec + Math.max(0, clockSec);
  const lastSec = run.track.secs[run.track.secs.length - 1]!;
  if (ghostSec >= lastSec) return null;
  const along = Math.min(routeLenM, ghostMetersForRun(run, clockSec));
  if (along < selfDistM - GHOST_HIDE_BEHIND_M) return null;
  const at = smoothedRoutePoint(geometry, along, RIDER_CURVE_HALF_SPAN_M, routeLenM);
  if (!at) return null;
  const hdg = smoothedCurveHeadingAtRouteDistanceMeters(geometry, along, RIDER_CURVE_HALF_SPAN_M, routeLenM) ?? 0;
  const speedMps = input.running ? ghostSpeedMpsAtSec(run.track, ghostSec) : 0;
  const speedKmh = speedMps * 3.6;
  if (speedKmh > GHOST_PHASE_HOLD_KMH) {
    state.phaseRev += (estimateCrankRpmFromSpeedKmh(speedKmh) / 60) * Math.max(0, input.dtSec);
  }
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates: offsetLngLatLateral(at, hdg, GHOST_LANE_M) },
    properties: { id: GHOST_MARKER_ID, label: "지난번", phaseRev: state.phaseRev, hdg, speedMps, pathDistM: along },
  };
}

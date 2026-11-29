import type { RiderGlbModelSpec } from "../riderPrototype/iso2dMarker";

function sameSpec(a: RiderGlbModelSpec, b: RiderGlbModelSpec): boolean {
  return a.id === b.id && a.kind === b.kind && a.ridePosture === b.ridePosture &&
    Math.abs(a.lngLat[0] - b.lngLat[0]) < 1e-10 &&
    Math.abs(a.lngLat[1] - b.lngLat[1]) < 1e-10 &&
    Math.abs(a.bearingDeg - b.bearingDeg) < 1e-4 &&
    Math.abs((a.phaseRev ?? 0) - (b.phaseRev ?? 0)) < 1e-6 &&
    Math.abs((a.leanDeg ?? 0) - (b.leanDeg ?? 0)) < 1e-4 &&
    Math.abs((a.speedMps ?? 0) - (b.speedMps ?? 0)) < 1e-4;
}

/** 정지 후 흔들림(300ms hold + 400ms 감쇠)과 600ms 자세 전환이 가라앉을 여유. */
export const RIDER_REPAINT_SETTLE_MS = 2500;

export class RiderRepaintGate {
  private baseline: readonly RiderGlbModelSpec[] = [];
  private settleUntil = Number.NEGATIVE_INFINITY;
  private wasAnimating = false;

  needsRepaint(specs: readonly RiderGlbModelSpec[], now: number, animating: boolean): boolean {
    const changed = specs.length !== this.baseline.length ||
      specs.some((spec, i) => !sameSpec(spec, this.baseline[i]));
    if (changed) {
      // 마지막 유의미한 변화와 비교한다. 작은 이동이 누적되어도 버리지 않는다.
      this.baseline = specs.map((spec) => ({ ...spec, lngLat: [...spec.lngLat] }));
      this.settleUntil = now + RIDER_REPAINT_SETTLE_MS;
    }
    const animationEnded = this.wasAnimating && !animating;
    this.wasAnimating = animating;
    return changed || animating || animationEnded || (specs.length > 0 && now < this.settleUntil);
  }
}

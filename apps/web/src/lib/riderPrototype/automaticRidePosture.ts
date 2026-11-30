import type { CalorieIntensityId } from "../ride/caloriesEstimate";
import type { RiderRidePosture } from "./riderRidePosture";

const TUNING: Record<CalorieIntensityId, { sprintFactor: number; aeroIncrease: number }> = {
  "very-light": { sprintFactor: 0.8, aeroIncrease: 0.1 },
  light: { sprintFactor: 0.9, aeroIncrease: 0.125 },
  moderate: { sprintFactor: 1, aeroIncrease: 0.15 },
  hard: { sprintFactor: 1.1, aeroIncrease: 0.175 },
  "very-hard": { sprintFactor: 1.2, aeroIncrease: 0.2 },
};

export const RIDE_POSTURE_SAMPLE_MS = 500;
const TREND_MS = 3000;
const MAX_SAMPLE_GAP_MS = 1250;
const BASELINE_MS = 25_000;
const BASELINE_ADAPT_MS = 120_000;
const SPRINT_ENTER_MS = 1500;
const SPRINT_MIN_MS = 4000;
const SPRINT_EXIT_MS = 2500;
const SPRINT_COOLDOWN_MS = 3000;
const AERO_ENTER_MS = 5000;
const AERO_EXIT_MS = 4000;
const AERO_HYSTERESIS_KMH = 1.5;
const STABLE_SPEED_SPAN_KMH = 1;
const STABLE_CADENCE_SPAN_RPM = 4;
const CADENCE_RISE_RPM = 4;

type Effort = { rpm: number; speedKmh: number };
type Sample = Effort & { at: number };

function median(values: number[]): number {
  values.sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
}

function heldSince(condition: boolean, since: number | null, now: number): number | null {
  return condition ? since ?? now : null;
}

function heldFor(since: number | null, now: number, durationMs: number): boolean {
  return since != null && now - since >= durationMs;
}

/** 주행 한 회의 케이던스와 적용 가상 속도로 본인 라이더 자세만 고른다. */
export class AutomaticRidePosture {
  private readonly tuning: (typeof TUNING)[CalorieIntensityId];
  private readonly speedLimitKmh: number;
  private readonly recent: Sample[] = [];
  private readonly learning: Effort[] = [];
  private learnedMs = 0;
  private baseline: Effort | null = null;
  private posture: RiderRidePosture = "Ride_Hoods";
  private sprintAt = -Infinity;
  private sprintReadyAt = -Infinity;
  private sprintCandidateAt: number | null = null;
  private sprintExitAt: number | null = null;
  private aeroCandidateAt: number | null = null;
  private aeroExitAt: number | null = null;
  private zeroAt: number | null = null;

  constructor(fitness: CalorieIntensityId | null, speedLimitKmh: number) {
    this.tuning = TUNING[fitness ?? "moderate"];
    this.speedLimitKmh = speedLimitKmh;
  }

  /** 일시정지·단절에서는 최근 판정만 비우고, 같은 주행의 개인 기준은 유지한다. */
  suspend(): RiderRidePosture {
    this.recent.length = 0;
    this.posture = "Ride_Hoods";
    this.sprintCandidateAt = this.sprintExitAt = this.aeroCandidateAt = this.aeroExitAt = this.zeroAt = null;
    return this.posture;
  }

  sample(at: number, rpm: number | null, speedKmh: number): RiderRidePosture {
    if (rpm == null || !Number.isFinite(rpm) || !Number.isFinite(speedKmh)) return this.suspend();
    if (rpm <= 0) {
      this.zeroAt ??= at;
      return heldFor(this.zeroAt, at, RIDE_POSTURE_SAMPLE_MS) ? this.suspend() : this.posture;
    }
    if (this.zeroAt != null) {
      this.zeroAt = null;
      this.sprintCandidateAt = this.sprintExitAt = this.aeroCandidateAt = this.aeroExitAt = null;
    }
    const previous = this.recent.at(-1);
    const elapsedMs = previous ? at - previous.at : 0;
    if (previous && elapsedMs <= 0) return this.posture;
    if (elapsedMs > MAX_SAMPLE_GAP_MS) this.suspend();
    this.recent.push({ rpm, speedKmh, at });
    while (this.recent.length > 1 && this.recent[1].at <= at - TREND_MS) this.recent.shift();
    const trend = this.recent[0];
    const hasTrend = at - trend.at >= TREND_MS;
    const rising = hasTrend && rpm - trend.rpm >= CADENCE_RISE_RPM;
    const speeds = this.recent.map((sample) => sample.speedKmh);
    const speedStable = hasTrend && Math.max(...speeds) - Math.min(...speeds) <= STABLE_SPEED_SPAN_KMH;
    const cadence = this.recent.map((sample) => sample.rpm);
    const stable = speedStable && Math.max(...cadence) - Math.min(...cadence) <= STABLE_CADENCE_SPAN_RPM && speedKmh > 0;

    const baseline = this.baseline;
    if (!baseline) {
      if (stable) this.learn({ rpm, speedKmh }, elapsedMs);
      return this.posture;
    }

    const sprintDelta = Math.max(12, baseline.rpm * 0.25) * this.tuning.sprintFactor;
    const sprintThreshold = baseline.rpm + sprintDelta;
    const targetAeroSpeed = baseline.speedKmh * (1 + this.tuning.aeroIncrease);
    const aeroThreshold = Math.min(this.speedLimitKmh, targetAeroSpeed);
    const aeroAvailable = targetAeroSpeed <= this.speedLimitKmh || aeroThreshold - baseline.speedKmh >= AERO_HYSTERESIS_KMH;
    const cruising = aeroAvailable && speedKmh >= aeroThreshold - 0.05 && speedStable;
    this.aeroCandidateAt = heldSince(cruising, this.aeroCandidateAt, at);

    if (this.posture === "Ride_Sprint") {
      this.sprintExitAt = heldSince(!rising || rpm <= baseline.rpm + sprintDelta / 2, this.sprintExitAt, at);
      if (at - this.sprintAt < SPRINT_MIN_MS || !heldFor(this.sprintExitAt, at, SPRINT_EXIT_MS)) return this.posture;
      this.sprintReadyAt = at + SPRINT_COOLDOWN_MS;
      this.posture = "Ride_Hoods";
    }

    this.sprintCandidateAt = heldSince(at >= this.sprintReadyAt && rising && rpm > sprintThreshold, this.sprintCandidateAt, at);
    if (heldFor(this.sprintCandidateAt, at, SPRINT_ENTER_MS)) {
      this.sprintAt = at;
      this.sprintCandidateAt = this.sprintExitAt = this.aeroExitAt = null;
      return (this.posture = "Ride_Sprint");
    }
    if (this.posture === "Ride_Aero") {
      const hysteresis = Math.min(AERO_HYSTERESIS_KMH, (aeroThreshold - baseline.speedKmh) * 0.75);
      this.aeroExitAt = heldSince(speedKmh <= aeroThreshold - hysteresis, this.aeroExitAt, at);
      if (!heldFor(this.aeroExitAt, at, AERO_EXIT_MS)) return this.posture;
      this.aeroExitAt = null;
      this.posture = "Ride_Hoods";
    }
    if (heldFor(this.aeroCandidateAt, at, AERO_ENTER_MS)) return (this.posture = "Ride_Aero");

    if (stable && rpm <= baseline.rpm + sprintDelta / 2 && (!aeroAvailable || speedKmh < aeroThreshold - 0.05)) {
      const weight = elapsedMs / BASELINE_ADAPT_MS;
      baseline.rpm += (rpm - baseline.rpm) * weight;
      baseline.speedKmh += (speedKmh - baseline.speedKmh) * weight;
    }
    return this.posture;
  }

  private learn(effort: Effort, elapsedMs: number): void {
    this.learning.push(effort);
    this.learnedMs += elapsedMs;
    if (this.learnedMs < BASELINE_MS) return;
    this.baseline = {
      rpm: median(this.learning.map((sample) => sample.rpm)),
      speedKmh: median(this.learning.map((sample) => sample.speedKmh)),
    };
    this.learning.length = 0;
  }
}

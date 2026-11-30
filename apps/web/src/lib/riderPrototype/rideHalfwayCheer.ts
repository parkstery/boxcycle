const MIN_ROUTE_DISTANCE_M = 5_000;
// Leave time for an existing greeting and the Hoods transition near the gate.
const START_WINDOW_MS = 4_000;

export class HalfwayCheer {
  private startMs: number | null = null;
  private endMs: number;

  constructor(crossedAtMs: number) {
    this.endMs = crossedAtMs + START_WINDOW_MS;
  }

  isActive(nowMs: number): boolean {
    return nowMs < this.endMs;
  }

  sample(nowMs: number, hoodsReady: boolean, durationSec: number): number | null {
    if (!hoodsReady || !this.isActive(nowMs)) return null;
    if (this.startMs === null) {
      this.startMs = nowMs;
      this.endMs = nowMs + durationSec * 1_000;
    }
    return (nowMs - this.startMs) / 1_000;
  }

  cancel(): void {
    this.endMs = Number.NEGATIVE_INFINITY;
  }

  interruptPlayback(): void {
    if (this.startMs !== null) this.cancel();
  }
}

export class RideHalfwayCheer {
  private handled = false;
  private cheer: HalfwayCheer | undefined;

  update(
    status: "idle" | "running" | "paused",
    routeDistanceM: number | undefined,
    startOffsetM: number,
    distanceM: number,
    nowMs: number,
  ): void {
    if (status !== "running") {
      this.cheer?.cancel();
      this.cheer = undefined;
    }
    if (status === "idle") {
      this.handled = false;
      return;
    }
    if (this.handled || routeDistanceM == null || !Number.isFinite(routeDistanceM) || routeDistanceM < MIN_ROUTE_DISTANCE_M) return;
    const halfM = routeDistanceM / 2;
    if (startOffsetM >= halfM) {
      this.handled = true;
    } else if (distanceM >= halfM) {
      this.handled = true;
      if (status === "running") this.cheer = new HalfwayCheer(nowMs);
    }
  }

  read(nowMs: number): HalfwayCheer | undefined {
    return this.cheer?.isActive(nowMs) ? this.cheer : undefined;
  }
}

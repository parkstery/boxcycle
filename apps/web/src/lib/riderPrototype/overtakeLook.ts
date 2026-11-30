import type { OvertakeFrame } from "./overtakeThumbsRuntime";

const MIN_SELF_SPEED_MPS = 15 / 3.6;
const MIN_SPEED_RATIO = 1.2;
const MIN_BEHIND_M = 3;
const MAX_BEHIND_M = 7;
const APPROACH_MS = 500;
const REARM_M = 12;
const REARM_MS = 10_000;

type GapSample = { atMs: number; gapM: number };
type Side = "left" | "right";

export class OvertakeLookDetector {
  private readonly approaching = new Map<string, GapSample[]>();
  private readonly lastNearMs = new Map<string, number>();
  private lastFrameMs: number | undefined;

  suspend(): void {
    this.approaching.clear();
    this.lastFrameMs = undefined;
  }

  update(frame: OvertakeFrame, sideOfPeer: (id: string) => Side | null): Side | null {
    const { nowMs, selfDistanceM, selfSpeedMps, selfHeadingDeg, peers } = frame;
    if (peers.length === 0 && this.lastNearMs.size === 0) {
      this.suspend();
      return null;
    }
    if (this.lastFrameMs != null && nowMs - this.lastFrameMs > APPROACH_MS) this.suspend();
    this.lastFrameMs = nowMs;
    const observed = new Set<string>();
    const ready: { id: string; side: Side; gapM: number }[] = [];
    for (const peer of peers) {
      const headingDelta = ((peer.headingDeg - selfHeadingDeg + 540) % 360) - 180;
      const gapM = selfDistanceM - peer.distanceM;
      if (!peer.fresh || !Number.isFinite(gapM) || !(Math.abs(headingDelta) < 45)) continue;
      if (this.lastNearMs.has(peer.id)) {
        if (Math.abs(gapM) <= REARM_M) this.lastNearMs.set(peer.id, nowMs);
        continue;
      }
      const peerSpeedMps = peer.source?.sourceSpeedMps ?? peer.speedMps;
      if (!(selfSpeedMps >= MIN_SELF_SPEED_MPS && Number.isFinite(peerSpeedMps) && peerSpeedMps >= selfSpeedMps * MIN_SPEED_RATIO)
        || gapM < MIN_BEHIND_M || gapM > MAX_BEHIND_M) continue;
      observed.add(peer.id);
      let samples = this.approaching.get(peer.id);
      const previous = samples?.at(-1);
      // Ignore small display corrections while the actual gap is closing.
      if (!samples || (previous && gapM > previous.gapM + 0.1)) {
        samples = [];
        this.approaching.set(peer.id, samples);
      }
      samples.push({ atMs: nowMs, gapM });
      const windowStartMs = nowMs - APPROACH_MS;
      while (samples.length > 1 && samples[1].atMs <= windowStartMs) samples.shift();
      if (samples[0].atMs > windowStartMs || samples[0].gapM - gapM < 0.3) continue;
      const side = sideOfPeer(peer.id);
      if (side) ready.push({ id: peer.id, side, gapM });
    }
    for (const id of this.approaching.keys()) if (!observed.has(id)) this.approaching.delete(id);
    for (const [id, lastNear] of this.lastNearMs) if (nowMs - lastNear >= REARM_MS) this.lastNearMs.delete(id);
    let nearest: (typeof ready)[number] | undefined;
    for (const candidate of ready) {
      this.lastNearMs.set(candidate.id, nowMs);
      this.approaching.delete(candidate.id);
      if (!nearest || candidate.gapM < nearest.gapM || (candidate.gapM === nearest.gapM && candidate.id < nearest.id)) {
        nearest = candidate;
      }
    }
    return nearest?.side ?? null;
  }
}

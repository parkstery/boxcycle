import { sanitizeTrailId } from "../../lib/trail/repo/firestoreTrail";
import type { TrailInstance } from "../../lib/trail/repo/firestoreTrailInstance";
import { compareOpenTrailsForListing, isActiveOpenTrailListing } from "../../lib/trail/repo/firestoreOpenTrailListings";
import { TRAIL_LABEL } from "../../lib/terms/productTerms";
import { formatTrailDisplayNumber } from "../../lib/trail/trailDisplayNumber";

/**
 * 지금 달리는 공개 Trail. 대기 중 이미 입장한 Trail은 합류 목록에서 뺀다.
 */
export function listOpenTrailsForDisplay(
  openTrails: TrailInstance[],
  activeTrailId: string,
  rideSessionActive: boolean,
): TrailInstance[] {
  const active = sanitizeTrailId(activeTrailId);
  return openTrails
    .filter((t) => (rideSessionActive || t.id !== active) &&
      t.status === "open" && t.visibility === "open" && isActiveOpenTrailListing(t))
    .sort(compareOpenTrailsForListing);
}

export function trailDisplayName(t: TrailInstance): string {
  const region = t.regionLabel?.trim();
  return region || `${TRAIL_LABEL} ${formatTrailDisplayNumber(t.displayNumber)}`;
}

export function trailKmLabel(t: TrailInstance): string | null {
  if (t.distanceKm == null || !Number.isFinite(t.distanceKm)) return null;
  return `${t.distanceKm.toFixed(1)}`;
}

export function trailRiderCount(t: TrailInstance): number | null {
  return t.liveRiderCount != null && Number.isFinite(t.liveRiderCount) ? t.liveRiderCount : null;
}

export function trailRowLabel(t: TrailInstance): string {
  const parts: string[] = [trailDisplayName(t)];
  if (t.regionLabel?.trim()) parts.push(`${TRAIL_LABEL} ${formatTrailDisplayNumber(t.displayNumber)}`);
  const km = trailKmLabel(t);
  if (km) parts.push(`${km} km`);
  const riders = trailRiderCount(t);
  if (riders != null) parts.push(`주행 중 ${riders}명`);
  parts.push(t.visibility === "private" ? "비공개" : "공개");
  return parts.join(", ");
}

export { shortTrailPlace } from "../../lib/trail/shortTrailPlace";

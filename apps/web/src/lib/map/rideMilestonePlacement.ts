import type { Map as MapboxMap } from "mapbox-gl";
import type { LngLat } from "../geo/geo";
import type { RideMilestone } from "../route/rideMilestones";
import { pairFillPolygons, type FillLine } from "./rideRoadFill";
import { inRing, RIDE_TREE_ROAD_WIDTH_M, type Ring } from "./rideTreePlacement";
import { STANDARD_RIDE_DATA_SOURCE } from "./rideViewDistance";

type Point = readonly [number, number];
type Road = { a: Point; b: Point; halfWidth: number; mapped?: boolean };
type RoadFootprint = { roads: readonly Road[]; dividedRoads: readonly Ring[]; buildings?: readonly Ring[] };
const METERS_PER_DEGREE = 111_319.5;
const SEARCH_M = 36;
const DIVIDED_CLASSES = new Set(["trunk", "primary", "secondary", "tertiary"]);
export const RIDE_MILESTONE_GUIDE_OFFSETS_M = [-50, -40, -30, -20, -10] as const;
export const FINISH_FLAG_OFFSETS_M = [-70, -60, -50, -40, -30, -20, -10] as const;

export function readMilestoneMapFeatures(map: MapboxMap) {
  return map.getSource(STANDARD_RIDE_DATA_SOURCE) ? {
    roads: map.querySourceFeatures(STANDARD_RIDE_DATA_SOURCE, { sourceLayer: "road" }),
    buildings: map.querySourceFeatures(STANDARD_RIDE_DATA_SOURCE, { sourceLayer: "building" }),
  } : { roads: [], buildings: [] };
}

export function readMilestoneRoads(
  features: ReturnType<typeof readMilestoneMapFeatures>, origin: LngLat, route: readonly LngLat[],
): RoadFootprint {
  const eastScale = METERS_PER_DEGREE * Math.cos(origin[1] * Math.PI / 180);
  const local = ([lng, lat]: number[]): Point =>
    [((lng - origin[0] + 540) % 360 - 180) * eastScale, (lat - origin[1]) * METERS_PER_DEGREE];
  const roads: Road[] = route.slice(1).map((point, i) => ({
    a: local(route[i]), b: local(point), halfWidth: 2.3,
  }));
  const oneWay: FillLine[] = [];
  for (const feature of features.roads) {
    const props = feature.properties ?? {};
    if (props.structure === "tunnel") continue;
    const roadClass = String(props.class);
    const halfWidth = (RIDE_TREE_ROAD_WIDTH_M[roadClass] ?? 6.5) / 2;
    const canPair = props.oneway === "true" && DIVIDED_CLASSES.has(roadClass) && (props.structure ?? "none") === "none";
    const geometry = feature.geometry;
    const lines = geometry.type === "LineString" ? [geometry.coordinates]
      : geometry.type === "MultiLineString" ? geometry.coordinates : [];
    for (const line of lines) {
      if (line.length < 2) continue;
      let a = local(line[0]);
      for (let i = 1; i < line.length; i++) {
        const b = local(line[i]);
        if (Math.min(a[0], b[0]) <= SEARCH_M && Math.max(a[0], b[0]) >= -SEARCH_M
          && Math.min(a[1], b[1]) <= SEARCH_M && Math.max(a[1], b[1]) >= -SEARCH_M) {
          roads.push({ a, b, halfWidth, mapped: true });
          if (canPair) oneWay.push({ pts: [a, b] });
        }
        a = b;
      }
    }
  }
  const buildings: Ring[] = [];
  for (const { geometry } of features.buildings) {
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates]
      : geometry.type === "MultiPolygon" ? geometry.coordinates : [];
    for (const [outer] of polygons) {
      if (!outer?.length) continue;
      const ring = outer.map(local);
      if (ring.some(([x, y]) => Math.abs(x) < SEARCH_M && Math.abs(y) < SEARCH_M)) buildings.push(ring);
    }
  }
  return { roads, dividedRoads: pairFillPolygons(oneWay), buildings };
}

function distanceToRoad(x: number, y: number, { a, b }: Road) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / lengthSquared)) : 0;
  return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
}

function findShoulder(
  { roads, dividedRoads, buildings = [] }: RoadFootprint,
  headingDeg: number, side: number, minimumM: number, halfWidthM: number,
) {
  const right = (headingDeg + 90) * Math.PI / 180;
  const east = Math.sin(right);
  const north = Math.cos(right);
  const clear = (m: number, clearance: number) => {
    const x = east * m;
    const y = north * m;
    return roads.every((road) => distanceToRoad(x, y, road) >= road.halfWidth + clearance)
      && !dividedRoads.some((ring) => inRing(x, y, ring))
      && !buildings.some((ring) => inRing(x, y, ring));
  };
  for (let m = minimumM; m <= 12; m += 0.75) {
    const offset = m * side;
    if (clear(offset, halfWidthM + 0.25) && clear(offset - halfWidthM, 0.22)
      && clear(offset + halfWidthM, 0.22)) return offset;
  }
  return 0;
}

export function resolveMilestoneRoadWidth({ roads }: RoadFootprint, headingDeg: number) {
  const bearing = headingDeg * Math.PI / 180;
  let nearest = 2.5;
  let width = 2.8;
  for (const road of roads) {
    if (!road.mapped) continue;
    const dx = road.b[0] - road.a[0];
    const dy = road.b[1] - road.a[1];
    if (Math.abs(dx * Math.sin(bearing) + dy * Math.cos(bearing)) < 0.65 * Math.hypot(dx, dy)) continue;
    const distance = distanceToRoad(0, 0, road);
    if (distance >= nearest) continue;
    nearest = distance;
    width = 2 * road.halfWidth;
  }
  return Math.min(12, width);
}

/** Quarter flags prefer right. HALF and FINISH keep both edges clear independently. */
export function resolveMilestoneSides(
  footprint: RoadFootprint, headingDeg: number, roadWidth: number, label: RideMilestone["label"],
) {
  const isFinish = label === "FINISH";
  const halfWidthM = isFinish ? 0.55 : 0.52;
  const minimumM = Math.max(isFinish ? 3.2 : 3.1, roadWidth / 2 + halfWidthM + 0.26);
  const right = findShoulder(footprint, headingDeg, 1, minimumM, halfWidthM);
  const left = findShoulder(footprint, headingDeg, -1, minimumM, halfWidthM);
  const edge = Math.max(isFinish ? 2.4 : 1, roadWidth / 2 - 0.18);
  const leftSide = { offset: left || -edge, elevated: !left };
  const rightSide = { offset: right || edge, elevated: !right };
  if (label === "HALF" || isFinish) return [leftSide, rightSide];
  return [right || !left ? rightSide : leftSide];
}

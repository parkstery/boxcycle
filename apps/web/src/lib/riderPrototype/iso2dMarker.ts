import type { RiderRidePosture } from "./riderRidePosture";
import type { HalfwayCheer } from "./rideHalfwayCheer";
import type { LngLat } from "../geo/geo";
import type { RiderGlbPedalPose } from "../rider/riderGlbPedalPose";

export type RiderVisualKind = "self" | "peer" | "pacer";

function prototypeBaseUrl(): string {
  const baseRaw = import.meta.env.BASE_URL ?? "/";
  return baseRaw.endsWith("/") ? baseRaw : `${baseRaw}/`;
}

/** 4방향(동·남) + 좌우 반전으로 8방향 근사 */
function resolveIso2dSprite(kind: RiderVisualKind, bearingDeg: number): {
  url: string;
  flipX: boolean;
} {
  const b = ((bearingDeg % 360) + 360) % 360;
  const useSouth = b >= 45 && b < 225;
  const flipX = b >= 135 && b < 315;
  const variant = kind === "self" ? "self" : "peer";
  const dir = useSouth ? "s" : "e";
  return {
    url: `${prototypeBaseUrl()}rider/prototype/iso-${variant}-${dir}.svg`,
    flipX,
  };
}

export function createIso2dRiderMarkerRoot(
  kind: RiderVisualKind,
  label: string,
  hostClass: string,
): {
  root: HTMLDivElement;
  nametag: HTMLDivElement;
  flip: HTMLDivElement;
  img: HTMLImageElement;
} {
  const root = document.createElement("div");
  root.className = `cycling-sim-marker-host map-view__proto-iso-host ${hostClass}`;

  const nametag = document.createElement("div");
  nametag.className =
    kind === "self"
      ? "map-view__rider-nametag map-view__rider-nametag--live"
      : kind === "pacer"
        ? "map-view__rider-nametag map-view__rider-nametag--peer map-view__rider-nametag--pacer"
        : "map-view__rider-nametag map-view__rider-nametag--peer";
  nametag.setAttribute("aria-hidden", "true");
  nametag.textContent = label;
  if (!label.trim()) nametag.style.display = "none";

  const flip = document.createElement("div");
  flip.className = "map-view__proto-iso-flip";

  const img = document.createElement("img");
  img.className = "map-view__proto-iso-sprite";
  img.alt = "";
  img.draggable = false;
  const { url, flipX } = resolveIso2dSprite(kind, 90);
  img.src = url;
  flip.style.transform = flipX ? "scaleX(-1)" : "scaleX(1)";

  flip.appendChild(img);
  root.appendChild(nametag);
  root.appendChild(flip);
  return { root, nametag, flip, img };
}

export function applyIso2dRiderBearing(
  flip: HTMLDivElement,
  img: HTMLImageElement,
  kind: RiderVisualKind,
  bearingDeg: number,
): void {
  const { url, flipX } = resolveIso2dSprite(kind, bearingDeg);
  if (img.src !== url) img.src = url;
  flip.style.transform = flipX ? "scaleX(-1)" : "scaleX(1)";
}

export type RiderGlbModelSpec = {
  id: string;
  lngLat: LngLat;
  bearingDeg: number;
  /**
   * 화면 구분용 비주얼 역할. 기본 `self`(내 라이더 기본 컬러).
   * `peer` 는 동행, `pacer` 는 로컬 페이서 — 헬멧·상의만 별도 키트로 칠한다(위치·자세·메시 불변).
   */
  kind?: RiderVisualKind;
  /** 크랭크·다리 nodeOverride 회전 */
  pedalPose?: RiderGlbPedalPose;
  /** Shape-preserving custom layer crank phase, in revolutions. */
  phaseRev?: number;
  /** 코너링 기울임(°) — heading 변화율 비례, 진행축 롤 */
  leanDeg?: number;
  /** 흔들림 속도 배율용. 없으면 배율 1. */
  speedMps?: number;
  /**
   * rider15 주행 자세. 없으면 `Ride_Hoods`. `Ride_Sprint` 는 엉덩이를 든 자세로,
   * 자전거가 미는 발의 반대쪽으로 최대 15° 기운다(모델 클립에 포함). 바뀌면 600 ms 동안 섞인다.
   */
  ridePosture?: RiderRidePosture;
  halfwayCheer?: HalfwayCheer;
  /** 고스트(지난번의 나) — 연한 푸른 반투명으로 그린다. 역할(kind)은 페이서와 같다(로컬·화면 밖 생략) */
  ghost?: boolean;
};

/**
 * 지도 위에 띄우는 **마커·활동 팝업 DOM 조각** — 출발/도착 핀·임시 지점 핀·경유지 마커·
 * 내 라이더 마커 뿌리·활동 점 팝업.
 *
 * 왜 mapPopupElements 에서 나왔나 (2026-10-22, code-tidy 지시12) — `buildPickPopup`(지점 팝업)과
 * 무관한 독립 제조기가 앞쪽에 섞여 있었다. **동작은 바꾸지 않았다 — 자리만 옮겼다.**
 * 옛 import 경로(`mapPopupElements`)는 그쪽에서 다시 내보내 깨지지 않는다.
 */
import mapboxgl from "mapbox-gl";
import type { ActivityWorldPinInfo, ActivityWorldTrailPulse } from "../../lib/activity/activityWorldLod";
import { ensureRiderPedalStripKeyframes } from "../../lib/rider/riderPedalStripKeyframes";
import { RIDER_PEDAL_SPRITE_REVISION } from "../../lib/rider/riderPedalSpriteMeta";
import {
  ACTIVITY_HEAT_DOTS_LAYER,
  ACTIVITY_PULSE_DOTS_LAYER,
} from "./mapLiveOverlayLayers";
import { mountPickPopupViewportClamp } from "./mountPickPopupViewportClamp";

type WorldTrailPulseMarker = {
  marker: mapboxgl.Marker;
  expiresAtMs: number;
  timeout: ReturnType<typeof setTimeout>;
};
const worldTrailPulsesByMap = new WeakMap<mapboxgl.Map, Map<string, WorldTrailPulseMarker>>();

export function syncWorldTrailPulses(
  map: mapboxgl.Map,
  pulses: readonly ActivityWorldTrailPulse[],
  interaction?: { enabled: boolean; onOpen: (publicationId: string, lngLat: mapboxgl.LngLat) => void },
): void {
  const markers = worldTrailPulsesByMap.get(map) ?? new Map<string, WorldTrailPulseMarker>();
  const now = Date.now();
  const active = new Map(pulses.filter((pulse) => pulse.expiresAtMs > now).map((pulse) => [pulse.publicationId, pulse]));
  for (const [id, entry] of markers) {
    if (active.has(id)) continue;
    clearTimeout(entry.timeout);
    entry.marker.remove();
    markers.delete(id);
  }

  for (const [id, pulse] of active) {
    const old = markers.get(id);
    const [lng, lat] = pulse.lngLat;
    if (old) {
      const current = old.marker.getLngLat();
      if (current.lng !== lng || current.lat !== lat) old.marker.setLngLat(pulse.lngLat);
      (old.marker.getElement() as HTMLButtonElement).disabled = !interaction?.enabled;
    }
    if (old?.expiresAtMs === pulse.expiresAtMs) continue;

    let marker = old?.marker;
    if (old) clearTimeout(old.timeout);
    if (!marker) {
      const element = document.createElement("button");
      element.type = "button";
      element.className = "map-view__trail-pulse";
      element.setAttribute("aria-label", "주행 중인 Trail 정보 보기");
      element.disabled = !interaction?.enabled;
      element.dataset.publicationId = id;
      marker = new mapboxgl.Marker({ element }).setLngLat(pulse.lngLat).addTo(map);
      const pulseMarker = marker;
      element.addEventListener("click", (event) => {
        event.stopPropagation();
        interaction?.onOpen(id, pulseMarker.getLngLat());
      });
    }
    const timeout = setTimeout(() => {
      markers.get(id)?.marker.remove();
      markers.delete(id);
    }, pulse.expiresAtMs - now);
    markers.set(id, { marker, expiresAtMs: pulse.expiresAtMs, timeout });
  }
  worldTrailPulsesByMap.set(map, markers);
}

export function pickPickPopupAnchor(
  map: mapboxgl.Map,
  e: { point: { x: number; y: number } },
): "top" | "bottom" | "left" | "right" {
  const canvas = map.getCanvas();
  const w = Math.max(1, canvas.clientWidth);
  const h = Math.max(1, canvas.clientHeight);
  const { x, y } = e.point;
  const m = Math.min(80, w * 0.14, h * 0.13);
  if (y < m) return "top";
  if (y > h - m) return "bottom";
  if (x < m) return "left";
  if (x > w - m) return "right";
  return "bottom";
}

export function createLiveRiderMarkerRoot(): {
  root: HTMLDivElement;
  nametag: HTMLDivElement;
  flip: HTMLDivElement;
  sprite: HTMLDivElement;
} {
  ensureRiderPedalStripKeyframes();
  const root = document.createElement("div");
  root.className = "cycling-sim-marker-host map-view__live-rider-host";
  const nametag = document.createElement("div");
  nametag.className = "map-view__rider-nametag map-view__rider-nametag--live";
  nametag.setAttribute("aria-hidden", "true");
  const flip = document.createElement("div");
  flip.className = "cycling-sim-marker-flip";
  const stack = document.createElement("div");
  stack.className = "cycling-sim-marker-stack";
  const sprite = document.createElement("div");
  sprite.className = "cycling-sim-marker-pedal-sprite";
  const baseRaw = import.meta.env.BASE_URL ?? "/";
  const base = baseRaw.endsWith("/") ? baseRaw : `${baseRaw}/`;
  sprite.style.backgroundImage = `url("${base}rider/pedal-sprite.png?v=${RIDER_PEDAL_SPRITE_REVISION}")`;
  stack.appendChild(sprite);
  flip.appendChild(stack);
  root.appendChild(nametag);
  root.appendChild(flip);
  root.title = "내 위치";
  return { root, nametag, flip, sprite };
}

/** Mapbox 기본 핀 형태 — 흰 원 없이 핀 머리에 큰 흰색 S/E */
export function createRouteEndpointPinEl(
  kind: "start" | "end",
  options: { color?: string; letter?: string | null; title?: string } = {},
): HTMLDivElement {
  const color = options.color ?? (kind === "start" ? "#16a34a" : "#dc2626");
  const letter = options.letter === undefined ? (kind === "start" ? "S" : "E") : options.letter;
  const root = document.createElement("div");
  root.className = `map-view__route-pin map-view__route-pin--${kind}`;
  root.title = options.title ?? (kind === "start" ? "출발 (Start)" : "도착 (End)");
  root.setAttribute("aria-label", root.title);

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("display", "block");
  svg.setAttribute("height", "41");
  svg.setAttribute("width", "27");
  svg.setAttribute("viewBox", "0 0 27 41");
  svg.setAttribute("aria-hidden", "true");

  const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
  g.setAttribute("fill-rule", "nonzero");

  const pinPath =
    "M27,13.5 C27,19.074644 20.250001,27.000002 14.75,34.500002 C14.016665,35.500004 12.983335,35.500004 12.25,34.500002 C6.7499993,27.000002 0,19.222448 0,13.5 C0,6.0441559 6.0441559,0 13.5,0 C20.955844,0 27,6.0441559 27,13.5 Z";

  const shadow = document.createElementNS("http://www.w3.org/2000/svg", "path");
  shadow.setAttribute("fill", "rgba(0,0,0,0.25)");
  shadow.setAttribute("d", pinPath);
  shadow.setAttribute("transform", "translate(3,3)");

  const fill = document.createElementNS("http://www.w3.org/2000/svg", "path");
  fill.setAttribute("fill", color);
  fill.setAttribute("d", pinPath);

  if (letter) {
    const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
    text.setAttribute("x", "13.5");
    text.setAttribute("y", "14.5");
    text.setAttribute("text-anchor", "middle");
    text.setAttribute("dominant-baseline", "middle");
    text.setAttribute("fill", "#ffffff");
    text.setAttribute("font-size", "13");
    text.setAttribute("font-weight", "800");
    text.setAttribute("font-family", "system-ui, -apple-system, Segoe UI, sans-serif");
    text.setAttribute("paint-order", "stroke fill");
    text.setAttribute("stroke", "rgba(0,0,0,0.35)");
    text.setAttribute("stroke-width", "0.6");
    text.textContent = letter;
    g.append(shadow, fill, text);
  } else {
    g.append(shadow, fill);
  }
  svg.append(g);
  root.append(svg);
  return root;
}

/** 지도 클릭 직후의 임시 지점 — 출발/도착 핀과 같은 실루엣을 흰색으로 표시한다. */
export function createTemporaryRoutePinEl(): HTMLDivElement {
  return createRouteEndpointPinEl("start", {
    color: "#ffffff",
    letter: null,
    title: "선택한 위치",
  });
}

export function createWaypointMarkerEl(order: number): HTMLDivElement {
  const el = document.createElement("div");
  el.className = "map-view__waypoint-marker";
  el.textContent = String(order);
  el.title = `경과지 ${order}`;
  return el;
}

function buildActivityWorldPopupElement(
  info: ActivityWorldPinInfo,
  kind: "pulse" | "heat",
  onJoin?: (trailId: string) => Promise<string | null>,
): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = `map-view__activity-popup map-view__activity-popup--${kind}`;
  const lines = info.label.split("\n").filter((line) => line.length > 0);
  const title = document.createElement("div");
  title.className = "map-view__activity-popup-title";
  title.textContent = info.courseTitle || lines[0] || "지도 활동";
  wrap.appendChild(title);
  if (lines.length > 1) {
    const body = document.createElement("div");
    body.className = "map-view__activity-popup-body";
    body.textContent = lines.slice(1).join(" · ");
    wrap.appendChild(body);
  }
  if (info.trails?.length) {
    const list = document.createElement("ul");
    list.className = "map-view__activity-popup-trails";
    const status = document.createElement("div");
    status.className = "map-view__activity-popup-body";
    status.setAttribute("role", "status");
    for (const trail of info.trails) {
      const item = document.createElement("li");
      const summary = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = trail.label;
      summary.append(name);
      if (trail.details) {
        const details = document.createElement("div");
        details.textContent = trail.details;
        summary.append(details);
      }
      item.append(summary);
      if (onJoin) {
        const join = document.createElement("button");
        join.type = "button";
        join.textContent = "합류";
        join.setAttribute("aria-label", `${trail.label} 합류`);
        join.addEventListener("click", () => {
          const buttons = list.querySelectorAll("button");
          buttons.forEach((button) => { button.disabled = true; });
          status.textContent = "합류하는 중…";
          void onJoin(trail.id).catch(() => "Trail에 합류하지 못했습니다. 다시 시도해 주세요.").then((problem) => {
            status.textContent = problem ?? "";
            buttons.forEach((button) => { button.disabled = false; });
          });
        });
        item.append(join);
      }
      list.append(item);
    }
    wrap.append(list);
    if (onJoin) wrap.append(status);
  }
  return wrap;
}

type ActivityWorldPopupOptions = {
  getInfo: (publicationId: string, kind: "pulse" | "heat") => ActivityWorldPinInfo;
  popupRef: { current: mapboxgl.Popup | null };
  onJoin?: (trailId: string, publicationId: string) => Promise<string | null>;
};

export function tryOpenActivityWorldPinPopup(
  map: mapboxgl.Map, event: mapboxgl.MapMouseEvent, options: ActivityWorldPopupOptions,
): boolean {
  const layers = [ACTIVITY_PULSE_DOTS_LAYER, ACTIVITY_HEAT_DOTS_LAYER].filter((id) =>
    map.getLayer(id),
  );
  const hit = layers.length ? map.queryRenderedFeatures(event.point, { layers })[0] : undefined;
  if (!hit) {
    if (options.popupRef.current?.getElement()?.classList.contains("map-view__activity-popup-wrap")) {
      options.popupRef.current.remove();
    }
    return false;
  }
  const publicationId = typeof hit.properties?.publicationId === "string" ? hit.properties.publicationId.trim() : "";
  if (!publicationId) return false;
  const kind: "pulse" | "heat" = hit.layer?.id === ACTIVITY_HEAT_DOTS_LAYER ? "heat" : "pulse";
  openActivityWorldPinPopup(map, event.lngLat, publicationId, kind, options);
  return true;
}

export function openActivityWorldPinPopup(
  map: mapboxgl.Map, lngLat: mapboxgl.LngLat, publicationId: string, kind: "pulse" | "heat",
  { getInfo, popupRef, onJoin }: ActivityWorldPopupOptions,
): void {
  const info = getInfo(publicationId, kind);

  popupRef.current?.remove();
  const anchor = pickPickPopupAnchor(map, { point: map.project(lngLat) });
  const popup = new mapboxgl.Popup({
    // The pointer-up handler opens this before Mapbox receives the same gesture's click.
    closeOnClick: false,
    className: "map-view__activity-popup-wrap",
    maxWidth: "min(16rem, calc(100vw - 1.5rem))",
    anchor,
    offset: 18,
  })
    .setLngLat(lngLat)
    .setDOMContent(buildActivityWorldPopupElement(info, kind, onJoin && (async (id) => {
      const problem = await onJoin(id, publicationId);
      if (!problem) popup.remove();
      return problem;
    })))
    .addTo(map);
  mountPickPopupViewportClamp(popup, map.getContainer(), anchor);
  popup.on("close", () => {
    if (popupRef.current === popup) popupRef.current = null;
  });
  popupRef.current = popup;
}

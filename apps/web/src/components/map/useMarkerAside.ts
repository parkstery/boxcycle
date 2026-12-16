/**
 * 지도 핀 **오른쪽**에 붙는 DOM 자리(Chief 2026-12-17: 「이어서 달려볼까요?」 패널을
 * 지도 마커 오른쪽에). 핀과 같은 지도 좌표에 Mapbox Marker 를 하나 더 두고, 그 요소를
 * React 포털의 대상으로 돌려준다 — 지도를 움직여도 패널이 핀을 따라간다.
 *
 * 핀(Mapbox 기본 27×41, anchor bottom)의 머리 높이에 세로 가운데를 맞추고, 핀 오른쪽
 * 가장자리에서 6px 띄운다.
 */
import { useEffect, useState } from "react";
import mapboxgl from "mapbox-gl";
import type { MutableRefObject } from "react";
import type { LngLat } from "../../lib/geo/geo";
import { PIN_MARKER_VIEWPORT_ALIGNMENT } from "./riderDomMarkers";

const PIN_HALF_WIDTH_PX = 13.5;
const PIN_HEAD_CENTER_ABOVE_TIP_PX = 28;
const GAP_PX = 6;

/** 지도 드래그·줌 처리기가 패널의 누름을 지도 조작으로 받지 않게 막는다(click 은 그대로) */
const STOP_EVENTS = ["mousedown", "touchstart", "pointerdown", "dblclick", "wheel", "contextmenu"] as const;

export function useMarkerAside(
  mapRef: MutableRefObject<mapboxgl.Map | null>,
  mapLoaded: boolean,
  lngLat: LngLat | null,
): HTMLElement | null {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const lng = lngLat?.[0];
  const lat = lngLat?.[1];

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded || lng == null || lat == null) return;
    const el = document.createElement("div");
    el.className = "map-view__marker-aside";
    const stop = (e: Event) => e.stopPropagation();
    for (const type of STOP_EVENTS) el.addEventListener(type, stop);
    const marker = new mapboxgl.Marker({
      element: el,
      anchor: "left",
      offset: [PIN_HALF_WIDTH_PX + GAP_PX, -PIN_HEAD_CENTER_ABOVE_TIP_PX],
      ...PIN_MARKER_VIEWPORT_ALIGNMENT,
    })
      .setLngLat([lng, lat])
      .addTo(map);
    setHost(el);
    return () => {
      for (const type of STOP_EVENTS) el.removeEventListener(type, stop);
      marker.remove();
      setHost(null);
    };
  }, [mapRef, mapLoaded, lng, lat]);

  return host;
}

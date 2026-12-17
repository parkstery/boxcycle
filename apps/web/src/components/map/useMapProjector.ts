/**
 * 지도 밖(App 위층)의 연출이 경위도를 화면 좌표로 바꿀 수 있게 하는 통로.
 * 새 도로 연출(Chief 2026-12-17)이 매 프레임 새 도로를 화면에 다시 그린다 — 종료 카메라가 움직여도 도로를 따라간다.
 * 돌려주는 좌표는 viewport(client) 기준이다.
 */
import { useEffect, type MutableRefObject } from "react";
import type { Map as MapboxMap } from "mapbox-gl";
import type { LngLat } from "../../lib/geo/geo";

export type MapProjector = (lngLat: LngLat) => { x: number; y: number } | null;

export function useMapProjector(
  mapRef: MutableRefObject<MapboxMap | null>,
  mapLoaded: boolean,
  projectorRef: MutableRefObject<MapProjector | null> | undefined,
): void {
  useEffect(() => {
    if (!projectorRef) return;
    const map = mapRef.current;
    if (!map || !mapLoaded) {
      projectorRef.current = null;
      return;
    }
    projectorRef.current = (lngLat) => {
      try {
        const p = map.project(lngLat);
        const r = map.getContainer().getBoundingClientRect();
        return { x: r.left + p.x, y: r.top + p.y };
      } catch {
        return null;
      }
    };
    return () => {
      projectorRef.current = null;
    };
  }, [mapRef, mapLoaded, projectorRef]);
}

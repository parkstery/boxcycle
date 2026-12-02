import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { Map as MapboxMap, Popup } from "mapbox-gl";
import type { ActivityWorldPinInfo, ActivityWorldTrailPulse } from "../../lib/activity/activityWorldLod";
import { openActivityWorldPinPopup, syncWorldTrailPulses, tryOpenActivityWorldPinPopup } from "./mapMarkerElements";
import { mapMouseEventFromPickCommit } from "./mapPickEvent";
import type { MapRoutePickCommit } from "./mapRoutePickGesture";
import { useAssignRef } from "./useAssignRef";

type Options = {
  mapRef: RefObject<MapboxMap | null>;
  mapLoaded: boolean;
  popupRef: RefObject<Popup | null>;
  pulses?: readonly ActivityWorldTrailPulse[];
  enabled: boolean;
  getInfo: ((publicationId: string, kind: "pulse" | "heat") => ActivityWorldPinInfo) | null;
  onJoin?: (trailId: string, publicationId: string) => Promise<string | null>;
};

export function useActivityWorldPinInteraction({
  mapRef, mapLoaded, popupRef, pulses, enabled, getInfo, onJoin,
}: Options) {
  const getInfoRef = useRef(getInfo);
  const onJoinRef = useRef(onJoin);
  useAssignRef(getInfoRef, getInfo);
  useAssignRef(onJoinRef, onJoin);

  const getPopupOptions = useCallback(() => {
    const readInfo = getInfoRef.current;
    if (!readInfo) return null;
    return {
      getInfo: readInfo,
      popupRef,
      onJoin: onJoinRef.current && (async (trailId: string, publicationId: string) => {
        const latest = getInfoRef.current?.(publicationId, "pulse");
        const join = onJoinRef.current;
        if (!join) return "대기 화면에서 Trail에 합류할 수 있습니다.";
        if (!latest?.trails?.some((trail) => trail.id === trailId)) return "이 Trail에서 현재 주행이 확인되지 않습니다.";
        return join(trailId, publicationId);
      }),
    };
  }, [popupRef]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;
    syncWorldTrailPulses(map, pulses ?? [], {
      enabled,
      onOpen: (publicationId, lngLat) => {
        const options = getPopupOptions();
        if (options) openActivityWorldPinPopup(map, lngLat, publicationId, "pulse", options);
      },
    });
  }, [mapRef, mapLoaded, pulses, enabled, getPopupOptions]);

  return useCallback((map: MapboxMap, commit: MapRoutePickCommit) => {
    const options = getPopupOptions();
    return options ? tryOpenActivityWorldPinPopup(map, mapMouseEventFromPickCommit(commit), options) : false;
  }, [getPopupOptions]);
}

/**
 * 거리·방향 안내 원의 지도 레이어(소스·번짐·흰 테두리·퍼지는 링·실선·바깥 꺾쇠) 추가·갱신·제거.
 * MapView 에서 그대로 옮겼다(2026-12-17, 코드 정련 래칫) — 레이어 id·순서·paint 값은 바꾸지 않았다.
 */
import type { GeoJSONSource, Map as MapboxMap } from "mapbox-gl";
import {
  DISTANCE_CIRCLE_ARROWS_SOURCE_ID,
  DISTANCE_CIRCLE_PING_LAYER_ID,
  DISTANCE_CIRCLE_SOURCE_ID,
} from "../../lib/map/distanceCircleAttention";

/** 10-30 Chief: 거리·방향 안내 원은 경로선(#ef4444)보다 밝은 빨강 — 원과 원 위 방향 화살표에 함께 쓴다. */
/** 12-17 Chief A안: 가는 파란 실선 원 + 흰 테두리, 바깥 꺾쇠 8개(같은 색). */
const DISTANCE_TARGET_CIRCLE_COLOR = "#2457d6";
const DISTANCE_TARGET_CIRCLE_SRC = DISTANCE_CIRCLE_SOURCE_ID;
const DISTANCE_TARGET_CIRCLE_ARROWS_SRC = DISTANCE_CIRCLE_ARROWS_SOURCE_ID;

export function removeDistanceTargetCircleLayers(map: MapboxMap): void {
  if (map.getLayer("distance-target-circle-arrows-line")) {
    map.removeLayer("distance-target-circle-arrows-line");
  }
  if (map.getLayer("distance-target-circle-arrows-casing")) {
    map.removeLayer("distance-target-circle-arrows-casing");
  }
  if (map.getLayer("distance-target-circle-line")) map.removeLayer("distance-target-circle-line");
  if (map.getLayer(DISTANCE_CIRCLE_PING_LAYER_ID)) map.removeLayer(DISTANCE_CIRCLE_PING_LAYER_ID);
  if (map.getLayer("distance-target-circle-glow")) map.removeLayer("distance-target-circle-glow");
  if (map.getLayer("distance-target-circle-casing")) {
    map.removeLayer("distance-target-circle-casing");
  }
  if (map.getSource(DISTANCE_TARGET_CIRCLE_ARROWS_SRC)) {
    map.removeSource(DISTANCE_TARGET_CIRCLE_ARROWS_SRC);
  }
  if (map.getSource(DISTANCE_TARGET_CIRCLE_SRC)) map.removeSource(DISTANCE_TARGET_CIRCLE_SRC);
}

/** circle 이 비면 모두 지운다. 스타일 재적용 때는 같은 arrowData 로 복원한다. */
export function applyDistanceTargetCircleLayers(
  map: MapboxMap,
  circle: GeoJSON.LineString | null | undefined,
  arrowData: GeoJSON.FeatureCollection | null,
): void {
  if (!circle?.coordinates?.length) {
    removeDistanceTargetCircleLayers(map);
    return;
  }

  /** 안내 원 하나 = D (5A-R2c §2). 파선. 도넛(두 번째 링·채움) 없음. */
  const feature = {
    type: "FeatureCollection" as const,
    features: [
      {
        type: "Feature" as const,
        properties: {},
        geometry: circle,
      },
    ],
  };

  const circleBeforeLayer = map.getLayer("route") ? "route" : undefined;

  if (map.getSource(DISTANCE_TARGET_CIRCLE_SRC)) {
    (map.getSource(DISTANCE_TARGET_CIRCLE_SRC) as GeoJSONSource).setData(feature);
  } else {
    map.addSource(DISTANCE_TARGET_CIRCLE_SRC, { type: "geojson", data: feature });
    // 12-17 Chief C안 영역: 원 안쪽 가장자리만 옅게 번지는 띠(채움 없음). 원은 시계 방향이라 + offset 이 안쪽.
    map.addLayer(
      {
        id: "distance-target-circle-glow",
        type: "line",
        source: DISTANCE_TARGET_CIRCLE_SRC,
        paint: {
          "line-color": DISTANCE_TARGET_CIRCLE_COLOR,
          "line-width": 30,
          "line-offset": 15,
          "line-blur": 26,
          "line-opacity": 0.22,
        },
      },
      circleBeforeLayer,
    );
    map.addLayer(
      {
        id: "distance-target-circle-casing",
        type: "line",
        source: DISTANCE_TARGET_CIRCLE_SRC,
        paint: {
          // 12-17 Chief A안: 흰 테두리 7px 위에 파란 실선 3px(10-30 굵은 빨간 파선 대체).
          "line-color": "#ffffff",
          "line-width": 7,
          "line-opacity": 0.9,
        },
      },
      circleBeforeLayer,
    );
    // 12-17 Chief C안 펄스: 원에서 바깥으로 퍼지며 사라지는 링. 평소엔 보이지 않는다.
    map.addLayer(
      {
        id: DISTANCE_CIRCLE_PING_LAYER_ID,
        type: "line",
        source: DISTANCE_TARGET_CIRCLE_SRC,
        paint: {
          "line-color": DISTANCE_TARGET_CIRCLE_COLOR,
          "line-width": 2.5,
          "line-offset": 0,
          "line-opacity": 0,
        },
      },
      circleBeforeLayer,
    );
    map.addLayer(
      {
        id: "distance-target-circle-line",
        type: "line",
        source: DISTANCE_TARGET_CIRCLE_SRC,
        paint: {
          "line-color": DISTANCE_TARGET_CIRCLE_COLOR,
          "line-width": 3,
          "line-opacity": 0.95,
        },
      },
      circleBeforeLayer,
    );
  }

  if (arrowData) {
    if (map.getSource(DISTANCE_TARGET_CIRCLE_ARROWS_SRC)) {
      (map.getSource(DISTANCE_TARGET_CIRCLE_ARROWS_SRC) as GeoJSONSource).setData(
        arrowData,
      );
    } else {
      map.addSource(DISTANCE_TARGET_CIRCLE_ARROWS_SRC, { type: "geojson", data: arrowData });
      map.addLayer(
        {
          id: "distance-target-circle-arrows-casing",
          type: "line",
          source: DISTANCE_TARGET_CIRCLE_ARROWS_SRC,
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#ffffff",
            "line-width": 8,
            "line-opacity": 0.9,
          },
        },
        circleBeforeLayer,
      );
      map.addLayer(
        {
          id: "distance-target-circle-arrows-line",
          type: "line",
          source: DISTANCE_TARGET_CIRCLE_ARROWS_SRC,
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": DISTANCE_TARGET_CIRCLE_COLOR,
            "line-width": 3,
            "line-opacity": 0.95,
          },
        },
        circleBeforeLayer,
      );
    }
  } else if (map.getSource(DISTANCE_TARGET_CIRCLE_ARROWS_SRC)) {
    if (map.getLayer("distance-target-circle-arrows-line")) {
      map.removeLayer("distance-target-circle-arrows-line");
    }
    if (map.getLayer("distance-target-circle-arrows-casing")) {
      map.removeLayer("distance-target-circle-arrows-casing");
    }
    map.removeSource(DISTANCE_TARGET_CIRCLE_ARROWS_SRC);
  }
}

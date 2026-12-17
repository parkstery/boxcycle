import type { MutableRefObject, ReactNode } from "react";
import type { LineStringGeometry } from "../../lib/geo/geo";
import type { RideEndResult } from "../../lib/ride/rideEndResult";
import { useNewRoadCelebrationGate } from "../../hooks/useNewRoadCelebrationGate";
import type { MapProjector } from "../map/useMapProjector";
import { NewRoadCelebration } from "./NewRoadCelebration";

/**
 * 새 도로 연출과 그 뒤의 결과 카드를 한 자리에서 잇는다(Chief 2026-12-17).
 * 연출 상태(대기·재생·끝)는 여기서만 바뀐다 — 연출이 시작·끝날 때 App 전체가 다시 그려지지 않게
 * (지도 위 다른 레이어가 덩달아 다시 계산되지 않게) App 밖에 둔다.
 */
export function NewRoadCelebrationStage(props: {
  result: RideEndResult | null;
  ready: boolean;
  geometry: readonly LineStringGeometry[];
  totalMeters: number | null;
  projectorRef: MutableRefObject<MapProjector | null>;
  soundEnabled: boolean;
  children: (stage: { holding: boolean; beforeTotalMeters: number | null }) => ReactNode;
}) {
  const gate = useNewRoadCelebrationGate({
    result: props.result,
    ready: props.ready,
    geometry: props.geometry,
    totalMeters: props.totalMeters,
  });
  return (
    <>
      {gate.view ? (
        <NewRoadCelebration
          key={gate.view.recordId}
          geometry={gate.view.geometry}
          newMeters={gate.view.newMeters}
          beforeTotalMeters={gate.view.beforeTotalMeters}
          projectorRef={props.projectorRef}
          soundEnabled={props.soundEnabled}
          onDone={gate.finish}
        />
      ) : null}
      {props.children({ holding: gate.holding, beforeTotalMeters: gate.beforeTotalMeters })}
    </>
  );
}

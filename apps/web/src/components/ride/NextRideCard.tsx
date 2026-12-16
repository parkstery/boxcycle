import { useEffect } from "react";
import type { LngLat } from "../../lib/geo/geo";
import type { NextRideTarget, NextRideView } from "../../lib/ride/nextRideTarget";
import "./NextRideCard.css";

export type NextRideCardProps = {
  view: NextRideView;
  /** 이어 달리기 — Route 를 불러오고 재개 지점으로 이동해 `ready-to-start` 까지만 만든다(Go 는 그대로) */
  onResume: (target: Extract<NextRideTarget, { kind: "resume_route" }>) => void;
  /** 마지막 종료 지점을 새 Route 의 출발점으로 고정 */
  onExtend: (anchorLngLat: LngLat) => void;
  /** 종료 지점을 지도에 마커로 보여 준다 — 카드가 뜰 때 한 번(카메라는 옮기지 않는다) */
  onShowOnMap: (anchorLngLat: LngLat) => void;
  /** 이번 앱 세션 동안 숨기기 — Ride·SavedRoute 를 삭제하지 않는다 */
  onDismiss: () => void;
};

/**
 * 지도 위 「다음 주행」 카드(Chief 2026-12-16: 중언부언 없이 마커 + 「이어서 달려볼까요?」 예/아니요).
 * 예 = 남은 경로가 있으면 그 경로를 이어 달리고, 없으면 마지막 종료 지점에서 새 경로를 잇는다.
 */
export function NextRideCard(props: NextRideCardProps) {
  const { view, onShowOnMap } = props;
  const resumeTarget = view.target.kind === "resume_route" ? view.target : null;
  const [lng, lat] = view.target.anchorLngLat;
  const rideId = view.target.rideId;

  useEffect(() => {
    onShowOnMap([lng, lat]);
    // 같은 Ride 의 카드가 다시 그려질 때마다 지도를 옮기지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rideId, lng, lat]);

  return (
    <div className="next-ride-anchor" aria-label="다음 주행">
      <div className="next-ride__card hud-glass" role="group" aria-label="다음 주행">
        <p className="next-ride__question">이어서 달려볼까요?</p>
        <div className="next-ride__actions">
          <button
            type="button"
            className="next-ride__btn next-ride__btn--primary next-ride__btn--compact"
            title="Continue riding"
            onClick={() => (resumeTarget ? props.onResume(resumeTarget) : props.onExtend(view.target.anchorLngLat))}
          >
            예
          </button>
          <button
            type="button"
            className="next-ride__btn next-ride__btn--ghost next-ride__btn--compact"
            title="Hide"
            onClick={props.onDismiss}
          >
            아니요
          </button>
        </div>
      </div>
    </div>
  );
}

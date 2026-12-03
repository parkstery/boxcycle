import type { TrailInstance } from "../../lib/trail/repo/firestoreTrailInstance";
import { formatTrailDisplayNumber } from "../../lib/trail/trailDisplayNumber";
import { shortTrailPlace, trailDisplayName, trailKmLabel, trailRiderCount, trailRowLabel } from "./trailGlance";

const TRAIL_GLANCE_LIMIT = 10;

type Props = {
  trails: TrailInstance[];
  pinnedTrail: TrailInstance | null;
  rideSessionActive: boolean;
  paused: boolean;
  ready: boolean;
  loading: boolean;
  error: string | null;
  onJoinTrail: (trailId: string, listingPublicationId?: string | null) => void;
  /** 지역 칩 때문에 비었을 때만 지역 이름 — 「지금 ○○에서 달리는 Trail이 없어요」 + 넓혀 보기 */
  emptyRegionLabel?: string | null;
  onWiden?: () => void;
};

/**
 * 지도 오른쪽 목록의 「Trail」 탭(Chief 11-02: 순위와 같은 줄 목록, 10줄).
 * 주행 중엔 합류가 막혀 있어 인원만 보이고, 대기 중엔 줄 끝이 합류 버튼이다.
 */
export function TrailGlanceList({ trails, pinnedTrail, rideSessionActive, paused, ready, loading, error, onJoinTrail, emptyRegionLabel, onWiden }: Props) {
  const rows = pinnedTrail ? [pinnedTrail, ...trails.filter((t) => t.id !== pinnedTrail.id)] : trails;
  const shown = rows.slice(0, TRAIL_GLANCE_LIMIT);
  const more = rows.length - shown.length;
  const empty = ready && trails.length === 0;
  const rideLabel = paused ? "일시정지" : "주행 중";
  return (
    <>
      {shown.length > 0 ? <ol className="lb-glance__list lb-glance__list--trail">
        {shown.map((t) => {
          const current = t.id === pinnedTrail?.id;
          const km = trailKmLabel(t);
          const riders = trailRiderCount(t);
          const name = trailDisplayName(t);
          const joinable = !rideSessionActive;
          return (
            <li key={t.id}
              className={`lb-glance__row lb-glance__row--trail${current ? " lb-glance__row--me" : ""}${joinable ? " lb-glance__row--joinable" : ""}`}
              aria-current={current ? "true" : undefined} aria-label={current ? `내 Trail · ${rideLabel}, ${trailRowLabel(t)}` : undefined}
              // 11-04 Chief 「지금 달리는 trail 에서 클릭하면 참여가 가능했었으나 현재는 안 된다」 —
              // 폰 가로에서 줄 끝 「합류」 단추가 오른쪽 지도 조작(맵 스타일 원)에 덮여 눌리지 않았다.
              // 줄 전체를 누르면 합류한다(단추는 키보드·접근성 이름용으로 그대로 둔다).
              onClick={joinable ? () => onJoinTrail(t.id, t.publicationId) : undefined}>
              <span className="lb-glance__outline lb-glance__trail-no">{formatTrailDisplayNumber(t.displayNumber)}</span>
              <span className={`lb-glance__outline lb-glance__name${current ? " lb-glance__outline--hero" : ""}`} title={name}>{shortTrailPlace(name)}</span>
              <span className={`lb-glance__outline lb-glance__km${current ? " lb-glance__outline--hero" : ""}`}>
                {km ?? "—"} <span className="lb-glance__km-unit">km</span>
              </span>
              {current ? (
                <span className="lb-glance__outline lb-glance__trail-status"><span className="lb-glance__live-dot" aria-hidden />내 Trail · {rideLabel}</span>
              ) : rideSessionActive ? (
                <span className="lb-glance__outline lb-glance__trail-status">{riders != null && riders > 0 ? `${riders}명` : ""}</span>
              ) : (
                <button type="button" className="lb-glance__join" title="이 Trail에 합류"
                  aria-label={`${trailRowLabel(t)} — 합류`} onClick={(e) => { e.stopPropagation(); onJoinTrail(t.id, t.publicationId); }}>
                  {riders != null && riders > 0 ? `${riders}명 · 합류` : "합류"}
                </button>
              )}
            </li>
          );
        })}
      </ol> : null}
      {loading ? <p className="lb-glance__outline lb-glance__hint" role="status">불러오는 중…</p> : null}
      {error ? <p className="lb-glance__outline lb-glance__hint" role="status" title={error}>Trail 목록을 불러오지 못했어요</p> : null}
      {empty ? (
        <p className="lb-glance__outline lb-glance__hint">
          {emptyRegionLabel ? `지금 ${emptyRegionLabel}에서 달리는 공개 Trail이 없어요` : "지금 달리는 공개 Trail이 없어요"}
          {emptyRegionLabel ? <> <button type="button" className="lb-glance__outline lb-glance__outline--link" onClick={onWiden}>세계로 넓혀 보기</button></> : null}
        </p>
      ) : null}
      {more > 0 ? <p className="lb-glance__outline lb-glance__footer">외 {more}개</p> : null}
    </>
  );
}

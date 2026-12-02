import { useEffect, useRef, useState } from "react";
import { fetchOpenTrailsForCourse } from "../../lib/trail/repo/firestoreOpenTrailListings";
import { formatTrailDisplayNumber } from "../../lib/trail/trailDisplayNumber";
import type { TrailInstance } from "../../lib/trail/trailTypes";
import { useDialogFocus } from "../ui/useDialogFocus";
import { useEscapeKeyClose } from "../ui/useEscapeKeyClose";
import "../ride/IntervalRouteConfirm.css";

type Props = {
  trailId: string;
  courseId: string;
  onSelect: (trailId: string) => void;
  onStartNew: () => void;
  onClose: () => void;
};

export function TrailFullDialog({ trailId, courseId, onSelect, onStartNew, onClose }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState<TrailInstance[] | "error" | null>(null);
  useDialogFocus(true, panelRef);
  useEscapeKeyClose(true, onClose);

  useEffect(() => {
    let active = true;
    void fetchOpenTrailsForCourse(courseId).then(
      (rows) => { if (active) setResult(rows.filter((row) => row.id !== trailId)); },
      () => { if (active) setResult("error"); },
    );
    return () => { active = false; };
  }, [courseId, trailId]);

  return (
    <div className="interval-route-confirm" role="dialog" aria-modal="true" aria-labelledby="trail-full-title">
      <button type="button" className="interval-route-confirm__scrim" aria-label="만석 안내 닫기" onClick={onClose} />
      <div className="interval-route-confirm__panel" ref={panelRef}>
        <div className="interval-route-confirm__heading"><h2 id="trail-full-title">이 Trail은 40명으로 만석입니다</h2></div>
        {Array.isArray(result) && result.length > 0 ? (
          <>
            <p>같은 코스의 다른 Trail을 선택해 주세요.</p>
            {result.map((row) => (
              <div key={row.id} className="interval-route-confirm__actions">
                <button type="button" onClick={() => onSelect(row.id)}>
                  Trail {formatTrailDisplayNumber(row.displayNumber)} 선택
                </button>
              </div>
            ))}
          </>
        ) : (
          <p role="status">{result === null ? "같은 코스의 Trail을 찾고 있습니다." :
            result === "error" ? "다른 Trail을 불러오지 못했습니다." : "같은 코스에 다른 공개 Trail이 없습니다."}</p>
        )}
        <div className="interval-route-confirm__actions">
          <button type="button" onClick={onClose}>닫기</button>
          <button type="button" className="interval-route-confirm__primary" onClick={onStartNew}>새 Trail에서 시작</button>
        </div>
      </div>
    </div>
  );
}

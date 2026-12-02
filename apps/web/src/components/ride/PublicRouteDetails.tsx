import { useEffect, useRef, useState, type FormEvent } from "react";
import type { User } from "firebase/auth";
import type { PublishedPublicCourseSummary } from "../../lib/route/repo/firestoreCourses";
import { isRouteReviewer } from "../../lib/route/repo/publicRouteRequests";
import { PublicRouteTitleConflict } from "../../lib/route/repo/renamePublicRoute";

export function PublicRouteDetails({ course, user, onBack, onRename }: {
  course: PublishedPublicCourseSummary;
  user: User | null;
  onBack: () => void;
  onRename?: (course: PublishedPublicCourseSummary, expectedTitle: string, title: string) => Promise<string>;
}) {
  const [reviewerUid, setReviewerUid] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ title: string; expectedTitle: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const ownsPublication = Boolean(user && course.applicantUid === user.uid);

  useEffect(() => {
    if (!user || ownsPublication || !onRename) return;
    let cancelled = false;
    void isRouteReviewer(user).then((allowed) => {
      if (!cancelled) setReviewerUid(allowed ? user.uid : null);
    });
    return () => { cancelled = true; };
  }, [user, ownsPublication, onRename]);

  const canRename = Boolean(onRename && user && (ownsPublication || reviewerUid === user.uid));
  const editing = canRename && draft !== null;
  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canRename || !draft || !onRename || saving) return;
    setError("");
    setSaving(true);
    try {
      await onRename(course, draft.expectedTitle, draft.title);
      setDraft(null);
      setNotice("공개 이름을 저장했어요.");
    } catch (cause) {
      if (cause instanceof PublicRouteTitleConflict) {
        setDraft({ ...draft, expectedTitle: cause.currentTitle });
      }
      setError(cause instanceof Error ? cause.message : "공개 이름을 저장하지 못했어요.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="oc-modal__public-detail" aria-labelledby="public-route-detail-name">
      <button type="button" className="oc-modal__detail-action" onClick={onBack}>목록으로</button>
      <h3 id="public-route-detail-name">{course.title}</h3>
      <dl className="oc-modal__detail-meta">
        <div><dt>등록자</dt><dd>{course.publisherNickname ?? "등록자 정보 없음"}</dd></div>
        <div><dt>거리</dt><dd>{(course.distanceMeters / 1000).toFixed(2)} km</dd></div>
      </dl>
      {canRename && (draft ? (
        <form className="oc-modal__detail-form" onSubmit={(event) => void save(event)}>
          <label htmlFor="public-route-name-input">공개 이름</label>
          <input
            ref={inputRef}
            id="public-route-name-input"
            required
            maxLength={80}
            value={draft.title}
            disabled={saving}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          />
          <div className="oc-modal__detail-buttons">
            <button className="oc-modal__detail-action" type="submit" disabled={saving || !draft.title.trim()}>
              {saving ? "저장 중…" : "저장"}
            </button>
            <button className="oc-modal__detail-action" type="button" disabled={saving} onClick={() => {
              setDraft(null);
              setError("");
            }}>취소</button>
          </div>
          {error && <p className="oc-modal__error" role="alert">{error}</p>}
        </form>
      ) : (
        <button className="oc-modal__detail-action" type="button" onClick={() => {
          setNotice("");
          setDraft({ title: course.title, expectedTitle: course.title });
        }}>공개 이름 수정</button>
      ))}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}

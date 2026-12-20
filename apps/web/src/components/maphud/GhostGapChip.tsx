import type { GhostChipView } from "../../lib/ride/ghost/ghostTrack";
import "./GhostGapChip.css";

/** 고스트(지난번의 나) 아이콘 — 지도 위 라벨·고도 막대 동그라미와 같은 푸른 계열 */
function GhostIcon() {
  return (
    <svg className="hud-ghost-gap__icon" width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.5c-4.4 0-7.5 3.3-7.5 7.6v10.9l2.5-1.8 2.5 1.8 2.5-1.8 2.5 1.8 2.5-1.8 2.5 1.8V10.1c0-4.3-3.1-7.6-7.5-7.6z"
        fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="9.4" cy="10" r="1.5" fill="#fff" />
      <circle cx="14.6" cy="10" r="1.5" fill="#fff" />
    </svg>
  );
}

/** 「지난번보다 8초 늦어요 · 앞 31 m」 — 주행 지표 아래 빈 자리(시안 1Azu7o4s) */
export function GhostGapChip({ view }: { view: GhostChipView }) {
  return (
    <div className={`hud-ghost-gap hud-ghost-gap--${view.tone}`} role="status" aria-label="지난번 주행과 비교"
      data-testid="ghost-gap-chip">
      <GhostIcon />
      <span className="hud-ghost-gap__text">{view.text}</span>
      <span className="hud-ghost-gap__distance">{view.distance}</span>
    </div>
  );
}

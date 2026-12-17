import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { RideIntervalView } from "../../lib/ride/rideInterval";
import { detectIntervalCelebration } from "../../lib/ride/intervalCelebration";
import { playCelebrationSound } from "../../lib/ride/celebrationSound";
import "./IntervalCompleteCelebration.css";

/**
 * 인터벌 완주 연출(Chief 2026-12-17 승인 시안 B):
 * 충격파 → 「인터벌 완주」 + 사실 한 줄 → 양쪽 아래 색종이 분수 → 위로 접히며 사라짐(약 5초).
 * 그 뒤의 말은 기존 코칭 자리의 「인터벌 완료!」 응원이 이어받는다.
 *
 * 앱 최상위에 둔다 — 간편 인터벌은 완주와 함께 주행이 끝나(고정 88) 인터벌 패널이 먼저 사라지기 때문.
 * 화면 누름은 막지 않는다(pointer-events: none).
 */
const SHOW_MS = 5_200;
const REDUCED_SHOW_MS = 2_600;
const COLORS = ["#2457d6", "#52c9ff", "#6ee7a0", "#ffffff", "#ff3dce"];

/** 색종이 48조각: 왼쪽·오른쪽 아래 모서리에서 번갈아 솟는다. 위치·지연은 고정값(매번 같은 모양). */
const PIECES = Array.from({ length: 48 }, (_, i) => {
  const left = i % 2 === 0;
  const k = Math.floor(i / 2);
  return {
    left,
    style: {
      width: `${6 + (k % 3) * 2}px`,
      height: `${10 + (k % 2) * 4}px`,
      background: COLORS[k % COLORS.length],
      animationDelay: `${750 + ((k * 71) % 700)}ms`,
      "--dx": `${(80 + ((k * 47) % 210)) * (left ? 1 : -1)}px`,
      "--dy": `${-(165 + ((k * 61) % 150))}px`,
      "--rot": `${200 + k * 41}deg`,
    } as CSSProperties,
  };
});

type Burst = { key: number; facts: string; x: number; y: number; reduced: boolean };

function burstOrigin(): { x: number; y: number } {
  const el = document.querySelector(".ride-interval-hud__time, .ride-interval-hud__progress, .ride-interval-hud");
  const r = el?.getBoundingClientRect();
  if (!r || r.width === 0) return { x: 120, y: 120 };
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/**
 * soundEnabled: 주행 설정 「효과음」(기본 꺼짐)을 따른다(Chief 12-18). 반복 완료 「딩-동」도 여기서 낸다 —
 * 반복 칩(RideIntervalHud)은 화면만 맡는다.
 */
export function IntervalCompleteCelebration({ view, soundEnabled }: { view: RideIntervalView | null; soundEnabled: boolean }) {
  const prevRef = useRef<RideIntervalView | null>(null);
  const soundRef = useRef(soundEnabled);
  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);
  const [burst, setBurst] = useState<Burst | null>(null);

  useEffect(() => {
    const found = detectIntervalCelebration(prevRef.current, view);
    prevRef.current = view;
    if (found?.kind === "repeat" && soundRef.current) playCelebrationSound("intervalRepeat");
    if (found?.kind !== "complete") return;
    if (soundRef.current) playCelebrationSound("intervalComplete");
    const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setBurst((b) => ({ key: (b?.key ?? 0) + 1, facts: found.facts, reduced, ...burstOrigin() }));
  }, [view]);

  useEffect(() => {
    if (!burst) return;
    const t = setTimeout(() => setBurst(null), burst.reduced ? REDUCED_SHOW_MS : SHOW_MS);
    return () => clearTimeout(t);
  }, [burst]);

  if (!burst) return null;
  return (
    <div key={burst.key} className="interval-complete-fx" data-reduced={burst.reduced} aria-hidden="true">
      <span className="interval-complete-fx__shock" style={{ left: burst.x, top: burst.y }} />
      {PIECES.map((p, i) => (
        <i key={i} className="interval-complete-fx__piece" data-side={p.left ? "left" : "right"} style={p.style} />
      ))}
      <div className="interval-complete-fx__banner">
        <b className="interval-complete-fx__title">인터벌 완주</b>
        <span className="interval-complete-fx__facts">{burst.facts}</span>
      </div>
    </div>
  );
}

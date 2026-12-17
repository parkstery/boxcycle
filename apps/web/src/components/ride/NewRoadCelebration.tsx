import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MutableRefObject } from "react";
import type { LineStringGeometry } from "../../lib/geo/geo";
import { playCelebrationSound } from "../../lib/ride/celebrationSound";
import { easeInOutCubic, easeOutCubic, NEW_ROAD_FX, newRoadMilestone, pickHeroSpot, type HeroSpot } from "../../lib/ride/newRoadCelebration";
import type { MapProjector } from "../map/useMapProjector";
import "./NewRoadCelebration.css";

/**
 * 새 도로가 내 도로가 되는 순간(Chief 2026-12-17 승인 시안 A v2) — 주행 결과 카드보다 먼저 약 6초.
 * 지도가 밤처럼 어두워지고, 혜성이 이번에 처음 달린 도로를 따라 불을 붙이며 달린다 → 끝점 섬광·충격파
 * → 「+0.44 km」가 크게 올라가고 「내 도로」 도장 쾅(흔들림·진동) → 내 도로망 합계·다음 이정표 막대 → 결과 카드.
 * 소리가 함께 난다(celebrationSound). 화면을 누르면 바로 결과 카드로 건너뛴다.
 *
 * 도로는 매 프레임 지도 좌표 → 화면 좌표로 다시 그린다(종료 카메라가 움직여도 도로를 따라간다).
 */
type Props = {
  geometry: readonly LineStringGeometry[];
  newMeters: number;
  /** 이번 주행 전 내 도로망(m). 모르면 합계·막대 줄을 그리지 않는다. */
  beforeTotalMeters: number | null;
  projectorRef: MutableRefObject<MapProjector | null>;
  /** 주행 설정 「효과음」(기본 꺼짐)을 따른다(Chief 12-18). 연출 시작 때 값으로 정한다. */
  soundEnabled: boolean;
  onDone: () => void;
};

const PINK = "#FF3DCE";
const SPARK_COLORS = [PINK, "#ffffff", "#52C9FF", "#6EE7A0"];

type Pt = { x: number; y: number };

function projectAll(geometry: readonly LineStringGeometry[], project: MapProjector): Pt[][] {
  const out: Pt[][] = [];
  for (const g of geometry) {
    const pts: Pt[] = [];
    for (const c of g.coordinates) {
      const p = project(c);
      if (p) pts.push(p);
    }
    if (pts.length >= 2) out.push(pts);
  }
  return out;
}

/** 앞에서부터 `upTo` px 까지의 경로를 그린다. 끝 지점을 돌려준다. */
function tracePath(ctx: CanvasRenderingContext2D, lines: Pt[][], upTo: number): Pt | null {
  let left = upTo;
  let end: Pt | null = null;
  ctx.beginPath();
  for (const pts of lines) {
    if (left <= 0) break;
    ctx.moveTo(pts[0].x, pts[0].y);
    end = pts[0];
    for (let i = 1; i < pts.length; i += 1) {
      const a = pts[i - 1];
      const b = pts[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len >= left) {
        const k = len > 0 ? left / len : 0;
        end = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
        ctx.lineTo(end.x, end.y);
        left = 0;
        break;
      }
      ctx.lineTo(b.x, b.y);
      end = b;
      left -= len;
    }
  }
  return end;
}

function totalLength(lines: Pt[][]): number {
  let sum = 0;
  for (const pts of lines) for (let i = 1; i < pts.length; i += 1) sum += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return sum;
}

function pointAt(lines: Pt[][], at: number): Pt | null {
  let left = Math.max(0, at);
  let last: Pt | null = null;
  for (const pts of lines) {
    for (let i = 1; i < pts.length; i += 1) {
      const a = pts[i - 1];
      const b = pts[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len >= left) {
        const k = len > 0 ? left / len : 0;
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      }
      left -= len;
      last = b;
    }
  }
  return last;
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * 한 프레임. 어둡게 하기·섬광은 CSS(합성기)가 맡고, 캔버스는 도로·혜성·충격파만 그린다.
 * 빛 번짐은 shadowBlur 대신 굵기·투명도가 다른 겹선으로 — 폰 발열·주 스레드 부담을 줄인다.
 */
function drawFrame(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, lines: Pt[][]): void {
  const fx = NEW_ROAD_FX;
  ctx.clearRect(0, 0, w, h);
  const fade = t < fx.fadeStart ? 1 : Math.max(0, 1 - (t - fx.fadeStart) / (fx.done - fx.fadeStart));
  const L = totalLength(lines);
  if (L <= 0 || t < fx.drawStart) return;
  const drawn = L * easeInOutCubic((t - fx.drawStart) / (fx.drawEnd - fx.drawStart));
  const breathe = t > fx.drawEnd ? Math.sin(((t - fx.drawEnd) / 800) * Math.PI) ** 2 : 0;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const passes: [string, number][] = [
    ["rgba(255,61,206,0.12)", 34 + breathe * 18],
    ["rgba(255,61,206,0.28)", 20 + breathe * 8],
    [PINK, 7],
    ["rgba(255,255,255,0.92)", 2.5],
  ];
  ctx.globalAlpha = fade;
  for (const [color, width] of passes) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    tracePath(ctx, lines, drawn);
    ctx.stroke();
  }
  // 혜성 머리와 꼬리
  if (t < fx.drawEnd + 60) {
    for (let k = 6; k >= 0; k -= 1) {
      const p = pointAt(lines, drawn - k * 11);
      if (!p) continue;
      ctx.globalAlpha = fade * (1 - k * 0.12);
      ctx.fillStyle = "rgba(255,61,206,0.3)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 16 - k * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = k === 0 ? "#ffffff" : PINK;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8 - k, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // 끝점 충격파·불꽃
  const end = pointAt(lines, L);
  if (end && t >= fx.burst && t < fx.burst + 1200) {
    const u = (t - fx.burst) / 1100;
    ctx.globalAlpha = Math.max(0, 1 - u);
    ctx.strokeStyle = PINK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(end.x, end.y, 20 + Math.max(w, h) * 0.55 * easeOutCubic(u), 0, Math.PI * 2);
    ctx.stroke();
    const v = Math.min(1, (t - fx.burst) / 1000);
    ctx.globalAlpha = Math.max(0, 1 - v);
    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * Math.PI * 2;
      const d = (70 + (i % 4) * 30) * easeOutCubic(v);
      ctx.fillStyle = SPARK_COLORS[i % SPARK_COLORS.length];
      ctx.beginPath();
      ctx.arc(end.x + Math.cos(a) * d, end.y + Math.sin(a) * d, 4 * (1 - v * 0.7), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

export function NewRoadCelebration({ geometry, newMeters, beforeTotalMeters, projectorRef, soundEnabled, onDone }: Props) {
  const fx = NEW_ROAD_FX;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const geometryRef = useRef(geometry);
  const onDoneRef = useRef(onDone);
  const [withSound] = useState(soundEnabled);
  useLayoutEffect(() => {
    geometryRef.current = geometry;
    onDoneRef.current = onDone;
  });
  const [reduced] = useState(prefersReducedMotion);
  const [count, setCount] = useState(() => (reduced ? 1 : 0));
  const [spot, setSpot] = useState<HeroSpot>("center");

  useEffect(() => {
    const stopSound = withSound ? playCelebrationSound("newRoad") : () => {};
    const vibrate = window.setTimeout(() => {
      try { navigator.vibrate?.(45); } catch { /* 지원 안 함 */ }
    }, fx.stamp);
    let raf = 0;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      onDoneRef.current();
    };
    const start = performance.now();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d") ?? null;
    let lastCount = -1;
    const frame = (now: number) => {
      const t = now - start;
      if (t >= fx.done) {
        finish();
        return;
      }
      if (canvas && ctx && !reduced) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = window.innerWidth;
        const h = window.innerHeight;
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const project = projectorRef.current;
        const lines = project ? projectAll(geometryRef.current, project) : [];
        drawFrame(ctx, w, h, t, lines);
        // 숫자가 뜨기 전까지만 자리를 고른다 — 뜬 뒤에는 움직이지 않는다.
        if (t < fx.hero) setSpot(pickHeroSpot(lines, w, h));
      }
      if (!reduced) {
        const c = Math.round(easeOutCubic((t - fx.hero) / fx.countMs) * 100) / 100;
        if (c !== lastCount) {
          lastCount = c;
          setCount(c);
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(vibrate);
      stopSound();
    };
  }, [fx, projectorRef, reduced, withSound]);

  const newKm = newMeters / 1000;
  const shownKm = (newKm * count).toFixed(2);
  const before = beforeTotalMeters;
  const milestone = before != null ? newRoadMilestone(before, newMeters) : null;
  const totalKm = before != null ? ((before + newMeters * count) / 1000).toFixed(2) : null;

  return (
    <div className="new-road-fx" data-reduced={reduced} data-spot={spot}>
      <canvas ref={canvasRef} className="new-road-fx__canvas" aria-hidden="true" />
      <div className="new-road-fx__flash" aria-hidden="true" />
      <div className="new-road-fx__hero" aria-hidden="true">
        <div className="new-road-fx__num-row">
          <span className="new-road-fx__num">+{shownKm}</span>
          <span className="new-road-fx__unit">km</span>
          <span className="new-road-fx__stamp">내 도로</span>
        </div>
        {milestone && totalKm ? (
          <div className="new-road-fx__total">
            <span className="new-road-fx__total-line">내 도로망 <b>{totalKm}</b> km</span>
            <span className="new-road-fx__bar">
              <i style={{ width: `${(milestone.toRatio * 100).toFixed(1)}%`, "--from": milestone.toRatio > 0 ? (milestone.fromRatio / milestone.toRatio).toFixed(3) : "0" } as CSSProperties} />
            </span>
            <span className="new-road-fx__next">{milestone.nextKm} km 까지 {milestone.leftKm.toFixed(2)} km</span>
          </div>
        ) : null}
      </div>
      <p className="new-road-fx__sr" role="status">내 도로가 되었어요. 새 도로 {newKm.toFixed(2)} km</p>
      <button type="button" className="new-road-fx__skip" aria-label="연출 건너뛰기" onClick={() => onDoneRef.current()} />
    </div>
  );
}

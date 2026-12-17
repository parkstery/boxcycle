/**
 * 새 도로 연출(Chief 2026-12-17 승인 시안 A v2)의 숫자 — 순수 함수.
 * 시안: https://claude.ai/artifact/YJzZMMm9L1fchXriCHJYRn
 *
 * 연출 순서(ms, 시작 기준): 지도 어둡게 0 → 새 도로에 불 붙이며 달림 400~2200 → 끝점 섬광·충격파 2200
 * → 「+0.44 km」 2300(1.1초 동안 올라감) → 「내 도로」 도장 2900 → 내 도로망 합계·다음 목표 막대 3400
 * → 사라짐 5200~5800 → 결과 카드.
 */
export const NEW_ROAD_FX = {
  drawStart: 400,
  drawEnd: 2200,
  burst: 2200,
  hero: 2300,
  countMs: 1100,
  stamp: 2900,
  bar: 3400,
  fadeStart: 5200,
  done: 5800,
} as const;

/** 화면에 「+0.00 km」로 보이지 않는 최소 새 도로(10 m) — 그보다 짧으면 연출하지 않는다. */
export const NEW_ROAD_FX_MIN_METERS = 10;

/** 다음 이정표 간격: 10 km 전 1 km · 100 km 전 10 km · 1,000 km 전 50 km · 그 뒤 100 km. */
export function milestoneStepKm(km: number): number {
  if (km < 10) return 1;
  if (km < 100) return 10;
  if (km < 1000) return 50;
  return 100;
}

export type NewRoadMilestone = {
  /** 다음 이정표(km) */
  nextKm: number;
  /** 다음 이정표까지 남은 km */
  leftKm: number;
  /** 막대 시작·끝 비율(0~1) — 이번 주행 전 → 후. 이정표를 넘었으면 0에서 시작. */
  fromRatio: number;
  toRatio: number;
};

export function newRoadMilestone(beforeMeters: number, newMeters: number): NewRoadMilestone {
  const beforeKm = Math.max(0, beforeMeters) / 1000;
  const afterKm = beforeKm + Math.max(0, newMeters) / 1000;
  const step = milestoneStepKm(afterKm);
  const nextKm = (Math.floor(afterKm / step + 1e-9) + 1) * step;
  const base = nextKm - step;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return {
    nextKm,
    leftKm: Math.max(0, nextKm - afterKm),
    fromRatio: beforeKm < base ? 0 : clamp((beforeKm - base) / step),
    toRatio: clamp((afterKm - base) / step),
  };
}

/** 0~1 → 감속(끝에서 천천히). */
export function easeOutCubic(t: number): number {
  const k = Math.min(1, Math.max(0, t));
  return 1 - (1 - k) ** 3;
}

/** 0~1 → 가속 후 감속. */
export function easeInOutCubic(t: number): number {
  const k = Math.min(1, Math.max(0, t));
  return k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
}

export type HeroSpot = "right" | "left" | "top" | "bottom" | "center";

/**
 * 큰 숫자가 빛나는 새 도로를 가리지 않게 — 도로 화면 범위와 덜 겹치는 쪽에 둔다(오른쪽 우선).
 * 숫자 묶음 크기는 대략 화면 폭 44%·높이 46%로 본다.
 */
export function pickHeroSpot(lines: readonly { x: number; y: number }[][], w: number, h: number): HeroSpot {
  if (lines.length === 0) return "center";
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const pts of lines) for (const p of pts) {
    x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
  }
  const pad = 24;
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const bw = w * 0.44, bh = h * 0.46;
  const boxes: Record<Exclude<HeroSpot, "center">, [number, number]> = {
    right: [w * 0.75, h * 0.5], left: [w * 0.25, h * 0.5], top: [w * 0.5, h * 0.3], bottom: [w * 0.5, h * 0.72],
  };
  let best: HeroSpot = "right";
  let bestArea = Infinity;
  for (const spot of ["right", "left", "top", "bottom"] as const) {
    const [cx, cy] = boxes[spot];
    const ox = Math.max(0, Math.min(x1, cx + bw / 2) - Math.max(x0, cx - bw / 2));
    const oy = Math.max(0, Math.min(y1, cy + bh / 2) - Math.max(y0, cy - bh / 2));
    if (ox * oy < bestArea - 1) { best = spot; bestArea = ox * oy; }
  }
  return best;
}

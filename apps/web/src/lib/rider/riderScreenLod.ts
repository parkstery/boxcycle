/** 보수적인 자전거+라이더 경계(m). 제스처·스프린트까지 포함한다. */
const RIDER_BOUNDS = [[-1.4, 1.4], [-0.2, 2.4], [-1, 1]] as const;

export type RiderScreenBounds = { visible: boolean; sizePx: number | null };

/** Mapbox 투영 × 라이더 로컬 변환. CSS px로 판단하여 DPR과 독립적이다. */
export function projectRiderScreenBounds(
  matrix: ArrayLike<number>, width: number, height: number,
): RiderScreenBounds {
  if (!(width > 0 && height > 0)) return { visible: true, sizePx: null };
  const corners: number[][] = [];
  for (const x of RIDER_BOUNDS[0]) for (const y of RIDER_BOUNDS[1]) for (const z of RIDER_BOUNDS[2]) {
    corners.push([
      matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
      matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
      matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14],
      matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15],
    ]);
  }
  if (corners.some((p) => p.some((v) => !Number.isFinite(v)))) return { visible: true, sizePx: null };
  // 같은 clip plane 바깥에 경계 전체가 있을 때만 생략한다. 가장자리 일부는 유지.
  for (let axis = 0; axis < 3; axis++) {
    if (corners.every((p) => p[axis] < -p[3]) || corners.every((p) => p[axis] > p[3])) {
      return { visible: false, sizePx: 0 };
    }
  }
  // 근평면을 가로지르면 크기 추정이 불안정하므로 상세 모델 유지.
  if (corners.some((p) => p[3] <= 0 || p[2] <= -p[3])) return { visible: true, sizePx: null };
  const xs = corners.map((p) => p[0] / p[3]);
  const ys = corners.map((p) => p[1] / p[3]);
  return {
    visible: true,
    sizePx: Math.max((Math.max(...xs) - Math.min(...xs)) * width / 2,
      (Math.max(...ys) - Math.min(...ys)) * height / 2),
  };
}

/** 24px 아래에서 정적 모델, 32px 위에서 상세 모델 복귀. 경계 왕복 깜빡임 방지. */
export function shouldAnimateScreenRider(sizePx: number | null, wasDetailed: boolean): boolean {
  if (sizePx == null || !Number.isFinite(sizePx)) return true;
  return sizePx >= (wasDetailed ? 24 : 32);
}

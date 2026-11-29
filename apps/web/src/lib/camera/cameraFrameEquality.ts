type CameraFrame = {
  center: readonly [number, number]; bearing: number; pitch: number; zoom: number;
};

/** 화면에서 구별할 수 없는 수렴 꼬리에서 jumpTo 반복 방지. 실제 지도와 누적 비교한다. */
export function cameraFramesEqual(a: CameraFrame, b: CameraFrame): boolean {
  const bearingDelta = ((a.bearing - b.bearing + 540) % 360 + 360) % 360 - 180;
  return Math.abs(a.center[0] - b.center[0]) < 1e-10 &&
    Math.abs(a.center[1] - b.center[1]) < 1e-10 &&
    Math.abs(bearingDelta) < 1e-4 && Math.abs(a.pitch - b.pitch) < 1e-5 &&
    Math.abs(a.zoom - b.zoom) < 1e-6;
}

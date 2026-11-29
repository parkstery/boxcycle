import assert from "node:assert/strict";
import test from "node:test";
import { Matrix4, PerspectiveCamera } from "three";
import { projectRiderScreenBounds, shouldAnimateScreenRider } from "../../src/lib/rider/riderScreenLod.ts";

function bounds(x: number, z: number, w = 800, h = 360) {
  const camera = new PerspectiveCamera(45, w / h, 0.1, 1000);
  camera.position.set(0, 1, 0);
  camera.updateMatrixWorld();
  const matrix = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse)
    .multiply(new Matrix4().makeTranslation(x, 0, z));
  return projectRiderScreenBounds(matrix.elements, w, h);
}

test("같은 지도 줌에서도 화면 가까운 동행은 상세·먼 동행은 정적", () => {
  const near = bounds(0, -8), far = bounds(0, -150);
  assert.equal(near.visible, true);
  assert.equal(far.visible, true);
  assert.equal(shouldAnimateScreenRider(near.sizePx, true), true);
  assert.equal(shouldAnimateScreenRider(far.sizePx, true), false);
});

test("화면 밖/뒤/원평면 밖은 생략, 화면 가장자리에 걸친 모델·근평면 교차는 보존", () => {
  assert.equal(bounds(100, -10).visible, false);
  assert.equal(bounds(0, 10).visible, false);
  assert.equal(bounds(0, -2000).visible, false);
  assert.equal(bounds(9, -10).visible, true);
  assert.equal(bounds(0, -0.5).visible, true);
  assert.equal(bounds(0, -0.5).sizePx, null);
});

test("상세도 24~32px 이력 유지, 모르는 투영은 상세 유지", () => {
  assert.equal(shouldAnimateScreenRider(23, true), false);
  assert.equal(shouldAnimateScreenRider(28, true), true);
  assert.equal(shouldAnimateScreenRider(28, false), false);
  assert.equal(shouldAnimateScreenRider(32, false), true);
  assert.equal(shouldAnimateScreenRider(null, false), true);
  assert.equal(shouldAnimateScreenRider(NaN, false), true);
  assert.deepEqual(projectRiderScreenBounds(new Matrix4().elements, 0, 0), { visible: true, sizePx: null });
});

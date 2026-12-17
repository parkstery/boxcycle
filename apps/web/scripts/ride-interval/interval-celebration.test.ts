import assert from "node:assert/strict";
import test from "node:test";
import { getRideIntervalView } from "../../src/lib/ride/rideInterval.ts";
import { detectIntervalCelebration, intervalCompleteFacts } from "../../src/lib/ride/intervalCelebration.ts";

// 준비 60초 → (운동 30 + 회복 30) × 3 → 마무리 60초 = 300초
const config = { highSec: 30, lowSec: 30, repeats: 3, warmupSec: 60, cooldownSec: 60, rounds: 1, roundRestSec: 0 };
const at = (sec: number) => getRideIntervalView(sec * 1000, config);

test("운동+회복 한 사이클을 마친 순간 「N/M회 완료」", () => {
  assert.deepEqual(detectIntervalCelebration(at(119.8), at(120.1)), { kind: "repeat", label: "1/3회 완료" });
  assert.deepEqual(detectIntervalCelebration(at(179.9), at(180.2)), { kind: "repeat", label: "2/3회 완료" });
  // 마지막 사이클 → 마무리
  assert.deepEqual(detectIntervalCelebration(at(239.9), at(240.3)), { kind: "repeat", label: "3/3회 완료" });
});

test("운동 → 회복, 준비 → 운동, 같은 단계 안에서는 연출하지 않는다", () => {
  assert.equal(detectIntervalCelebration(at(89.9), at(90.1)), null);
  assert.equal(detectIntervalCelebration(at(59.9), at(60.1)), null);
  assert.equal(detectIntervalCelebration(at(100), at(101)), null);
});

test("프로그램을 끝낸 순간 완주 + 사실 한 줄", () => {
  const got = detectIntervalCelebration(at(299.9), at(300.2));
  assert.deepEqual(got, { kind: "complete", facts: "5분 · 3회 · 고강도 합계 1분 30초" });
  // 완주 뒤에는 다시 터지지 않는다
  assert.equal(detectIntervalCelebration(at(300.2), at(301)), null);
});

test("마무리 없이 마지막 회복에서 바로 끝나도 완주만 한 번", () => {
  const noCool = { ...config, cooldownSec: 0 };
  const a = getRideIntervalView(239_900, noCool);
  const b = getRideIntervalView(240_200, noCool);
  assert.equal(detectIntervalCelebration(a, b)?.kind, "complete");
});

test("시간이 크게 건너뛰면(복귀·복원) 연출하지 않는다", () => {
  assert.equal(detectIntervalCelebration(at(110), at(130)), null);
  assert.equal(detectIntervalCelebration(at(200), at(400)), null);
  assert.equal(detectIntervalCelebration(at(130), at(120)), null);
  assert.equal(detectIntervalCelebration(null, at(120)), null);
});

test("설정이 바뀐 두 view 는 비교하지 않는다", () => {
  const other = getRideIntervalView(120_100, { ...config, repeats: 4 });
  assert.equal(detectIntervalCelebration(at(119.8), other), null);
});

test("사실 한 줄 — 세트·초 단위", () => {
  const sets = getRideIntervalView(0, { highSec: 40, lowSec: 20, repeats: 4, warmupSec: 0, cooldownSec: 0, rounds: 2, roundRestSec: 60 });
  assert.equal(intervalCompleteFacts(sets), "9분 · 8회 · 고강도 합계 5분 20초");
});

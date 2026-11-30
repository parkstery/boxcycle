import assert from "node:assert/strict";
import test from "node:test";
import { RideHalfwayCheer } from "../../src/lib/riderPrototype/rideHalfwayCheer.ts";
import { RiderRidePostureFollow, RIDER_RIDE_POSTURE_BLEND_MS } from "../../src/lib/riderPrototype/riderRidePosture.ts";

test("5km 경로에서 누적 거리의 절반을 통과하면 세션당 한 번 예약한다", () => {
  const ride = new RideHalfwayCheer();
  ride.update("running", 5000, 2400, 2499, 200);
  assert.equal(ride.read(200), undefined);
  ride.update("running", 5000, 2400, 2500, 300);
  const cheer = ride.read(300);
  assert.ok(cheer);
  assert.equal(cheer.sample(300, true, 2.7), 0);
  assert.equal(ride.read(3000), undefined);
  ride.update("running", 5000, 2400, 2501, 3100);
  assert.equal(ride.read(3100), undefined);
  ride.update("idle", 5000, 2400, 2501, 3200);
  ride.update("running", 5000, 0, 2501, 3300);
  assert.ok(ride.read(3300));
});

test("5km 미만이거나 유효하지 않은 경로는 절반 응원을 예약하지 않는다", () => {
  for (const length of [undefined, 0, -1, Infinity, NaN, 1000, 4999]) {
    const ride = new RideHalfwayCheer();
    ride.update("running", length, 0, 2500, 100);
    assert.equal(ride.read(100), undefined);
  }
});

test("절반부터 또는 그 이후 이어 달리기와 일시정지 중 지난 절반은 재생하지 않는다", () => {
  for (const offset of [2500, 2600]) {
    const ride = new RideHalfwayCheer();
    ride.update("running", 5000, offset, offset + 1, 0);
    assert.equal(ride.read(0), undefined);
  }
  const ride = new RideHalfwayCheer();
  ride.update("running", 5000, 0, 2499, 100);
  ride.update("paused", 5000, 0, 2500, 200);
  ride.update("running", 5000, 0, 2501, 300);
  assert.equal(ride.read(300), undefined);
});

test("Sprint·Aero가 Hoods에 도착한 뒤 클립이 시작되고 최신 자동 자세로 전환한다", () => {
  for (const [initial, latest] of [
    ["Ride_Sprint", "Ride_Sprint"],
    ["Ride_Aero", "Ride_Aero"],
    ["Ride_Sprint", "Ride_Aero"],
    ["Ride_Aero", "Ride_Hoods"],
  ] as const) {
    const ride = new RideHalfwayCheer();
    const postures = new RiderRidePostureFollow();
    postures.update("self", initial, 0);
    ride.update("running", 6000, 0, 3000, 100);
    const cheer = ride.read(100)!;
    const sample = (nowMs: number) => {
      const posture = postures.update("self", ride.read(nowMs) ? undefined : latest, nowMs);
      const elapsed = cheer.sample(nowMs, posture.to === "Ride_Hoods" && posture.amount === 1, 2.7);
      return { posture, elapsed };
    };
    assert.equal(sample(100).elapsed, null);
    assert.equal(sample(100 + RIDER_RIDE_POSTURE_BLEND_MS - 1).elapsed, null);
    assert.equal(sample(100 + RIDER_RIDE_POSTURE_BLEND_MS).elapsed, 0);
    assert.equal(sample(1000).elapsed, 0.3);
    const ended = sample(3400);
    assert.equal(ended.elapsed, null);
    assert.deepEqual(ended.posture, { from: "Ride_Hoods", to: latest, amount: latest === "Ride_Hoods" ? 1 : 0 });
  }
});

test("일시정지·종료가 재생과 대기를 취소하고, 기존 인사 뒤 시작할 기한을 둔다", () => {
  for (const status of ["paused", "idle"] as const) {
    const ride = new RideHalfwayCheer();
    ride.update("running", 5000, 0, 2500, 100);
    const cheer = ride.read(100)!;
    cheer.sample(100, true, 2.7);
    ride.update(status, 5000, 0, 2510, 200);
    assert.equal(cheer.sample(200, true, 2.7), null);
    assert.equal(ride.read(200), undefined);
    if (status === "paused") {
      ride.update("running", 5000, 0, 2510, 300);
      assert.equal(ride.read(300), undefined);
    }
  }
  const ride = new RideHalfwayCheer();
  ride.update("running", 5000, 0, 2500, 100);
  const cheer = ride.read(100)!;
  cheer.interruptPlayback();
  assert.ok(ride.read(4100 - 1));
  assert.equal(ride.read(4100), undefined);
  assert.equal(cheer.sample(4100, true, 2.7), null);

  ride.update("idle", 5000, 0, 2500, 4200);
  ride.update("running", 5000, 0, 2500, 4300);
  const next = ride.read(4300)!;
  assert.equal(next.sample(7300, true, 2.7), 0);
  next.interruptPlayback();
  assert.equal(ride.read(7301), undefined);
});

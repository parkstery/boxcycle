import assert from "node:assert/strict";
import test from "node:test";
import { AutomaticRidePosture } from "../../src/lib/riderPrototype/automaticRidePosture.ts";
import { cadenceRpmToVirtualSpeedKmh } from "../../src/lib/sensor/cadenceRideInput.ts";

function fixture(fitness: ConstructorParameters<typeof AutomaticRidePosture>[0] = null) {
  const policy = new AutomaticRidePosture(fitness, 30);
  let at = 0;
  return {
    policy,
    move(rpm: number, seconds: number, speed = cadenceRpmToVirtualSpeedKmh(rpm)) {
      const poses = [];
      for (let i = 0; i < seconds * 2; i++) {
        poses.push(policy.sample(at, rpm, speed));
        at += 500;
      }
      return poses;
    },
    gap(ms: number) { at += ms; },
  };
}

test("평소 케이던스와 체력 단계에 따라 같은 가속에서 Sprint 진입이 달라진다", () => {
  function accelerate(baseline: number, fitness: ConstructorParameters<typeof AutomaticRidePosture>[0]) {
    const ride = fixture(fitness);
    assert.ok(ride.move(baseline, 30).every((pose) => pose === "Ride_Hoods"));
    return [91, 94, 97, 99, 101, 102, 103, 103]
      .flatMap((rpm) => ride.move(rpm, 0.5));
  }
  assert.ok(accelerate(80, "very-light").includes("Ride_Sprint"));
  assert.ok(accelerate(80, null).includes("Ride_Sprint"));
  assert.ok(!accelerate(80, "very-hard").includes("Ride_Sprint"));
  assert.ok(!accelerate(90, null).includes("Ride_Sprint"));
});

test("한 표본의 급등은 Sprint를 발동하지 않고 고속 순항은 5초 이어진 뒤 Aero로 전환한다", () => {
  const ride = fixture();
  ride.move(70, 30);
  assert.deepEqual(ride.move(115, 0.5), ["Ride_Hoods"]);
  assert.ok(ride.move(70, 4).every((pose) => pose === "Ride_Hoods"));
  assert.ok(ride.move(82, 7.5).every((pose) => pose === "Ride_Hoods"));
  assert.equal(ride.move(82, 1).at(-1), "Ride_Aero");
  assert.ok(ride.move(78, 5).every((pose) => pose === "Ride_Aero"));
  assert.ok(ride.move(74, 4).every((pose) => pose === "Ride_Aero"));
  assert.equal(ride.move(74, 0.5).at(-1), "Ride_Hoods");
});

test("30km/h 상한에서도 순항 진입이 가능하고 기준 속도가 상한이면 Hoods를 유지한다", () => {
  const near = fixture();
  near.move(85, 30);
  assert.equal(near.move(94, 9).at(-1), "Ride_Aero");
  const capped = fixture("very-hard");
  capped.move(100, 30);
  assert.ok(capped.move(104, 12).every((pose) => pose === "Ride_Hoods"));
});

test("Aero 진입·해제 차이보다 평소 속도와 진입 속도의 차이가 작아도 평소 속도에서 복귀한다", () => {
  const ride = fixture("very-light");
  ride.move(30, 30);
  assert.equal(ride.move(34, 9).at(-1), "Ride_Aero");
  assert.equal(ride.move(30, 5).at(-1), "Ride_Hoods");
});

test("Sprint 뒤 순항 기준을 이미 채웠다면 Hoods를 거치지 않고 Aero로 전환한다", () => {
  const ride = fixture();
  ride.move(75, 30);
  ride.move(90, 1, 29);
  const poses = [95, 98, 101, 104, 107, 110, 113, 116, 119]
    .flatMap((rpm) => ride.move(rpm, 0.5, 30)).concat(ride.move(119, 9, 30));
  const sprint = poses.indexOf("Ride_Sprint");
  assert.notEqual(sprint, -1);
  const afterSprint = poses.slice(sprint).find((pose) => pose !== "Ride_Sprint");
  assert.equal(afterSprint, "Ride_Aero");
});

test("잠깐 들어온 0은 넘기고 정지·단절·긴 표본 공백에서는 자세를 초기화한다", () => {
  const ride = fixture();
  ride.move(70, 30);
  assert.equal(ride.move(83, 9).at(-1), "Ride_Aero");
  assert.deepEqual(ride.move(0, 0.5), ["Ride_Aero"]);
  assert.equal(ride.move(83, 0.5).at(-1), "Ride_Aero");
  assert.deepEqual(ride.move(0, 1), ["Ride_Aero", "Ride_Hoods"]);
  ride.move(83, 9);
  assert.equal(ride.policy.suspend(), "Ride_Hoods");
  assert.equal(ride.move(83, 9).at(-1), "Ride_Aero", "같은 주행에서 기준값 유지");
  ride.gap(5000);
  assert.deepEqual(ride.move(83, 0.5), ["Ride_Hoods"]);
});

// 자기 변경만 일시 치환하고 반드시 원문으로 돌린다. 다른 파일/서버는 건드리지 않는다.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { spawnSync, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../", import.meta.url));
const source = new URL("../../src/lib/riderPrototype/riderPassingMotion.ts", import.meta.url);
const evidence = new URL("../../../../document/ops/20261111-rider15-app-integration/20261129-seat-evidence/", import.meta.url);
mkdirSync(evidence, { recursive: true });
const original = readFileSync(source, "utf8");
const run = (pattern) => spawnSync(process.execPath, ["--experimental-strip-types", "--import",
  "./scripts/s42/register-vite-env.mjs", "--test", `--test-name-pattern=${pattern}`,
  "scripts/rider-preserve/rider-seat-replay.test.ts"], { cwd: root, encoding: "utf8", env: process.env });
try {
  const before = execFileSync("git", ["show", "77f21592:apps/web/src/lib/riderPrototype/riderPassingMotion.ts"], { cwd: root, encoding: "utf8" });
  writeFileSync(source, before);
  const baseline = run("30명|이동 중 표시|11-29 ridingman12");
  writeFileSync(new URL("before.log", evidence), baseline.stdout + baseline.stderr);
  if (baseline.status === 0 || !(baseline.stdout + baseline.stderr).includes("AssertionError")) throw new Error("수정 전 실패 재현 누락");
  writeFileSync(source, original);
  const after = run("30명|이동 중 표시|11-29 ridingman12");
  writeFileSync(new URL("after.log", evidence), after.stdout + after.stderr);
  if (after.status !== 0) throw new Error("수정 후 재생 실패");
  const cases = [
    ["현장 긴 프레임 각도 예산 제거", "11-29 ridingman12", "Math.min(LATERAL_ACCEL_MPS2, speed * 0.4, frameAccel)", "Math.min(LATERAL_ACCEL_MPS2, speed * 0.4)"],
    ["첫 표시 속도 초기화 제거", "30명 혼합", "state.speedEmaMps = speed; state.hasDisplaySpeed = true;", "state.hasDisplaySpeed = true;"],
    ["표시거리 대신 순간속도", "30명 혼합", "(r.distanceM - state.distanceM) / dt", "r.speedMps"],
    ["자리 충돌 검사 제거", "30명 혼합", "return closest > clearance;", "return true;"],
    ["apply 역할별 순간속도 재도입", "30명 apply", "(r.distanceM - state.distanceM) / dt", "r.speedMps"],
    ["이름표 이동 제거", "30명 apply", "if (position) marker.geometry.coordinates = position;", "void position;"],
    ["정지 감지 제거", "이동 중 표시", "state.displaySpeedMps > 0.05", "speed > 0.05"],
  ];
  const report = [];
  for (const [name, pattern, from, to] of cases) {
    if (!original.includes(from)) throw new Error(`사보타주 위치 없음: ${name}`);
    writeFileSync(source, original.replace(from, to));
    const result = run(pattern);
    const output = result.stdout + result.stderr;
    writeFileSync(new URL(`mutation-${report.length + 1}.log`, evidence), output);
    if (result.status === 0 || !output.includes("AssertionError")) throw new Error(`사보타주 검출 실패: ${name}`);
    report.push(`${name}: 예상대로 FAIL (assertion 확인)`);
    console.log(report.at(-1));
  }
  writeFileSync(new URL("mutation-summary.txt", evidence), report.join("\n") + "\n");
} finally {
  writeFileSync(source, original);
}

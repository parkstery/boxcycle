import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import { createRideRecordId } from "../../src/lib/ride/rideRecordId.ts";

test("기존 randomUUID가 제공되면 그대로 사용한다", () => {
  const expected = "12345678-1234-4234-9234-123456789abc";
  assert.equal(createRideRecordId({ randomUUID: () => expected,
    getRandomValues: () => { throw new Error("unused"); } }), expected);
});

test("LAN HTTP처럼 randomUUID가 없어도 UUID v4 형식·버전·variant를 유지한다", () => {
  const getRandomValues = ((bytes: Uint8Array) => { bytes.fill(255); return bytes; }) as Crypto["getRandomValues"];
  assert.equal(createRideRecordId({ getRandomValues }), "ffffffff-ffff-4fff-bfff-ffffffffffff");
  const ids = new Set(Array.from({ length: 1000 }, () => createRideRecordId({
    getRandomValues: crypto.getRandomValues.bind(crypto),
  })));
  assert.equal(ids.size, 1000);
  for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test("실제 App 종료 중복 가드는 예외 뒤 다음 커밋에서 풀려 재시도를 허용한다", () => {
  const ts = createRequire(import.meta.url)("typescript") as typeof import("typescript");
  const text = readFileSync(new URL("../../src/App.tsx", import.meta.url), "utf8");
  const source = ts.createSourceFile("App.tsx", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let handler: import("typescript").Expression | undefined;
  let commit: import("typescript").Expression | undefined;
  function visit(node: import("typescript").Node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === "handleEndRideWithTrailCleanup" &&
      node.initializer && ts.isCallExpression(node.initializer)) handler = node.initializer.arguments[0];
    if (ts.isCallExpression(node) && node.expression.getText(source) === "useLayoutEffect" &&
      node.arguments[0]?.getText(source).includes("handleEndRideRef.current = handleEndRideWithTrailCleanup")) commit = node.arguments[0];
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(handler); assert.ok(commit);
  let fail = true, attempts = 0;
  const context = {
    rideStatus: "running", rideEndingRef: { current: false }, ridingTrailId: null, trailId: "trailhead", user: null,
    sanitizeTrailId: (id: unknown) => id, setRidingTrailId() {}, setQuickIntervalGeometry() {},
    finishActiveRide: () => { attempts++; if (fail) throw Error("end record failed"); },
    returnToTrailhead() {}, DEFAULT_TRAIL_ID: "trailhead",
    handleEndRideRef: { current: null as null | (() => void) }, handleEndRideWithTrailCleanup: () => {},
  };
  const compile = (node: import("typescript").Expression) => ts.transpileModule(`(${node.getText(source)})`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const end = runInNewContext(compile(handler), context) as () => void;
  context.handleEndRideWithTrailCleanup = end;
  assert.throws(end, /end record failed/);
  end(); assert.equal(attempts, 1, "같은 커밋의 중복 요청은 여전히 차단");
  (runInNewContext(compile(commit), context) as () => void)();
  assert.equal(context.rideEndingRef.current, false, "running이어도 예외 후 재시도를 영구 차단하지 않음");
  fail = false; end();
  assert.equal(attempts, 2);
});

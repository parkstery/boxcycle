import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";

test("표고 탭은 숨긴 레일을 깨우지 않고 보이는 레일의 유예만 갱신한다", () => {
  const ts = createRequire(import.meta.url)("typescript") as typeof import("typescript");
  const text = readFileSync(new URL("../../src/components/ride/RideControlsAutoHide.tsx", import.meta.url), "utf8");
  const file = ts.createSourceFile("auto.tsx", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let handler: import("typescript").Expression | undefined;
  function visit(node: import("typescript").Node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(file) === "onDown") handler = node.initializer;
    ts.forEachChild(node, visit);
  }
  visit(file); assert.ok(handler);
  class Element {
    readonly elevation: boolean;
    constructor(elevation: boolean) { this.elevation = elevation; }
    closest(selector: string) { return selector === ".elevation-overlay" ? this.elevation : true; }
  }
  let wakes = 0, arms = 0;
  const hiddenRef = { current: true };
  const taps = new Map();
  const callback = runInNewContext(ts.transpileModule(`(${handler.getText(file)})`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText, { Element, hiddenRef, taps, multi: false, INTERACTIVE_SELECTOR: "button",
    wake: () => { wakes++; }, arm: () => { arms++; } });
  const event = (elevation: boolean) => ({ target: new Element(elevation), pointerType: "touch", pointerId: 1 });
  callback(event(true)); assert.equal(wakes, 0); assert.equal(taps.size, 0);
  hiddenRef.current = false;
  callback(event(true)); assert.equal(wakes, 0); assert.equal(arms, 1);
  hiddenRef.current = true;
  callback(event(false)); assert.equal(wakes, 1, "기존 다른 조작의 wake는 보존");
});

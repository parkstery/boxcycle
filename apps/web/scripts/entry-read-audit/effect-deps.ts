/**
 * effect deps 배열을 소스에서 뽑는 순수 도구 — **계약 시험 전용**.
 *
 * 왜 (2026-11-30 · 07-entry-read-task C) —
 * 「조회 effect 가 uid 기준인지」는 런타임 동작이 아니라 **의존 배열의 모양**으로
 * 결정된다. 화면을 띄우지 않고 그 모양을 고정해야 중복 조회가 되살아나도 시험이 잡는다.
 *
 * 완전 파싱은 불필요하다 — deps 안의 **식별자**만 세는 게 목적이라 괄호 깊이만 센다.
 */

export type EffectCall = {
  /** useEffect 호출 전체 텍스트 */
  text: string;
  /** deps 배열(최상위 배열) 안의 식별자 목록 */
  deps: string[];
};

function topLevelArrayTexts(call: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = -1;
  for (let i = 0; i < call.length; i += 1) {
    const ch = call[i];
    if (ch === "(" || ch === "[" || ch === "{") {
      if (depth === 1 && ch === "[") start = i;
      depth += 1;
    } else if (ch === ")" || ch === "]" || ch === "}") {
      depth -= 1;
      if (depth === 1 && start >= 0) {
        out.push(call.slice(start + 1, i));
        start = -1;
      }
    }
  }
  return out;
}

/** deps 배열 안의 식별자만 뽑는다 — `configured`, `user?.uid` → ["configured", "user?.uid"] */
export function depIdentifiers(depsText: string): string[] {
  return depsText
    .split(",")
    .map((s) => s.replace(/\/\/.*$/gm, "").trim())
    .filter((s) => s.length > 0);
}

export function effectCalls(source: string): EffectCall[] {
  const out: EffectCall[] = [];
  let i = 0;
  for (;;) {
    const at = source.indexOf("useEffect(", i);
    if (at < 0) break;
    const open = at + "useEffect".length;
    let depth = 0;
    let end = -1;
    for (let j = open; j < source.length; j += 1) {
      const ch = source[j];
      if (ch === "(") depth += 1;
      else if (ch === ")") {
        depth -= 1;
        if (depth === 0) {
          end = j;
          break;
        }
      }
    }
    if (end < 0) break;
    const text = source.slice(open, end + 1);
    const arrays = topLevelArrayTexts(text);
    const depsText = arrays.length > 0 ? arrays[arrays.length - 1] : "";
    out.push({ text, deps: depIdentifiers(depsText) });
    i = end + 1;
  }
  return out;
}

/**
 * 본문에 특정 표식이 들어 있는 effect 의 deps 식별자.
 * 표식이 없으면 null — 「어느 effect 를 말하는지」가 갈리지 않게 한다.
 */
export function effectDepsFor(source: string, anchor: string): string[] | null {
  for (const call of effectCalls(source)) {
    if (call.text.includes(anchor)) return call.deps;
  }
  return null;
}

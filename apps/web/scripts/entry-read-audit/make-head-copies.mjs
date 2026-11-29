/**
 * 「변경 전 코드」사본 만들기 — **before 측정 전용**.
 *
 * 왜 (2026-11-30 · 07-entry-read-task C) —
 * 중복 조회 제거 전/후를 **같은 조건**으로 재현해 비교해야 한다. 그런데 커밋이 금지라
 * 변경 전 상태가 작업 트리에 남아 있지 않다. `git restore/checkout --` 도 금지라
 * 원본 파일을 되돌리는 대신 **사본(alias)** 으로 past 를 재현한다.
 *
 * 방법: `git show HEAD:<경로>` 로 원본을 꺼내 **상대 import 경로만** 사본 위치에 맞게
 * 고쳐 쓴다. 제품 파일은 **한 줄도 건드리지 않는다.**
 *
 * ⚠️ 사본은 HEAD 기준이다 — 커밋하면 「변경 전」이 사라지므로, 이 도구는 커밋 전 검증용이다.
 *
 * 실행:
 *   node "C:\20.HDev\boxcycle\apps\web\scripts\entry-read-audit\make-head-copies.mjs"
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(HERE, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "../..");
const OUT_DIR = path.join(HERE, "head");

/**
 * 사본에 둘 파일 — 중복 조회 제거 대상 effect 의 컨테이너 + 저장소 계층.
 *
 * ⚠️ 「변경 전」을 **완전히** 재현하려면 변경한 파일은 **전부** 사본이 있어야 한다.
 *    사본이 빠진 모듈은 「after」 코드가 그대로 before 측정에서 쓰인다 → before/after
 *    비교가 흐려진다. 그래서 훅 3개 + 저장소 계층 1개까지 포함한다.
 *
 * - `firestoreRides.ts`·`firestoreSavedRoutes.ts` 는 **추가 export 만** 바뀌었으므로
 *   기존 함수 본문이 같다 → 사본 불필요(아래 회귀 시험으로 확인).
 * - `firestoreCourses.ts` 는 **청크 키 in-flight 공유**로 본문이 바뀌었다 → 사본 필요.
 */
const TARGETS = [
  {
    src: "apps/web/src/hooks/useRecentRideSessions.ts",
    out: "useRecentRideSessions.ts",
  },
  {
    src: "apps/web/src/hooks/useSavedRoutesWorkspace.ts",
    out: "useSavedRoutesWorkspace.ts",
  },
  {
    src: "apps/web/src/hooks/usePublicationCatalogHub.ts",
    out: "usePublicationCatalogHub.ts",
  },
  {
    src: "apps/web/src/lib/route/repo/firestoreCourses.ts",
    out: "firestoreCourses.ts",
  },
];

/**
 * 상대 import 를 **사본 위치 기준**으로 다시 계산한다.
 *
 * 왜 (2026-11-30) —
 * 단순히 `from "../` 를 `from "../../../src/` 로 치환하면 **중첩 상대 경로**
 * (`../../firebase/app` 등)가 깨진다. 원본 파일의 디렉터리 기준으로 실제 대상을
 * 먼저 해석한 뒤, 사본 디렉터리에서 그 대상으로 가는 상대 경로를 다시 만든다.
 */
function rewriteImports(source, originalFilePath) {
  const originalDir = path.dirname(originalFilePath);
  return source.replace(
    /((?:from|import)\s*\(?\s*)(["'])(\.\.?\/[^"']*)\2/g,
    (match, head, quote, spec) => {
      const resolved = path.resolve(originalDir, spec);
      let rel = path.relative(OUT_DIR, resolved).split(path.sep).join("/");
      if (!rel.startsWith(".")) rel = `./${rel}`;
      return `${head}${quote}${rel}${quote}`;
    },
  );
}

/** 사본에 남은 상대 import 가 실제로 존재하는지 확인한다(깨진 재작성 조기 발견). */
const RESOLVE_EXTENSIONS = ["", ".ts", ".tsx", ".js", ".jsx", "/index.ts", "/index.tsx"];

function targetExists(basePath) {
  return RESOLVE_EXTENSIONS.some((ext) => existsSync(`${basePath}${ext}`));
}

function assertRelativeImportsResolve(filePath) {
  const source = readFileSync(filePath, "utf8");
  const specs = [
    ...source.matchAll(/(?:from|import)\s*\(?\s*["'](\.\.?\/[^"']*)["']/g),
  ].map((m) => m[1]);
  const broken = specs.filter(
    (spec) => !targetExists(path.resolve(path.dirname(filePath), spec)),
  );
  if (broken.length > 0) {
    throw new Error(
      `[head-copy] ${filePath} 의 상대 import 가 깨졌다: ${broken.join(", ")}`,
    );
  }
}

mkdirSync(OUT_DIR, { recursive: true });

for (const target of TARGETS) {
  const original = execFileSync("git", ["show", `HEAD:${target.src}`], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
  const originalPath = path.join(REPO_ROOT, target.src);
  const rewritten = rewriteImports(original, originalPath);
  const outPath = path.join(OUT_DIR, target.out);
  writeFileSync(outPath, rewritten, "utf8");
  assertRelativeImportsResolve(outPath);
  console.log(`[head-copy] ${target.src} → ${outPath}`);
}

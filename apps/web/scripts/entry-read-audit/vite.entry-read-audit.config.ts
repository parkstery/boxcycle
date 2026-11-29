/**
 * 접속 read 실측용 Vite 설정 — `firebase/firestore` 를 계측 모듈로 갈아끼운다.
 *
 * 왜 (2026-11-30 · 07-entry-read-task A) —
 * 경로별 read 수를 **제품 소스 수정 없이** 세려면 SDK read API 를 지나야 한다.
 * `resolve.alias` 로 `firebase/firestore` → `scripts/entry-read-audit/firestore-meter.ts`
 * 를 물린다. 앱 코드·제품 소스는 그대로다.
 *
 * ⚠️ 계측은 **접속 시 read** 만 본다. 운영 Firebase 는 건드리지 않는다
 *    (VITE_USE_EMULATOR=1 인 에뮬레이터 모드에서만 이 설정을 쓴다).
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolveDevPort } from "../../devPort";
import { e2eIsolationPlugin } from "../../e2eIsolation";

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * `RTW_ENTRY_READ_AUDIT_HEAD=1` 이면 **변경 전(HEAD) 코드**로 앱을 띄운다.
 *
 * 왜 (2026-11-30 · 07-entry-read-task C) —
 * before/after 를 같은 조건으로 재현해 비교하려면 변경 전 코드가 필요하다. 커밋이
 * 금지라 원본 파일을 되돌리는 대신 **사본**을 가리킨다(`make-head-copies.mjs`).
 * 제품 파일은 건드리지 않는다.
 */
const HEAD_OVERRIDE = process.env.RTW_ENTRY_READ_AUDIT_HEAD === "1";

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    ...(process.env.RTW_E2E_ISOLATED === "1" ? [e2eIsolationPlugin()] : []),
  ],
  optimizeDeps: { entries: ["index.html"] },
  resolve: {
    alias: [
      {
        find: /^firebase\/firestore$/,
        replacement: path.resolve(here, "firestore-meter.ts"),
      },
      ...(HEAD_OVERRIDE
        ? [
            {
              // ⚠️ Vite 별칭은 `id.replace(find, replacement)` 이다 — 정규식이 **전체**를
              //    맞춰야 절대경로로 갈아끼워진다. 끝부분만 맞추면 `./hooks/<절대경로>` 가 된다.
              find: /^.*\/useRecentRideSessions$/,
              replacement: path.resolve(here, "head/useRecentRideSessions.ts"),
            },
            {
              find: /^.*\/useSavedRoutesWorkspace$/,
              replacement: path.resolve(here, "head/useSavedRoutesWorkspace.ts"),
            },
            {
              find: /^.*\/usePublicationCatalogHub$/,
              replacement: path.resolve(here, "head/usePublicationCatalogHub.ts"),
            },
            {
              find: /^.*\/firestoreCourses$/,
              replacement: path.resolve(here, "head/firestoreCourses.ts"),
            },
          ]
        : []),
    ],
  },
  server: {
    host: true,
    port: resolveDevPort(mode === "emulator"),
    strictPort: false,
  },
}));

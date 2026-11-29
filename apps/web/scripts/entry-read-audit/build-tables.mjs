/**
 * 접속 read 실측 결과 → 마크다운 표 — 07-entry-read-task A/C.
 *
 * 입력: `.out/entry-read-audit/<조건>.json` (계측 스펙이 만든 결과)
 * 출력: 경로(06 표 이름) × 조건별 요청 수·반환 문서 수·중복 여부 표.
 *
 * 실행:
 *   node "C:\20.HDev\boxcycle\apps\web\scripts\entry-read-audit\build-tables.mjs" [라벨접미사]
 *   (접미사 "before"/"after" 를 주면 그 라벨의 JSON 만 모아 표를 만든다)
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(HERE, "../../.out/entry-read-audit");

/** Firestore 경로 → 06-entry-spikes.md 의 경로 이름. */
const BUSINESS_PATH = (p) => {
  if (p.startsWith("rides")) return "최근 주행";
  if (p.startsWith("savedRoutes")) {
    return p.includes("limit=500") ? "TTL 백필" : "저장 경로";
  }
  if (p.startsWith("publicationListings") || p.startsWith("routePublications")) {
    return "공개 코스";
  }
  if (p.startsWith("routeActivity") || p.startsWith("appMeta/") || p.startsWith("worldActivity/")) {
    return "코스 활동";
  }
  if (p.startsWith("conquest/")) return "내 도로망";
  if (p.startsWith("group:livePublicationRides") || p.startsWith("trails/")) {
    return "동행·Trail 구독";
  }
  if (p.startsWith("openTrailListings")) return "동행·Trail 구독";
  return "기타";
};

const ORDER = ["최근 주행", "저장 경로", "TTL 백필", "공개 코스", "코스 활동", "내 도로망", "동행·Trail 구독", "기타"];

function load(label) {
  const file = path.join(OUT_DIR, `${label}.json`);
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, "utf8"));
}

function rowsFor(result) {
  const byBusiness = new Map();
  for (const row of result.summary ?? []) {
    const biz = BUSINESS_PATH(row.path);
    let agg = byBusiness.get(biz);
    if (!agg) {
      agg = {
        business: biz,
        serverRequests: 0,
        cacheRequests: 0,
        docs: 0,
        calls: 0,
        paths: new Set(),
        dupPaths: new Set(),
        kinds: {},
      };
      byBusiness.set(biz, agg);
    }
    agg.serverRequests += row.serverRequests;
    agg.cacheRequests += row.cacheRequests;
    agg.docs += row.docs;
    agg.calls += row.calls;
    agg.paths.add(row.path);
    if (row.duplicated) agg.dupPaths.add(row.path);
    for (const [k, v] of Object.entries(row.kinds ?? {})) agg.kinds[k] = (agg.kinds[k] ?? 0) + v;
  }
  return [...byBusiness.values()].sort(
    (a, b) => ORDER.indexOf(a.business) - ORDER.indexOf(b.business),
  );
}

function printTable(title, result) {
  console.log(`\n### ${title}`);
  console.log(
    `조건: ${result.label} · uid=${result.uid ?? "-"} · 정착 ${result.settleElapsedMs}ms · 창 ${result.windowMs}ms`,
  );
  console.log(
    `네트워크: total=${result.net?.total ?? "-"} listenOpen=${result.net?.listenOpen ?? "-"} listenFrame=${result.net?.listenFrame ?? "-"} writeOpen=${result.net?.writeOpen ?? "-"} writeFrame=${result.net?.writeFrame ?? "-"}`,
  );
  console.log(
    "| 경로(06 표) | 서버 조회 | 캐시 조회 | 반환 문서 | 호출 수 | 2회 이상 경로 | 개별 경로 |",
  );
  console.log("|---|---|---|---|---|---|---|");
  for (const row of rowsFor(result)) {
    console.log(
      `| ${row.business} | ${row.serverRequests} | ${row.cacheRequests} | ${row.docs} | ${row.calls} | ${
        row.dupPaths.size > 0 ? [...row.dupPaths].map((p) => `\`${p}\``).join(", ") : "없음"
      } | ${[...row.paths].map((p) => `\`${p}\``).join(", ")} |`,
    );
  }
  const totalServer = rowsFor(result).reduce((a, r) => a + r.serverRequests, 0);
  const totalDocs = rowsFor(result).reduce((a, r) => a + r.docs, 0);
  console.log(`| **합계** | **${totalServer}** |  | **${totalDocs}** |  |  |  |`);
}

const suffix = process.argv[2] ?? "";
const labels = readdirSync(OUT_DIR)
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.replace(/\.json$/, ""))
  .filter((l) => (suffix ? l.endsWith(suffix) : true))
  .sort();

for (const label of labels) {
  const result = load(label);
  if (!result) continue;
  printTable(label, result);
}

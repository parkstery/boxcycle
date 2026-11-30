/**
 * 코스 활동 스냅샷 — `catalogSnapshots/routeActivity` 문서 1개에 `routeActivity/*` 전부를 담는다.
 *
 * 왜 (2026-11-30 운영 실측) — 접속자마다 카탈로그 코스 수만큼 `routeActivity/{id}` 를 개별 getDoc
 * (운영 게스트 1회 접속 48 요청). 같은 자료를 서버가 한 문서로 비춰 두고 클라이언트는 1 read 로 받는다.
 *
 * 갱신 비용: 활동 문서가 **실제로 바뀔 때만** 그 항목 하나를 덮어쓴다(읽기 0 · 쓰기 1).
 * 매일 1회 전체 재생성으로 누락·삭제 drift 를 바로잡는다(읽기 ≈ 활동 문서 수).
 */
import { FieldPath, FieldValue, type Firestore, getFirestore } from "firebase-admin/firestore";
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { CATALOG_SNAPSHOTS_COLLECTION } from "./publicCatalogSnapshot.js";
import { REGION } from "./region.js";
import { ROUTE_ACTIVITY_COLLECTION } from "./routeActivityConstants.js";

export const ROUTE_ACTIVITY_SNAPSHOT_DOC = "routeActivity";
export const ROUTE_ACTIVITY_SNAPSHOT_SCHEMA = 1;

/** 같은 내용 재기록이면 스냅샷 쓰기를 생략한다. */
export function routeActivityChanged(
  before: Record<string, unknown> | undefined,
  after: Record<string, unknown> | undefined,
): boolean {
  if (!before || !after) return before !== after;
  return JSON.stringify(before) !== JSON.stringify(after);
}

export async function rebuildRouteActivitySnapshot(db: Firestore): Promise<number> {
  const snap = await db.collection(ROUTE_ACTIVITY_COLLECTION).limit(2000).get();
  const items: Record<string, unknown> = {};
  for (const d of snap.docs) items[d.id] = d.data();
  await db.collection(CATALOG_SNAPSHOTS_COLLECTION).doc(ROUTE_ACTIVITY_SNAPSHOT_DOC).set({
    schemaVersion: ROUTE_ACTIVITY_SNAPSHOT_SCHEMA,
    complete: true,
    items,
    builtAt: FieldValue.serverTimestamp(),
  });
  return snap.size;
}

/** 활동 문서 1개 변경 → 스냅샷의 그 항목만 교체/삭제. 스냅샷이 아직 없으면 전체 재생성. */
export async function mirrorRouteActivity(
  db: Firestore,
  publicationId: string,
  after: Record<string, unknown> | undefined,
): Promise<"mirrored" | "rebuilt"> {
  const ref = db.collection(CATALOG_SNAPSHOTS_COLLECTION).doc(ROUTE_ACTIVITY_SNAPSHOT_DOC);
  try {
    await ref.update(new FieldPath("items", publicationId), after ?? FieldValue.delete());
    return "mirrored";
  } catch (e) {
    // NOT_FOUND(5): 스냅샷 미생성 → 전체로 만든다.
    if ((e as { code?: number }).code !== 5) throw e;
    await rebuildRouteActivitySnapshot(db);
    return "rebuilt";
  }
}

export const routeActivitySnapshotOnWrite = onDocumentWritten(
  { document: `${ROUTE_ACTIVITY_COLLECTION}/{publicationId}`, region: REGION },
  async (event) => {
    const publicationId = String((event.params as Record<string, string>).publicationId ?? "").trim();
    if (!publicationId) return;
    const before = event.data?.before?.data();
    const after = event.data?.after?.data();
    if (!routeActivityChanged(before, after)) return;
    try {
      await mirrorRouteActivity(getFirestore(), publicationId, after);
    } catch (e) {
      console.warn("[routeActivitySnapshot] mirror failed", publicationId, e);
    }
  },
);

export const routeActivitySnapshotDailyRebuild = onSchedule(
  { schedule: "every day 04:10", region: REGION, timeZone: "Asia/Seoul" },
  async () => {
    const n = await rebuildRouteActivitySnapshot(getFirestore());
    console.info("[routeActivitySnapshot] rebuilt", { items: n });
  },
);

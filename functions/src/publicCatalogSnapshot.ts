/**
 * 공개 코스 카탈로그 스냅샷 — `catalogSnapshots/publicationListings` 문서 1개.
 *
 * 왜 (2026-11-30 접속 read 봉우리) —
 * 접속자마다 `publicationListings` 최대 50문서 + 등록자 `users/{uid}` 를 각자 읽었다.
 * 모두에게 같은 자료이므로 서버가 한 문서로 묶어 두고 클라이언트는 1 read 로 받는다.
 * 클라이언트는 이 문서가 없거나 형식이 다르면 기존 목록 쿼리로 돌아간다.
 *
 * 갱신: 목록 문서가 바뀔 때(트리거) + 6시간마다(등록자 닉네임 변경 반영용).
 */
import { type Firestore, FieldValue, getFirestore } from "firebase-admin/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { PUBLICATION_LISTINGS_COLLECTION, ROUTE_PUBLICATIONS_COLLECTION } from "./publicationListingCore.js";
import { REGION } from "./region.js";

export const CATALOG_SNAPSHOTS_COLLECTION = "catalogSnapshots";
export const PUBLIC_CATALOG_SNAPSHOT_DOC = "publicationListings";
export const PUBLIC_CATALOG_SNAPSHOT_SCHEMA = 1;
/** 클라이언트 쿼리 상한(80)과 같다. */
export const PUBLIC_CATALOG_SNAPSHOT_MAX_ROWS = 80;
/** 공개 경로 형상 묶음 — 코스별 `routePublications/{id}` getDoc 대체(2026-11-30 운영 접속당 19회). */
export const PUBLICATION_ROUTES_SNAPSHOT_DOC = "publicationRoutes";
/** 문서 한도 1MiB 여유. 넘으면 쓰지 않고(옛 묶음 삭제) 클라이언트는 개별 조회로 돌아간다. */
export const PUBLICATION_ROUTES_SNAPSHOT_MAX_CHARS = 850_000;

/** 순수 — 공개(published) 원본에서 경로 재생에 필요한 필드만 뽑는다. 상한 초과면 null. */
export function buildPublicationRoutesItems(
  pubs: { id: string; data: Record<string, unknown> }[],
): Record<string, Record<string, unknown>> | null {
  const items: Record<string, Record<string, unknown>> = {};
  let chars = 0;
  for (const { id, data } of pubs) {
    if (data.status !== "published" || typeof data.geometryCoordsJson !== "string") continue;
    chars += data.geometryCoordsJson.length + 200;
    if (chars > PUBLICATION_ROUTES_SNAPSHOT_MAX_CHARS) return null;
    items[id] = {
      publicTitle: typeof data.publicTitle === "string" ? data.publicTitle : "",
      geometryCoordsJson: data.geometryCoordsJson,
      snapshotDistanceMeters: typeof data.snapshotDistanceMeters === "number" ? data.snapshotDistanceMeters : 0,
      snapshotDurationSec: typeof data.snapshotDurationSec === "number" ? data.snapshotDurationSec : 0,
      snapshotProfile: typeof data.snapshotProfile === "string" ? data.snapshotProfile : "cycling",
    };
  }
  return items;
}

export type PublisherLabelSource = { nickname: string | null; displayName: string | null };

const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);

/** 순수 — 목록 행(최신순)에 등록자 이름 원천을 붙인다. 클라이언트가 같은 포맷 함수로 표시한다. */
export function buildPublicCatalogSnapshotRows(
  listings: { id: string; data: Record<string, unknown> }[],
  labelSources: Map<string, PublisherLabelSource>,
): Record<string, unknown>[] {
  return listings.slice(0, PUBLIC_CATALOG_SNAPSHOT_MAX_ROWS).map(({ id, data }) => {
    const uid = str(data.applicantUid);
    const label = uid ? labelSources.get(uid) : undefined;
    return {
      ...data,
      publicationId: id,
      publisherLabel: label ? { nickname: label.nickname, displayName: label.displayName } : null,
    };
  });
}

export async function rebuildPublicCatalogSnapshot(db: Firestore): Promise<number> {
  const listingQuery = db.collection(PUBLICATION_LISTINGS_COLLECTION)
    .orderBy("createdAt", "desc").limit(PUBLIC_CATALOG_SNAPSHOT_MAX_ROWS);
  const publicationQuery = db.collection(ROUTE_PUBLICATIONS_COLLECTION).where("status", "==", "published").limit(1000);
  const snapshots = db.collection(CATALOG_SNAPSHOTS_COLLECTION);
  const listingRef = snapshots.doc(PUBLIC_CATALOG_SNAPSHOT_DOC);
  const routesRef = snapshots.doc(PUBLICATION_ROUTES_SNAPSHOT_DOC);

  // 동시에 수정해도 이전 이름으로 만든 묶음이 새 이름을 덮지 않도록 읽기와 쓰기를 함께 처리한다.
  const result = await db.runTransaction(async (tx) => {
    const [listingDocs, publicationDocs] = await Promise.all([tx.get(listingQuery), tx.get(publicationQuery)]);
    const listings = listingDocs.docs.map((doc) => ({ id: doc.id, data: doc.data() }));
    const uids = [...new Set(listings.map(({ data }) => str(data.applicantUid)).filter((uid) => uid !== null))];
    const labelSources = new Map<string, PublisherLabelSource>();
    if (uids.length > 0) {
      const userSnaps = await tx.getAll(...uids.map((uid) => db.collection("users").doc(uid)));
      for (const user of userSnaps) {
        const data = user.data() ?? {};
        labelSources.set(user.id, { nickname: str(data.nickname), displayName: str(data.displayName) });
      }
    }
    const rows = buildPublicCatalogSnapshotRows(listings, labelSources);
    const items = buildPublicationRoutesItems(publicationDocs.docs.map((doc) => ({ id: doc.id, data: doc.data() })));
    const builtAt = FieldValue.serverTimestamp();
    tx.set(listingRef, { schemaVersion: PUBLIC_CATALOG_SNAPSHOT_SCHEMA, rows, builtAt });
    if (items) {
      tx.set(routesRef, { schemaVersion: PUBLIC_CATALOG_SNAPSHOT_SCHEMA, complete: true, items, builtAt });
    } else {
      tx.delete(routesRef);
    }
    return { rows: rows.length, routesOmitted: !items };
  });
  if (result.routesOmitted) {
    console.warn("[publicationRoutesSnapshot] over size cap — removed, clients fall back to per-course reads");
  }
  return result.rows;
}

/** 닉네임 변경 등 트리거가 못 보는 변화를 늦게라도 반영. 1회 비용 ≈ 목록 80 + 등록자 수 read. */
export const publicCatalogSnapshotSweep = onSchedule(
  { schedule: "every 6 hours", region: REGION, timeZone: "Asia/Seoul" },
  async () => {
    const n = await rebuildPublicCatalogSnapshot(getFirestore());
    console.info("[publicCatalogSnapshot] rebuilt", { rows: n });
  },
);

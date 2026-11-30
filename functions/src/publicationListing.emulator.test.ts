/**
 * 공개 경로 요약 목록(G2) — 에뮬레이터 쿼리·Rules 시험.
 *
 * 지키는 것(계획 §5 G2 완료 조건): 국가 범위 쿼리, 화면(타일 앞부분) 범위 쿼리, 최근순 목록,
 * 공개 읽기·클라이언트 쓰기 거부, 비공개 전환 시 목록에서 빠짐.
 * 에뮬레이터는 복합 색인을 요구하지 않는다 — 색인 정의는 firestore.indexes.json 에서 따로 확인한다.
 *
 * 실행 (functions): npm run test:publication-listings:emulator
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { geoQuadkeyAt } from "./geoRegion/geoRegionCore.js";
import { resolveGeoRegion } from "./geoRegion/geoRegionData.js";
import { PUBLICATION_LISTINGS_COLLECTION, ROUTE_PUBLICATIONS_COLLECTION } from "./publicationListingCore.js";
import { recomputePublicationListing } from "./publicationListingStore.js";
import { refreshWorldHighlightedCourses } from "./routeActivityAggregateCore.js";
import { mirrorRouteActivity, rebuildRouteActivitySnapshot, ROUTE_ACTIVITY_SNAPSHOT_DOC } from "./routeActivitySnapshot.js";
import { CATALOG_SNAPSHOTS_COLLECTION, PUBLIC_CATALOG_SNAPSHOT_DOC, rebuildPublicCatalogSnapshot } from "./publicCatalogSnapshot.js";
import { OPEN_TRAIL_LISTINGS_COLLECTION, recomputeOpenTrailListing } from "./openTrailListingCore.js";

const PROJECT_ID = "boxcycle-dc2df";
const FS_HOST = process.env.FIRESTORE_EMULATOR_HOST ?? "";
if (!/^(127\.0\.0\.1|localhost):/.test(FS_HOST)) {
  throw new Error(`FIRESTORE_EMULATOR_HOST missing/non-local (${FS_HOST || "unset"}) — refuse live Firebase.`);
}

initializeApp({ projectId: PROJECT_ID });
const db = getFirestore();

type Seed = { id: string; start: [number, number]; createdMs: number; status?: string };
const SEEDS: Seed[] = [
  { id: "seoul-a", start: [126.978, 37.5665], createdMs: 1_000 },
  { id: "seoul-b", start: [127.05, 37.52], createdMs: 3_000 },
  { id: "busan", start: [129.075, 35.18], createdMs: 2_000 },
  { id: "paris", start: [2.3522, 48.8566], createdMs: 4_000 },
  { id: "seoul-archived", start: [126.99, 37.57], createdMs: 5_000, status: "archived" },
];

async function seed(s: Seed): Promise<void> {
  await db.collection(ROUTE_PUBLICATIONS_COLLECTION).doc(s.id).set({
    routeId: `r-${s.id}`,
    publicTitle: s.id,
    status: s.status ?? "published",
    geometryCoordsJson: JSON.stringify([s.start, [s.start[0] + 0.01, s.start[1] + 0.01]]),
    snapshotProfile: "cycling",
    snapshotDistanceMeters: 1500,
    snapshotDurationSec: 300,
    applicantUid: "u1",
    routeFingerprint: "f".repeat(64),
    createdAt: Timestamp.fromMillis(s.createdMs),
  });
  await recomputePublicationListing(db, s.id, resolveGeoRegion);
}

const listings = () => db.collection(PUBLICATION_LISTINGS_COLLECTION);
const ids = (snap: FirebaseFirestore.QuerySnapshot) => snap.docs.map((d) => d.id);

describe("publicationListings 에뮬레이터", () => {
  before(async () => {
    for (const s of SEEDS) await seed(s);
  });
  after(async () => {
    await fetch(`http://${FS_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, {
      method: "DELETE",
    });
  });

  it("공개 Publication 만 목록에 있고 최근순으로 읽힌다", async () => {
    const snap = await listings().orderBy("createdAt", "desc").limit(80).get();
    assert.deepEqual(ids(snap), ["paris", "seoul-b", "busan", "seoul-a"]);
    assert.equal(snap.docs[0]!.get("geometryCoordsJson"), undefined);
  });

  it("국가·행정구역·대륙 범위 쿼리", async () => {
    const kr = await listings().where("geoCountry", "==", "KR").orderBy("createdAt", "desc").get();
    assert.deepEqual(ids(kr), ["seoul-b", "busan", "seoul-a"]);
    const seoul = await listings().where("geoAdmin1", "==", "KR-11").orderBy("createdAt", "desc").get();
    assert.deepEqual(ids(seoul), ["seoul-b", "seoul-a"]);
    const eu = await listings().where("geoContinent", "==", "EU").orderBy("createdAt", "desc").get();
    assert.deepEqual(ids(eu), ["paris"]);
  });

  it("화면 범위 — 타일 앞부분 일치 쿼리", async () => {
    // 서울 시청이 속한 z10 타일 = 앞 10글자. 서울 두 곳은 들고 부산·파리는 빠진다.
    const prefix = geoQuadkeyAt([126.978, 37.5665]).slice(0, 10);
    const snap = await listings()
      .where("geoQuadkey", ">=", prefix)
      .where("geoQuadkey", "<", `${prefix}~`)
      .get();
    assert.deepEqual(ids(snap).sort(), ["seoul-a", "seoul-b"]);
  });

  it("비공개 전환·원본 삭제 시 목록에서 빠진다", async () => {
    await db.collection(ROUTE_PUBLICATIONS_COLLECTION).doc("busan").update({ status: "archived" });
    assert.equal(await recomputePublicationListing(db, "busan", resolveGeoRegion), "removed");
    await db.collection(ROUTE_PUBLICATIONS_COLLECTION).doc("seoul-a").delete();
    assert.equal(await recomputePublicationListing(db, "seoul-a", resolveGeoRegion), "removed");
    const kr = await listings().where("geoCountry", "==", "KR").get();
    assert.deepEqual(ids(kr), ["seoul-b"]);
  });

  it("G4: 달리는 공개 Trail 목록에 그 Publication 의 지역이 복사된다", async () => {
    const trail = db.collection("trails").doc("trail-paris");
    await trail.set({
      hostUid: "h1",
      displayNumber: 7,
      status: "open",
      visibility: "open",
      publicationId: "paris",
      createdAt: Timestamp.now(),
    });
    await trail.collection("members").doc("h1").set({ lastSeenAt: Timestamp.now() });
    assert.equal(await recomputeOpenTrailListing("trail-paris"), "upserted");
    const row = (await db.collection(OPEN_TRAIL_LISTINGS_COLLECTION).doc("trail-paris").get()).data()!;
    assert.equal(row.geoCountry, "FR");
    assert.equal(row.geoAdmin1, "FR-IDF");
    assert.equal(row.geoContinent, "EU");
    assert.equal(row.geoSourcePublicationId, "paris");
    assert.equal(row.riderCount, 1);
    const fr = await db.collection(OPEN_TRAIL_LISTINGS_COLLECTION).where("geoCountry", "==", "FR").get();
    assert.deepEqual(ids(fr), ["trail-paris"]);
  });

  it("Rules: 로그인 없이 읽기 허용, 클라이언트 쓰기 거부", async () => {
    const base = `http://${FS_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents/${PUBLICATION_LISTINGS_COLLECTION}`;
    const read = await fetch(`${base}/paris`);
    assert.equal(read.status, 200, await read.text());
    const write = await fetch(`${base}/forged`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields: { publicTitle: { stringValue: "x" } } }),
    });
    assert.equal(write.status, 403, await write.text());
    const del = await fetch(`${base}/paris`, { method: "DELETE" });
    assert.equal(del.status, 403, await del.text());
  });
  it("카탈로그 스냅샷: 공개 목록 최근순 + 등록자 이름 원천, 1문서", async () => {
    await db.collection("users").doc("u1").set({ nickname: "Rider One", displayName: "R1" });
    const n = await rebuildPublicCatalogSnapshot(db);
    const snap = await db.collection(CATALOG_SNAPSHOTS_COLLECTION).doc(PUBLIC_CATALOG_SNAPSHOT_DOC).get();
    const data = snap.data() as { schemaVersion: number; rows: Record<string, unknown>[] };
    const live = await listings().orderBy("createdAt", "desc").limit(80).get();
    assert.equal(data.schemaVersion, 1);
    assert.equal(n, live.size);
    assert.deepEqual(data.rows.map((r) => r.publicationId), ids(live));
    assert.deepEqual(data.rows[0]!.publisherLabel, { nickname: "Rider One", displayName: "R1" });
    assert.ok(data.rows.every((r) => r.status === "published" && typeof r.publicTitle === "string"));
  });

  it("카탈로그 스냅샷 Rules: 로그인 없이 읽기 허용, 다른 문서·쓰기 거부", async () => {
    const base = `http://${FS_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents/${CATALOG_SNAPSHOTS_COLLECTION}`;
    const read = await fetch(`${base}/${PUBLIC_CATALOG_SNAPSHOT_DOC}`);
    assert.equal(read.status, 200, await read.text());
    const other = await fetch(`${base}/other`);
    assert.equal(other.status, 403, await other.text());
    const write = await fetch(`${base}/${PUBLIC_CATALOG_SNAPSHOT_DOC}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields: { schemaVersion: { integerValue: "1" } } }),
    });
    assert.equal(write.status, 403, await write.text());
  });
  it("활동 스냅샷: 전체 생성 → 항목 교체·삭제는 그 항목만, 없으면 전체 생성", async () => {
    const snapRef = db.collection(CATALOG_SNAPSHOTS_COLLECTION).doc(ROUTE_ACTIVITY_SNAPSHOT_DOC);
    await snapRef.delete();
    await db.collection("routeActivity").doc("pa").set({ activeRiderCount: 2, recentRideCount7d: 5 });
    await db.collection("routeActivity").doc("pb").set({ activeRiderCount: 0, recentRideCount7d: 1 });
    assert.equal(await mirrorRouteActivity(db, "pa", { activeRiderCount: 2, recentRideCount7d: 5 }), "rebuilt");
    let items = (await snapRef.get()).data()!.items as Record<string, Record<string, unknown>>;
    assert.deepEqual(Object.keys(items).sort(), ["pa", "pb"]);
    assert.equal(await mirrorRouteActivity(db, "pa", { activeRiderCount: 7 }), "mirrored");
    items = (await snapRef.get()).data()!.items as Record<string, Record<string, unknown>>;
    assert.deepEqual(items.pa, { activeRiderCount: 7 }, "항목은 통째 교체(옛 필드 잔존 없음)");
    assert.equal(items.pb!.recentRideCount7d, 1);
    await mirrorRouteActivity(db, "pb", undefined);
    items = (await snapRef.get()).data()!.items as Record<string, Record<string, unknown>>;
    assert.deepEqual(Object.keys(items), ["pa"]);
    assert.equal(await rebuildRouteActivitySnapshot(db), 2);
    const base = `http://${FS_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents/${CATALOG_SNAPSHOTS_COLLECTION}`;
    const anon = await fetch(`${base}/${ROUTE_ACTIVITY_SNAPSHOT_DOC}`);
    assert.equal(anon.status, 403, "활동 스냅샷은 로그인 사용자만(원본 routeActivity 와 같은 조건)");
  });
  it("공개 경로 형상 묶음: published 만, 재생 필드 포함, 비로그인 읽기", async () => {
    await rebuildPublicCatalogSnapshot(db);
    const snap = await db.collection(CATALOG_SNAPSHOTS_COLLECTION).doc("publicationRoutes").get();
    const items = snap.data()!.items as Record<string, Record<string, unknown>>;
    const pubs = await db.collection(ROUTE_PUBLICATIONS_COLLECTION).where("status", "==", "published").get();
    assert.deepEqual(Object.keys(items).sort(), pubs.docs.map((d) => d.id).sort());
    assert.ok(!("seoul-archived" in items));
    const any = Object.values(items)[0]!;
    assert.equal(typeof any.geometryCoordsJson, "string");
    assert.equal(any.snapshotProfile, "cycling");
    const base = `http://${FS_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents/${CATALOG_SNAPSHOTS_COLLECTION}`;
    assert.equal((await fetch(`${base}/publicationRoutes`)).status, 200);
  });
  it("세계 하이라이트: 활동 스냅샷 + 방금 바뀐 코스 원본으로 계산(쿼리 없이)", async () => {
    await db.doc(`${CATALOG_SNAPSHOTS_COLLECTION}/${ROUTE_ACTIVITY_SNAPSHOT_DOC}`).set({
      schemaVersion: 1, complete: true,
      items: { ha: { liveNow: true, activeRiderCount: 3 }, hb: { liveNow: true, activeRiderCount: 1 }, hc: { liveNow: false, activeRiderCount: 9 } },
    });
    // hb 는 원본이 5명으로 바뀌었지만 스냅샷 반영 전
    await db.doc("routeActivity/hb").set({ liveNow: true, activeRiderCount: 5 });
    await refreshWorldHighlightedCourses("hb");
    const g = (await db.doc("worldActivity/global").get()).data()!;
    assert.deepEqual(g.highlightedPublications, ["hb", "ha"]);
    assert.equal(g.livePulseCount, 8);
    assert.equal(g.activePublicationCount, 2);
  });
});

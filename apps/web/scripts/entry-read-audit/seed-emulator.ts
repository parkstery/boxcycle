/**
 * 에뮬레이터 시드 — **격리 에뮬레이터 전용**(운영 Firebase 는 절대 건드리지 않는다).
 *
 * 왜 (2026-11-30 · 07-entry-read-task A2) —
 * 조건 ③·④ 는 「기록이 있는 로그인 사용자」다. Firestore 에 최근 주행·저장 경로·
 * 도로망 데이터를 심고, 그 uid 로 로그인해 접속 read 를 세야 한다.
 *
 * 심는 방법: Auth/Firestore **에뮬레이터 REST**. Rules 를 우회(owner)하므로
 * 시드 자체는 제품 규칙과 무관하고, 앱이 읽을 때는 실제 Rules 가 적용된다.
 */

import { createHash } from "node:crypto";

const AUTH_HOST = "127.0.0.1:9099";
const FIRESTORE_HOST = "127.0.0.1:8080";
const PROJECT = "boxcycle-dc2df";
const DATABASE = "(default)";

/** sha256 hex 64자 — 공개 코스 지문 조회(firestoreCourses)가 쓰는 형식. */
function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

export type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { nullValue: null }
  | { arrayValue: { values: FirestoreValue[] } }
  | { mapValue: { fields: Record<string, FirestoreValue> } };

export type SeedSummary = {
  uid: string;
  rides: number;
  savedRoutes: number;
  conquestChunks: number;
  conquestTraces: number;
};

export function str(v: string): FirestoreValue {
  return { stringValue: v };
}
export function int(v: number): FirestoreValue {
  return { integerValue: String(v) };
}
export function num(v: number): FirestoreValue {
  return { doubleValue: v };
}
export function bool(v: boolean): FirestoreValue {
  return { booleanValue: v };
}
export function ts(v: string): FirestoreValue {
  return { timestampValue: v };
}
export function nullValue(): FirestoreValue {
  return { nullValue: null };
}
export function arr(values: FirestoreValue[]): FirestoreValue {
  return { arrayValue: { values } };
}
export function map(fields: Record<string, FirestoreValue>): FirestoreValue {
  return { mapValue: { fields } };
}

function docName(path: string): string {
  return `projects/${PROJECT}/databases/${DATABASE}/documents/${path}`;
}

async function commitDocs(
  writes: { path: string; fields: Record<string, FirestoreValue> }[],
): Promise<void> {
  if (writes.length === 0) return;
  const res = await postWrites(writes);
  if (res.ok) return;
  // 배치 실패 시 한 문서씩 다시 시도해 **어느 문서가** 거부되는지 특정한다.
  for (const w of writes) {
    const one = await postWrites([w]);
    if (!one.ok) {
      throw new Error(
        `[seed] Firestore commit 실패 (${one.status}) path=${w.path}: ${one.text.slice(0, 300)}`,
      );
    }
  }
  throw new Error(`[seed] Firestore commit 실패 (${res.status}): ${res.text.slice(0, 300)}`);
}

async function postWrites(
  writes: { path: string; fields: Record<string, FirestoreValue> }[],
): Promise<{ ok: boolean; status: number; text: string }> {
  const body = {
    // Firestore REST 의 Write proto 에 `create` 은 없다 — 문서 생성은 `update`(마스크 없음)로 한다.
    writes: writes.map((w) => ({ update: { name: docName(w.path), fields: w.fields } })),
  };
  const res = await fetch(
    `http://${FIRESTORE_HOST}/v1/projects/${PROJECT}/databases/${DATABASE}/documents:commit`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer owner",
      },
      body: JSON.stringify(body),
    },
  );
  return { ok: res.ok, status: res.status, text: await res.text() };
}

/** Auth 에뮬레이터에 이메일 계정을 만든다. uid 를 돌려준다. */
export async function createEmailUser(
  email: string,
  password: string,
): Promise<{ uid: string }> {
  const res = await fetch(
    `http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  const json = (await res.json()) as { localId?: string; error?: { message?: string } };
  if (!res.ok || !json.localId) {
    throw new Error(
      `[seed] Auth signUp 실패 (${res.status}): ${json.error?.message ?? "알 수 없음"}`,
    );
  }
  return { uid: json.localId };
}

function rideFields(uid: string, index: number): Record<string, FirestoreValue> {
  const endedAt = new Date(Date.now() - index * 3_600_000).toISOString();
  return {
    userId: str(uid),
    endedAt: ts(endedAt),
    elapsedSec: int(600 + index * 7),
    distanceMeters: int(4000 + index * 130),
    avgSpeedKmh: num(18 + (index % 9)),
    caloriesEstimate: int(180 + index * 5),
    routeDistanceMeters: int(4000 + index * 130),
    routeDurationSec: int(600 + index * 7),
    source: str("web"),
    status: str("completed"),
    createdAt: ts(endedAt),
    updatedAt: ts(endedAt),
    routeId: str(`route-${index}`),
    publicationId: nullValue(),
    routeEntry: nullValue(),
    routeName: str(`시드 주행 ${index + 1}`),
    completionRatio: num(1),
  };
}

function savedRouteFields(uid: string, index: number): Record<string, FirestoreValue> {
  const now = new Date(Date.now() - index * 7_200_000).toISOString();
  const coords = [
    [126.92 + index * 0.001, 37.55 + index * 0.001],
    [126.93 + index * 0.001, 37.56 + index * 0.001],
    [126.94 + index * 0.001, 37.57 + index * 0.001],
  ];
  return {
    userId: str(uid),
    name: str(`시드 경로 ${index + 1}`),
    profile: str(index % 2 === 0 ? "cycling" : "walking"),
    startLngLat: arr([num(coords[0][0]!), num(coords[0][1]!)]),
    endLngLat: arr([num(coords[2][0]!), num(coords[2][1]!)]),
    waypointsLngLat: arr([]),
    geometryType: str("LineString"),
    geometryCoordsJson: str(JSON.stringify(coords)),
    distanceMeters: int(5200 + index * 90),
    durationSec: int(900 + index * 11),
    source: str("web"),
    createdAt: ts(now),
    updatedAt: ts(now),
    completed: int(index % 3 === 0 ? 1 : 0),
    completedAt: index % 3 === 0 ? ts(now) : nullValue(),
    expiresAt: index % 3 === 0 ? nullValue() : ts(new Date(Date.now() + 86_400_000).toISOString()),
    lastRideId: nullValue(),
    lastProgressRatio: num(index % 3 === 0 ? 1 : 0.4),
    // 공개 코스 지문 조회는 **64자 sha256 hex** 만 후보로 본다(firestoreCourses).
    // 다른 값을 넣으면 그 경로가 아예 조회되지 않아 측정에서 사라진다.
    routeFingerprint: str(sha256Hex(`seed-route-${index}`)),
  };
}

/**
 * 「기록이 있는 로그인 사용자」를 만든다.
 * - 최근 주행 rides N건 · 저장 경로 savedRoutes N건
 * - 내 도로망(conquest) 요약 + chunks + traces
 * - users/{uid} 프로필(닉네임 포함 — 닉네임 대기로 막히지 않게)
 */
export async function seedUserRecords(
  uid: string,
  opts?: { rideCount?: number; savedRouteCount?: number; chunkCount?: number; traceCount?: number },
): Promise<SeedSummary> {
  const rideCount = opts?.rideCount ?? 40;
  const savedRouteCount = opts?.savedRouteCount ?? 40;
  const chunkCount = opts?.chunkCount ?? 6;
  const traceCount = opts?.traceCount ?? 6;
  const writes: { path: string; fields: Record<string, FirestoreValue> }[] = [];

  for (let i = 0; i < rideCount; i += 1) {
    writes.push({ path: `rides/seed-ride-${uid.slice(0, 6)}-${i}`, fields: rideFields(uid, i) });
  }
  for (let i = 0; i < savedRouteCount; i += 1) {
    writes.push({
      path: `savedRoutes/seed-route-${uid.slice(0, 6)}-${i}`,
      fields: savedRouteFields(uid, i),
    });
  }

  // conquest 요약 — roadSync.updatedAt 와 부모 updatedAt 가 초/나노초까지 같아야 유효 토큰이다.
  const epochSeconds = Math.floor(Date.now() / 1000);
  const epochNanos = 0;
  writes.push({
    path: `conquest/${uid}`,
    fields: {
      roadSync: map({
        schema: int(1),
        epoch: str("seed-epoch"),
        version: int(1),
        updatedAt: map({
          seconds: int(epochSeconds),
          nanoseconds: int(epochNanos),
        }),
      }),
      updatedAt: map({
        seconds: int(epochSeconds),
        nanoseconds: int(epochNanos),
      }),
      updatedAtIso: str(new Date().toISOString()),
    },
  });
  for (let i = 0; i < chunkCount; i += 1) {
    writes.push({
      path: `conquest/${uid}/chunks/seed-chunk-${i}`,
      fields: {
        id: str(`seed-chunk-${i}`),
        cells: map({ [`20_${i}_1`]: str("2026-11-30") }),
        roadSyncCursor: str("seed-epoch:0000000000000001"),
      },
    });
  }
  for (let i = 0; i < traceCount; i += 1) {
    writes.push({
      path: `conquest/${uid}/traces/seed-trace-${i}`,
      fields: {
        id: str(`seed-trace-${i}`),
        newMeters: num(120 + i * 10),
        day: str("2026-11-30"),
        // trace 문서는 geometry map 이 아니라 **평탄 좌표 배열**(`path`)로 저장된다(firestoreConquest decodeTrace).
        path: arr([
          num(126.9),
          num(37.5),
          num(126.905),
          num(37.505),
          num(126.91),
          num(37.51),
        ]),
        roadSyncCursor: str("seed-epoch:0000000000000001"),
      },
    });
  }

  writes.push({
    path: `users/${uid}`,
    fields: {
      nickname: str(`seed${uid.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8)}`),
      tier: str("free"),
      createdAt: ts(new Date().toISOString()),
      updatedAt: ts(new Date().toISOString()),
    },
  });

  await commitDocs(writes);

  return {
    uid,
    rides: rideCount,
    savedRoutes: savedRouteCount,
    conquestChunks: chunkCount,
    conquestTraces: traceCount,
  };
}

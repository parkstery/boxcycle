import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type FirestoreError,
  type Unsubscribe,
} from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getFirebaseApp, getFirebaseFirestore } from "../../firebase/app";
import { countTrailMembersFresh } from "./firestoreTrail";
import { TRAIL_ACTIVITY_TOUCH_MIN_INTERVAL_MS, TRAIL_PRESENCE_STALE_MS } from "../trailLivePolicy";
import { countTrailLiveRidersFresh } from "./firestoreTrailLivePublicationRides";
import { trailHasConfiguredRoute } from "../trailAccessPolicy";
import { TRAILS_COLLECTION } from "./firestoreTrailPaths";
import type { TrailInstance } from "../trailTypes";
import { resolvePublicationIdFromDoc } from "../../firebase/converters";
import { parseTrailCoreFields, parseTrailInstance, parseTrailListingGeo, timestampToMs } from "./trailDocParse";
import {
  enterListingRefreshReadScope,
  leaveListingRefreshReadScope,
  noteListingRefreshRead,
  noteListingRefreshRun,
  noteListingRefreshSchedule,
} from "../../debug/touchActivityMeters";
import { trackVisibilityListener } from "../../debug/visibilityReadMeters";

/** Trailhead 공개 목록 — realtime 단일 진실 (자문: openTrailInstances) */
export const OPEN_TRAIL_LISTINGS_COLLECTION = "openTrailListings";

const OPEN_TRAIL_LISTINGS_LIMIT = 40;

/**
 * updatedAt 이 이보다 오래된 listing 은 stale(유령) 취급 — 표시 제외 + 재계산 예약.
 * 삭제는 클라이언트 주도(refreshOpenTrailListingFromTrail)라 마지막 라이더가 탭을
 * 닫으면 riderCount≥1 인 채 영원히 남을 수 있다. 실제 활성 Trail 이면 재계산이
 * updatedAt 을 갱신해 스스로 목록에 복귀한다.
 */
export const OPEN_TRAIL_LISTING_STALE_MS = TRAIL_PRESENCE_STALE_MS;

type OpenTrailListingDoc = {
  trailId: string;
  hostUid: string;
  displayNumber: number;
  regionLabel: string | null;
  distanceKm: number | null;
  publicationId: string;
  riderCount: number;
  /** Trail 생성 시각 — 목록 정렬용(불변) */
  createdAt: Timestamp | ReturnType<typeof serverTimestamp>;
  updatedAt: ReturnType<typeof serverTimestamp>;
};

/** 공개 Trail 목록 — 최신 생성 우선, 동률 시 id 로 고정 */
export function compareOpenTrailsForListing(a: TrailInstance, b: TrailInstance): number {
  const aMs = a.createdAtMs ?? 0;
  const bMs = b.createdAtMs ?? 0;
  if (bMs !== aMs) return bMs - aMs;
  return a.id.localeCompare(b.id);
}

function resolveListingPublicationId(data: Record<string, unknown>): string | null {
  return resolvePublicationIdFromDoc(data);
}

function listingRef(trailId: string) {
  return doc(getFirebaseFirestore(), OPEN_TRAIL_LISTINGS_COLLECTION, trailId);
}

/** listing riderCount — RunAggregationQuery 없이 trail 메타·소량 scan */
async function countTrailActiveParticipantsForTrail(trail: TrailInstance): Promise<number> {
  // liveRiderCount 메타는 lastActivityAt 이 신선할 때만 신뢰 — stale 메타가 정리를 막지 않게
  const metaFresh =
    trail.lastActivityAtMs != null &&
    Date.now() - trail.lastActivityAtMs <= TRAIL_PRESENCE_STALE_MS;
  const metaCount =
    metaFresh && typeof trail.liveRiderCount === "number" && Number.isFinite(trail.liveRiderCount)
      ? Math.max(0, Math.floor(trail.liveRiderCount))
      : 0;
  const [live, members] = await Promise.all([
    countTrailLiveRidersFresh(trail.id).catch(() => 0),
    countTrailMembersFresh(trail.id).catch(() => 0),
  ]);
  return Math.max(metaCount, live, members);
}

async function loadTrailForListing(trailId: string): Promise<TrailInstance | null> {
  const snap = await getDoc(doc(getFirebaseFirestore(), TRAILS_COLLECTION, trailId));
  noteListingRefreshRead();
  if (!snap.exists()) return null;
  const data = snap.data() as Record<string, unknown>;
  return {
    ...parseTrailInstance(snap.id, data),
    liveRiderCount:
      typeof data.liveRiderCount === "number" && Number.isFinite(data.liveRiderCount)
        ? Math.max(0, Math.floor(data.liveRiderCount))
        : undefined,
  };
}

/** MENU·Trailhead — 활성 라이더가 1명 이상인 listing 만 */
export function isActiveOpenTrailListing(trail: TrailInstance): boolean {
  return (trail.liveRiderCount ?? 0) > 0;
}

function isListableTrail(trail: TrailInstance): boolean {
  return (
    trail.status === "open" &&
    trail.visibility === "open" &&
    trailHasConfiguredRoute(trail)
  );
}

function listingToTrailInstance(
  trailId: string,
  data: Record<string, unknown>,
): TrailInstance {
  return {
    id: trailId,
    ...parseTrailCoreFields(data),
    ...parseTrailListingGeo(data),
    visibility: "open",
    status: "open",
    createdAtMs: timestampToMs(data.createdAt),
    lastActivityAtMs: null,
    liveRiderCount:
      typeof data.riderCount === "number" && Number.isFinite(data.riderCount)
        ? Math.max(0, Math.floor(data.riderCount))
        : 0,
  };
}

export async function fetchOpenTrailListingPublicationId(trailId: string): Promise<string | null> {
  const snap = await getDoc(listingRef(trailId));
  if (!snap.exists()) return null;
  return resolveListingPublicationId(snap.data() as Record<string, unknown>);
}

export async function fetchOpenTrailsForCourse(publicationId: string): Promise<TrailInstance[]> {
  const listings = collection(getFirebaseFirestore(), OPEN_TRAIL_LISTINGS_COLLECTION);
  const result = await getDocs(query(listings, where("publicationId", "==", publicationId), limit(OPEN_TRAIL_LISTINGS_LIMIT)));
  const oldest = Date.now() - OPEN_TRAIL_LISTING_STALE_MS;
  return result.docs
    .filter((snap) => (timestampToMs(snap.data().updatedAt) ?? 0) >= oldest)
    .map((snap) => listingToTrailInstance(snap.id, snap.data()))
    .filter(isActiveOpenTrailListing);
}

export async function removeOpenTrailListing(trailId: string): Promise<void> {
  await deleteDoc(listingRef(trailId)).catch(() => {});
}

async function refreshOpenTrailListingFromTrailBody(trailId: string): Promise<void> {
  const trail = await loadTrailForListing(trailId);
  if (!trail || !isListableTrail(trail)) {
    await removeOpenTrailListing(trailId);
    if (trail) markTrailUnlistable(trailId);
    return;
  }
  unlistableUntil.delete(trailId);
  const riderCount = await countTrailActiveParticipantsForTrail(trail).catch(() => 0);
  if (riderCount <= 0) {
    await removeOpenTrailListing(trailId);
    return;
  }
  const authUid = getAuth(getFirebaseApp()).currentUser?.uid ?? null;
  const existingSnap = await getDoc(listingRef(trailId)).catch(() => null);
  noteListingRefreshRead();
  const listingExists = existingSnap?.exists() ?? false;
  const existingCreated = listingExists ? existingSnap?.data()?.createdAt : undefined;
  const createdAt =
    existingCreated != null
      ? (existingCreated as Timestamp)
      : trail.createdAtMs != null
        ? Timestamp.fromMillis(trail.createdAtMs)
        : Timestamp.now();
  const payload: OpenTrailListingDoc = {
    trailId: trail.id,
    hostUid: trail.hostUid,
    displayNumber: trail.displayNumber,
    regionLabel: trail.regionLabel,
    distanceKm: trail.distanceKm,
    publicationId: trail.publicationId!,
    riderCount,
    createdAt,
    updatedAt: serverTimestamp(),
  };
  const ref = listingRef(trailId);
  if (!listingExists) {
    if (authUid !== trail.hostUid) return;
    await setDoc(ref, payload, { merge: true });
    return;
  }
  if (authUid === trail.hostUid) {
    await setDoc(ref, payload, { merge: true });
    return;
  }
  await updateDoc(ref, {
    riderCount,
    updatedAt: serverTimestamp(),
  }).catch(() => {});
}

type ListingRefreshClock = {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (id: unknown) => void;
};

const defaultListingClock: ListingRefreshClock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) =>
    typeof window !== "undefined" ? window.setTimeout(fn, ms) : setTimeout(fn, ms),
  clearTimeout: (id) => {
    if (typeof window !== "undefined") window.clearTimeout(id as number);
    else clearTimeout(id as ReturnType<typeof setTimeout>);
  },
};

let listingClock: ListingRefreshClock = defaultListingClock;
let listingRefreshBody = refreshOpenTrailListingFromTrailBody;

/** `trails/{id}` 메타·활성 인원 기준으로 listing upsert 또는 제거 */
export async function refreshOpenTrailListingFromTrail(trailId: string): Promise<void> {
  noteListingRefreshRun();
  enterListingRefreshReadScope();
  try {
    await listingRefreshBody(trailId);
  } finally {
    leaveListingRefreshReadScope();
  }
}

const refreshScheduled = new Map<string, unknown>();
const refreshLastRunAt = new Map<string, number>();
/**
 * 목록에 오를 수 없는 Trail(비공개 등)은 예약 재계산을 건너뛴다(비용 L9). 종전에는 30초마다 Trail 을
 * 읽고 없는 목록 문서를 지웠다 — 혼자 비공개 주행에서 분당 삭제 3.6회(2026-11-04 실측).
 * 공개 전환은 직접 재계산(`setTrailVisibility`)과 서버 트리거가 맡고, 값이 낡을 때를 대비해 10분마다 다시 본다.
 */
const unlistableUntil = new Map<string, number>();
const UNLISTABLE_RECHECK_MS = 600_000;

export function markTrailUnlistable(trailId: string): void {
  unlistableUntil.set(trailId, listingClock.now() + UNLISTABLE_RECHECK_MS);
}
const createdAtBackfillScheduled = new Set<string>();

/** 같은 Trail 재계산 실행 간 최소 간격 — 읽기 비용 상한 */
const REFRESH_MIN_INTERVAL_MS = TRAIL_ACTIVITY_TOUCH_MIN_INTERVAL_MS;

/** DEV·단위시험용. debounce·최소 간격 값은 바꾸지 않는다. */
export function resetOpenTrailListingRefreshForTests(opts?: {
  clock?: Partial<ListingRefreshClock>;
  refreshBody?: (trailId: string) => Promise<void>;
}): void {
  for (const id of refreshScheduled.values()) listingClock.clearTimeout(id);
  refreshScheduled.clear();
  refreshLastRunAt.clear();
  unlistableUntil.clear();
  listingClock = {
    now: opts?.clock?.now ?? defaultListingClock.now,
    setTimeout: opts?.clock?.setTimeout ?? defaultListingClock.setTimeout,
    clearTimeout: opts?.clock?.clearTimeout ?? defaultListingClock.clearTimeout,
  };
  listingRefreshBody = opts?.refreshBody ?? refreshOpenTrailListingFromTrailBody;
}

/**
 * presence·livePublicationRides 갱신 시 listing 동기화 예약.
 * 기존 예약은 유지한다(타이머 리셋 방식은 1Hz 하트비트 스트림에서 실행이 영원히
 * 밀리는 기아를 일으켰음). 실행 후 REFRESH_MIN_INTERVAL_MS 안의 재예약은 그만큼 미룬다.
 */
export function scheduleOpenTrailListingRefresh(trailId: string, debounceMs = 2_500): void {
  noteListingRefreshSchedule();
  if (refreshScheduled.has(trailId)) return;
  if (listingClock.now() < (unlistableUntil.get(trailId) ?? 0)) return;
  const lastRun = refreshLastRunAt.get(trailId) ?? 0;
  const wait = Math.max(debounceMs, lastRun + REFRESH_MIN_INTERVAL_MS - listingClock.now());
  const id = listingClock.setTimeout(() => {
    refreshScheduled.delete(trailId);
    refreshLastRunAt.set(trailId, listingClock.now());
    void refreshOpenTrailListingFromTrail(trailId).catch(() => {});
  }, wait);
  refreshScheduled.set(trailId, id);
}

/** listing + `livePublicationRides` CG 보강 행 병합 — 주행 중 Trail MENU */
export function mergeActiveOpenTrailRows(
  fromListings: TrailInstance[],
  fromActiveRides: TrailInstance[],
): TrailInstance[] {
  const byId = new Map<string, TrailInstance>();
  for (const t of fromActiveRides) {
    if (t.status !== "open" || t.visibility !== "open") continue;
    if (!isActiveOpenTrailListing(t)) continue;
    byId.set(t.id, t);
  }
  for (const t of fromListings) {
    if (!isActiveOpenTrailListing(t)) continue;
    const base = byId.get(t.id);
    byId.set(
      t.id,
      base
        ? {
            ...base,
            ...t,
            id: t.id,
            liveRiderCount: Math.max(t.liveRiderCount ?? 0, base.liveRiderCount ?? 0),
          }
        : t,
    );
  }
  return [...byId.values()].sort(compareOpenTrailsForListing);
}

/** 공개 Trail 요약 구독. 주행 중 읽기 전용 소비자는 유령 행을 로컬에서 만료시킨다. */
export function subscribeOpenTrailListings(
  onChange: (rows: TrailInstance[]) => void,
  onError?: (e: FirestoreError) => void,
  { readOnly = false }: { readOnly?: boolean } = {},
): Unsubscribe {
  const db = getFirebaseFirestore();
  const listingsQuery = query(
    collection(db, OPEN_TRAIL_LISTINGS_COLLECTION),
    orderBy("updatedAt", "desc"),
    limit(OPEN_TRAIL_LISTINGS_LIMIT),
  );

  let expiryTimer: ReturnType<typeof setTimeout> | undefined;
  const unsubscribe = trackVisibilityListener(
    "openTrailListings",
    onSnapshot(
      listingsQuery,
      { includeMetadataChanges: readOnly },
      (snap) => {
        if (readOnly && snap.metadata.fromCache) return;
        clearTimeout(expiryTimer);
        const entries = snap.docs.map((d) => {
          const data = d.data({ serverTimestamps: "estimate" }) as Record<string, unknown>;
          const updatedMs = timestampToMs(data.updatedAt);
          return {
            row: listingToTrailInstance(d.id, data),
            expiresAt: updatedMs == null ? 0 : updatedMs + OPEN_TRAIL_LISTING_STALE_MS,
          };
        });
        const publishRows = () => {
          const nowMs = Date.now();
          let nextExpiry = Infinity;
          const rows: TrailInstance[] = [];
          for (const { row, expiresAt } of entries) {
            if (expiresAt <= nowMs) {
              if (!readOnly) scheduleOpenTrailListingRefresh(row.id);
              continue;
            }
            if (!isActiveOpenTrailListing(row)) continue;
            if (!readOnly && row.createdAtMs == null && !createdAtBackfillScheduled.has(row.id)) {
              createdAtBackfillScheduled.add(row.id);
              scheduleOpenTrailListingRefresh(row.id, 500);
            }
            rows.push(row);
            nextExpiry = Math.min(nextExpiry, expiresAt);
          }
          if (readOnly && Number.isFinite(nextExpiry)) {
            expiryTimer = setTimeout(publishRows, Math.max(1, nextExpiry - Date.now()));
          }
          onChange(rows.sort(compareOpenTrailsForListing));
        };
        publishRows();
      },
      (err) => {
        clearTimeout(expiryTimer);
        onError?.(err);
      },
    ),
  );
  return () => {
    clearTimeout(expiryTimer);
    unsubscribe();
  };
}

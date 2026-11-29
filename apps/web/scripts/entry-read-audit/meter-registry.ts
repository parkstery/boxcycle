/**
 * 접속 시 read 계측 레지스트리 — **측정 전용**(제품 코드 아님).
 *
 * 왜 (2026-11-30 · 07-entry-read-task A) —
 * Chief 관찰: Firebase 콘솔 60분 그래프의 봉우리 4개 = 라이더 4명이 각자 앱에 접속한 순간.
 * 봉우리가 어느 경로에서 오는지 **숫자로** 말하려면 접속 1회 동안의
 * 「경로별 서버 조회 횟수 · 반환 문서 수 · 캐시 여부」가 필요하다.
 *
 * DEV `window.__rtwReadSubs()` 는 일부 구독 현황용이라 과금 장부가 아니다(06 문서 42행).
 * 그래서 SDK read API 를 감는 계측 모듈을 **Vite 별칭**으로 심는다.
 * 제품 소스는 한 줄도 건드리지 않는다(07 지시 A4 · B 헤더).
 *
 * 계측 대상 read API: getDoc / getDocs / getDocFromCache / getDocsFromCache /
 * getDocFromServer / getDocsFromServer / onSnapshot / runTransaction(tx.get) /
 * getCountFromServer / getAggregateFromServer.
 */

export type ReadKind =
  | "getDoc"
  | "getDocs"
  | "getDocFromCache"
  | "getDocsFromCache"
  | "getDocFromServer"
  | "getDocsFromServer"
  | "onSnapshot"
  | "txGet"
  | "count"
  | "aggregate";

export type ReadEvent = {
  seq: number;
  /** performance.now() — 페이지 네비게이션 시작 기준 ms */
  atMs: number;
  kind: ReadKind;
  /** Firestore 경로. 컬렉션 그룹은 `group:<id>`, 문서는 `users/abc` */
  path: string;
  /** 서버 요청 수 — 리스너 최초 스냅샷=1, 이후 서버 push=0 */
  requests: number;
  /** 반환 문서 수 — 리스너는 최초 스냅샷만 */
  docs: number;
  fromCache: boolean;
  ok: boolean;
  /** onSnapshot 구독 id */
  listenerId: number | null;
  /** 리스너 최초 스냅샷 여부 */
  initial: boolean;
};

export type PathSummary = {
  path: string;
  /** 호출 합계 (리스너 push 포함) */
  calls: number;
  /** 서버 요청 수 — 과금에 가까운 지표 */
  serverRequests: number;
  /** 캐시에서 끝난 요청 수 */
  cacheRequests: number;
  /** 반환 문서 수 합계 */
  docs: number;
  errors: number;
  listenerOpens: number;
  listenerPushes: number;
  kinds: Record<string, number>;
  firstAtMs: number;
  lastAtMs: number;
  /** 같은 경로가 한 접속에서 2회 이상 서버 조회됐는가 */
  duplicated: boolean;
};

export type EntryReadMeter = {
  events: ReadEvent[];
  reset: () => void;
  snapshot: () => ReadEvent[];
  summarize: () => PathSummary[];
};

type MeterGlobal = typeof globalThis & {
  __entryReadMeter?: EntryReadMeter;
};

/** Firebase v12 QueryImpl 의 경로 파생 — SDK 내부 필드(비공식)라 실패해도 조용히 넘어간다. */
type QueryImplLike = {
  path?: { segments?: unknown };
  collectionGroup?: unknown;
  limit?: unknown;
};

type TargetLike = {
  path?: unknown;
  type?: unknown;
  _query?: QueryImplLike;
};

/**
 * 읽기 대상의 Firestore 경로를 문자열로 뽑는다.
 * - 문서 참조: `users/abc` (public `path`)
 * - 컬렉션 쿼리: `savedRoutes` (QueryImpl.path.segments)
 * - 컬렉션 그룹 쿼리: `group:routeActivity` (QueryImpl.collectionGroup)
 * - 조회 한도가 있으면 `?limit=N` 을 붙인다 — **저장 경로 목록(50) 과 TTL 백필 검사(500)
 *   을 구분하려면 필수**다(06 표에 TTL 백필이 별도 행이다).
 */
export function describeTarget(target: unknown): string {
  if (!target || typeof target !== "object") return "unknown";
  const t = target as TargetLike;
  if (t.type === "document" && typeof t.path === "string" && t.path.length > 0) {
    return t.path;
  }
  const impl = t._query;
  if (impl && typeof impl === "object") {
    const group = impl.collectionGroup;
    if (typeof group === "string" && group.length > 0) {
      return `group:${group}${limitSuffix(impl.limit)}`;
    }
    const segments = impl.path?.segments;
    if (Array.isArray(segments) && segments.length > 0) {
      const parts = segments.filter((s): s is string => typeof s === "string");
      if (parts.length > 0) return `${parts.join("/")}${limitSuffix(impl.limit)}`;
    }
  }
  if (typeof t.path === "string" && t.path.length > 0) return t.path;
  return "unknown";
}

function limitSuffix(limit: unknown): string {
  return typeof limit === "number" && Number.isFinite(limit) && limit > 0 ? `?limit=${limit}` : "";
}

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

export function summarizeEvents(events: readonly ReadEvent[]): PathSummary[] {
  const byPath = new Map<string, PathSummary>();
  for (const ev of events) {
    let row = byPath.get(ev.path);
    if (!row) {
      row = {
        path: ev.path,
        calls: 0,
        serverRequests: 0,
        cacheRequests: 0,
        docs: 0,
        errors: 0,
        listenerOpens: 0,
        listenerPushes: 0,
        kinds: {},
        firstAtMs: ev.atMs,
        lastAtMs: ev.atMs,
        duplicated: false,
      };
      byPath.set(ev.path, row);
    }
    row.calls += 1;
    if (ev.requests > 0) {
      if (ev.fromCache) row.cacheRequests += ev.requests;
      else row.serverRequests += ev.requests;
    }
    row.docs += ev.docs;
    if (!ev.ok) row.errors += 1;
    if (ev.kind === "onSnapshot") {
      if (ev.initial) row.listenerOpens += 1;
      else row.listenerPushes += 1;
    }
    row.kinds[ev.kind] = (row.kinds[ev.kind] ?? 0) + 1;
    if (ev.atMs < row.firstAtMs) row.firstAtMs = ev.atMs;
    if (ev.atMs > row.lastAtMs) row.lastAtMs = ev.atMs;
  }
  const out = [...byPath.values()];
  for (const row of out) row.duplicated = row.serverRequests >= 2;
  out.sort((a, b) => b.serverRequests - a.serverRequests || b.docs - a.docs);
  return out;
}

export function createMeter(): EntryReadMeter {
  const events: ReadEvent[] = [];
  return {
    events,
    reset() {
      events.length = 0;
    },
    snapshot() {
      return events.slice();
    },
    summarize() {
      return summarizeEvents(events);
    },
  };
}

export function getMeter(): EntryReadMeter {
  const g = globalThis as MeterGlobal;
  if (!g.__entryReadMeter) g.__entryReadMeter = createMeter();
  return g.__entryReadMeter;
}

/** 계측 모듈이 앱에 심힐 때 자동으로 전역 등록한다. */
export function installMeter(): EntryReadMeter {
  return getMeter();
}

export function recordReadEvent(input: {
  kind: ReadKind;
  path: string;
  requests: number;
  docs: number;
  fromCache: boolean;
  ok: boolean;
  listenerId: number | null;
  initial: boolean;
}): void {
  const meter = getMeter();
  meter.events.push({
    seq: meter.events.length + 1,
    atMs: nowMs(),
    kind: input.kind,
    path: input.path,
    requests: input.requests,
    docs: input.docs,
    fromCache: input.fromCache,
    ok: input.ok,
    listenerId: input.listenerId,
    initial: input.initial,
  });
}

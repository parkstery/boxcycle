/**
 * 계측된 `firebase/firestore` — **Vite 별칭 전용**(제품 코드 아님).
 *
 * 왜 (2026-11-30 · 07-entry-read-task A1) —
 * 접속 시 read 봉우리를 **경로별로** 세려면 SDK read API 를 지나야 한다.
 * 제품 소스에 계측 코드를 박으면 이후 제거 비용이 생기므로,
 * `scripts/entry-read-audit/vite.entry-read-audit.config.ts` 가 이 파일을
 * `firebase/firestore` 대신 물리게 만든다. 앱 코드는 그대로다.
 *
 * 원본은 `@firebase/firestore` 에서 직접 가져온다.
 * `firebase/firestore` 는 `export * from '@firebase/firestore'` 인 껍데기라
 * 여기서 직접 가져와도 **같은 모듈 인스턴스**다(중복 초기화 위험 없음).
 *
 * ⚠️ `export *` 와 같은 이름의 로컬 export 가 겹치면 로컬이 이긴다(ESM 규칙).
 *    그래서 타입은 `typeof real.xxx` 로 원본 그대로 유지한다.
 */

import * as real from "@firebase/firestore";
import {
  describeTarget,
  installMeter,
  recordReadEvent,
  type ReadKind,
} from "./meter-registry";

export * from "@firebase/firestore";

installMeter();

type AnyFn = (...args: never[]) => unknown;

function isFn(v: unknown): v is AnyFn {
  return typeof v === "function";
}

function snapshotSize(snapshot: unknown): number {
  const s = snapshot as { size?: unknown } | null;
  return typeof s?.size === "number" ? s.size : 0;
}

function snapshotFromCache(snapshot: unknown): boolean {
  const s = snapshot as { metadata?: { fromCache?: unknown } } | null;
  return s?.metadata?.fromCache === true;
}

function snapshotExists(snapshot: unknown): boolean {
  // DocumentSnapshot.exists 는 메서드다(값 비교면 항상 false → 운영 계측에서 문서 수 0).
  const s = snapshot as { exists?: unknown } | null;
  return typeof s?.exists === "function" ? (s.exists as () => boolean).call(s) === true : s?.exists === true;
}

/** 서버 요청 1회 + 반환 문서 수를 기록한다. */
function recordOneShot(
  kind: ReadKind,
  path: string,
  docs: number,
  fromCache: boolean,
  ok: boolean,
): void {
  recordReadEvent({
    kind,
    path,
    requests: 1,
    docs,
    fromCache,
    ok,
    listenerId: null,
    initial: false,
  });
}

/* ------------------------------------------------------------------ *
 * 1회성 조회
 * ------------------------------------------------------------------ */

const originalGetDocs = real.getDocs as unknown as (query: unknown) => Promise<unknown>;
export const getDocs = ((query: unknown) => {
  const path = describeTarget(query);
  return originalGetDocs(query).then(
    (snap) => {
      recordOneShot("getDocs", path, snapshotSize(snap), snapshotFromCache(snap), true);
      return snap;
    },
    (err: unknown) => {
      recordOneShot("getDocs", path, 0, false, false);
      throw err;
    },
  );
}) as typeof real.getDocs;

const originalGetDoc = real.getDoc as unknown as (ref: unknown) => Promise<unknown>;
export const getDoc = ((ref: unknown) => {
  const path = describeTarget(ref);
  return originalGetDoc(ref).then(
    (snap) => {
      recordOneShot("getDoc", path, snapshotExists(snap) ? 1 : 0, snapshotFromCache(snap), true);
      return snap;
    },
    (err: unknown) => {
      recordOneShot("getDoc", path, 0, false, false);
      throw err;
    },
  );
}) as typeof real.getDoc;

const originalGetDocsFromCache = real.getDocsFromCache as unknown as (
  query: unknown,
) => Promise<unknown>;
export const getDocsFromCache = ((query: unknown) => {
  const path = describeTarget(query);
  return originalGetDocsFromCache(query).then(
    (snap) => {
      recordOneShot("getDocsFromCache", path, snapshotSize(snap), true, true);
      return snap;
    },
    (err: unknown) => {
      recordOneShot("getDocsFromCache", path, 0, true, false);
      throw err;
    },
  );
}) as typeof real.getDocsFromCache;

const originalGetDocFromCache = real.getDocFromCache as unknown as (
  ref: unknown,
) => Promise<unknown>;
export const getDocFromCache = ((ref: unknown) => {
  const path = describeTarget(ref);
  return originalGetDocFromCache(ref).then(
    (snap) => {
      recordOneShot("getDocFromCache", path, snapshotExists(snap) ? 1 : 0, true, true);
      return snap;
    },
    (err: unknown) => {
      recordOneShot("getDocFromCache", path, 0, true, false);
      throw err;
    },
  );
}) as typeof real.getDocFromCache;

const originalGetDocsFromServer = real.getDocsFromServer as unknown as (
  query: unknown,
) => Promise<unknown>;
export const getDocsFromServer = ((query: unknown) => {
  const path = describeTarget(query);
  return originalGetDocsFromServer(query).then(
    (snap) => {
      recordOneShot("getDocsFromServer", path, snapshotSize(snap), false, true);
      return snap;
    },
    (err: unknown) => {
      recordOneShot("getDocsFromServer", path, 0, false, false);
      throw err;
    },
  );
}) as typeof real.getDocsFromServer;

const originalGetDocFromServer = real.getDocFromServer as unknown as (
  ref: unknown,
) => Promise<unknown>;
export const getDocFromServer = ((ref: unknown) => {
  const path = describeTarget(ref);
  return originalGetDocFromServer(ref).then(
    (snap) => {
      recordOneShot("getDocFromServer", path, snapshotExists(snap) ? 1 : 0, false, true);
      return snap;
    },
    (err: unknown) => {
      recordOneShot("getDocFromServer", path, 0, false, false);
      throw err;
    },
  );
}) as typeof real.getDocFromServer;

const originalGetCountFromServer = real.getCountFromServer as unknown as (
  query: unknown,
) => Promise<unknown>;
export const getCountFromServer = ((query: unknown) => {
  const path = describeTarget(query);
  return originalGetCountFromServer(query).then(
    (snap) => {
      recordOneShot("count", path, 0, false, true);
      return snap;
    },
    (err: unknown) => {
      recordOneShot("count", path, 0, false, false);
      throw err;
    },
  );
}) as typeof real.getCountFromServer;

const originalGetAggregateFromServer = real.getAggregateFromServer as unknown as (
  query: unknown,
  aggregateQueries: unknown,
) => Promise<unknown>;
export const getAggregateFromServer = ((query: unknown, aggregateQueries: unknown) => {
  const path = describeTarget(query);
  return originalGetAggregateFromServer(query, aggregateQueries).then(
    (snap) => {
      recordOneShot("aggregate", path, 0, false, true);
      return snap;
    },
    (err: unknown) => {
      recordOneShot("aggregate", path, 0, false, false);
      throw err;
    },
  );
}) as typeof real.getAggregateFromServer;

/* ------------------------------------------------------------------ *
 * 리스너 — 최초 스냅샷=서버 요청 1회, 이후 push=요청 0회
 * ------------------------------------------------------------------ */

let listenerSeq = 0;

const originalOnSnapshot = real.onSnapshot as unknown as (
  ...args: unknown[]
) => () => void;

export const onSnapshot = ((...args: unknown[]) => {
  const target = args[0];
  const path = describeTarget(target);
  const listenerId = listenerSeq;
  listenerSeq += 1;
  let initial = true;

  const recordNext = (snapshot: unknown): void => {
    recordReadEvent({
      kind: "onSnapshot",
      path,
      requests: initial ? 1 : 0,
      docs: initial ? snapshotSize(snapshot) : 0,
      fromCache: snapshotFromCache(snapshot),
      ok: true,
      listenerId,
      initial,
    });
    initial = false;
  };

  const args2 = args[1];
  const nextIndex = isFn(args2) ? 1 : 2;
  const next = args[nextIndex];

  if (isFn(next)) {
    const wrapped = args.slice();
    wrapped[nextIndex] = (snapshot: unknown) => {
      recordNext(snapshot);
      return (next as (s: unknown) => unknown)(snapshot);
    };
    return originalOnSnapshot(...wrapped);
  }

  // observer 객체 형태 — { next, error, complete }
  const observer = args2 as { next?: (snapshot: unknown) => void } | undefined;
  if (observer && typeof observer === "object" && isFn(observer.next)) {
    const originalNext = observer.next;
    const wrappedObserver = {
      ...observer,
      next: (snapshot: unknown) => {
        recordNext(snapshot);
        return originalNext(snapshot);
      },
    };
    const wrapped = args.slice();
    wrapped[1] = wrappedObserver;
    return originalOnSnapshot(...wrapped);
  }

  return originalOnSnapshot(...args);
}) as typeof real.onSnapshot;

/* ------------------------------------------------------------------ *
 * transaction — tx.get 을 계측
 * ------------------------------------------------------------------ */

const originalRunTransaction = real.runTransaction as unknown as (
  ...args: unknown[]
) => Promise<unknown>;

export const runTransaction = ((...args: unknown[]) => {
  const updateFunction = args[1];
  if (!isFn(updateFunction)) return originalRunTransaction(...args);
  const wrapped = async (tx: unknown): Promise<unknown> => {
    const proxied = new Proxy(tx as object, {
      get(target, prop, receiver) {
        if (prop === "get") {
          return async (ref: unknown): Promise<unknown> => {
            const path = describeTarget(ref);
            try {
              const snap = await (target as { get: (r: unknown) => Promise<unknown> }).get(ref);
              recordOneShot(
                "txGet",
                path,
                snapshotExists(snap) ? 1 : 0,
                false,
                true,
              );
              return snap;
            } catch (err: unknown) {
              recordOneShot("txGet", path, 0, false, false);
              throw err;
            }
          };
        }
        return Reflect.get(target, prop, receiver);
      },
    });
    return (updateFunction as (t: unknown) => unknown)(proxied);
  };
  return originalRunTransaction(args[0], wrapped);
}) as typeof real.runTransaction;

/**
 * 키별 in-flight 공유 — 같은 키의 **동시** 요청을 하나로 합친다.
 *
 * 왜 (2026-11-30 · 07-entry-read-task B) —
 * 접속 시 read 봉우리는 「같은 경로를 한 접속에 두 번 이상 읽는」 데서 생긴다.
 * 조회 대상(계정·조건)이 같으면 **시작만 겹친** 요청은 서버를 한 번만 치게 한다.
 *
 * 규칙 (이걸 어기면 갱신이 막힌다):
 * - **끝난 요청은 지운다.** 결과를 재사용하면 「저장·삭제 뒤의 정당한 갱신」이 막힌다.
 * - **실패도 지운다.** 실패를 공유하면 그 뒤의 재시도가 영영 못 한다.
 * - 키는 **조회 대상**을 뜻해야 한다(uid·조건). 화면·배열 identity 가 아니다.
 */

/** 진행 중인 요청만 들고 있는 맵 — 끝나면 지운다. */
export type KeyedInflight<T> = {
  /** 진행 중인 요청이 있으면 그것을 돌려주고, 없으면 새로 만든다. */
  run: (key: string, factory: () => Promise<T>) => Promise<T>;
  /** 진행 중인지 — 시험·계측용. */
  isInflight: (key: string) => boolean;
  /** 전부 버린다(로그아웃·계정 전환 정리용). */
  reset: () => void;
};

export function createKeyedInflight<T>(): KeyedInflight<T> {
  const inflight = new Map<string, Promise<T>>();
  const drop = (key: string, request: Promise<T>): void => {
    if (inflight.get(key) === request) inflight.delete(key);
  };
  return {
    run(key, factory) {
      const existing = inflight.get(key);
      if (existing) return existing;
      let started: Promise<T>;
      try {
        // factory 는 **동기로** 부른다 — 조회를 미루는 것은 봉우리 펴기다(금지).
        started = Promise.resolve(factory());
      } catch (err: unknown) {
        started = Promise.reject(err);
      }
      const tracked = started.finally(() => drop(key, tracked));
      inflight.set(key, tracked);
      return tracked;
    },
    isInflight(key) {
      return inflight.has(key);
    },
    reset() {
      inflight.clear();
    },
  };
}

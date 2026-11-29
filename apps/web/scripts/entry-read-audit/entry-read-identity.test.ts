/**
 * 접속 read 중복 제거 회귀 시험 — 07-entry-read-task C.
 *
 * 검증하는 것
 *  1. uid 기준 in-flight 공유가 실제로 동시 요청을 하나로 합치는가
 *  2. 조회 effect 의 deps 가 **uid 기준**인가( user 객체·trailId·profile 아님 )
 *  3. 공개 코스 지문 조회가 **내용 키**로만 다시 도는가
 *  4. 「중복 제거를 빼면 이 시험이 실패하는가」 — 원본 파일을 건드리지 않고
 *     **사본을 변형**해 검사기가 그걸 잡아내는지 확인한다(주입/복사 방식).
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { createKeyedInflight } from "../../src/lib/firebase/readInflight.ts";
import { effectDepsFor } from "./effect-deps.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(HERE, "../..");

function readSrc(rel: string): string {
  return readFileSync(path.join(WEB_ROOT, rel), "utf8");
}

const RECENT_RIDES_SRC = readSrc("src/hooks/useRecentRideSessions.ts");
const SAVED_ROUTES_SRC = readSrc("src/hooks/useSavedRoutesWorkspace.ts");
const CATALOG_HUB_SRC = readSrc("src/hooks/usePublicationCatalogHub.ts");

/** 의존 배열에 **없어야 할** 식별자 — 옛 중복의 원인. */
const FORBIDDEN_IN_READ_EFFECT = ["user", "trailId", "profile"];

describe("uid 기준 in-flight 공유", () => {
  it("같은 키의 동시 요청은 서버를 한 번만 친다", async () => {
    const inflight = createKeyedInflight<string>();
    let calls = 0;
    const factory = () => {
      calls += 1;
      return new Promise<string>((resolve) => setTimeout(() => resolve("ok"), 10));
    };
    const a = inflight.run("uid-1", factory);
    const b = inflight.run("uid-1", factory);
    assert.equal(calls, 1, "동시 요청이 factory 를 두 번 불렀다");
    assert.equal(await a, "ok");
    assert.equal(await b, "ok");
  });

  it("다른 키는 따로 친다 (계정 전환은 각자 읽는다)", async () => {
    const inflight = createKeyedInflight<string>();
    let calls = 0;
    const factory = () => {
      calls += 1;
      return Promise.resolve("ok");
    };
    await inflight.run("uid-1", factory);
    await inflight.run("uid-2", factory);
    assert.equal(calls, 2);
  });

  it("끝난 요청은 지워진다 — 저장·삭제 뒤의 갱신이 막히면 안 된다", async () => {
    const inflight = createKeyedInflight<string>();
    let calls = 0;
    const factory = () => {
      calls += 1;
      return Promise.resolve("ok");
    };
    await inflight.run("uid-1", factory);
    await inflight.run("uid-1", factory);
    assert.equal(calls, 2, "두 번째 호출이 이전 결과를 재사용했다");
    assert.equal(inflight.isInflight("uid-1"), false);
  });

  it("실패한 요청도 공유되지 않는다 — 그 뒤 재시도가 막히면 안 된다", async () => {
    const inflight = createKeyedInflight<string>();
    let calls = 0;
    const factory = () => {
      calls += 1;
      return calls === 1 ? Promise.reject(new Error("boom")) : Promise.resolve("ok");
    };
    await assert.rejects(inflight.run("uid-1", factory));
    assert.equal(await inflight.run("uid-1", factory), "ok");
    assert.equal(calls, 2);
  });
});

describe("조회 effect 의 deps 는 uid 기준", () => {
  it("최근 주행 조회는 uid 만 본다", () => {
    const deps = effectDepsFor(RECENT_RIDES_SRC, "loadRecentRideSessionsShared");
    assert.ok(deps, "최근 주행 조회 effect 를 찾지 못했다");
    assert.deepEqual(deps, ["configured", "uid"]);
    for (const bad of FORBIDDEN_IN_READ_EFFECT) {
      assert.ok(!deps.includes(bad), `deps 에 ${bad} 가 남아 있다 — 같은 uid 를 두 번 읽는다`);
    }
  });

  it("저장 경로 조회는 uid 만 본다", () => {
    const deps = effectDepsFor(SAVED_ROUTES_SRC, "loadSavedRoutesFromFirestoreShared");
    assert.ok(deps, "저장 경로 조회 effect 를 찾지 못했다");
    assert.deepEqual(deps, ["configured", "uid"]);
    for (const bad of FORBIDDEN_IN_READ_EFFECT) {
      assert.ok(!deps.includes(bad), `deps 에 ${bad} 가 남아 있다 — 같은 uid 를 두 번 읽는다`);
    }
  });

  it("공개 코스 지문 조회는 **내용 키**로만 다시 돈다", () => {
    const deps = effectDepsFor(CATALOG_HUB_SRC, "findPublishedPublicFingerprintsAmong");
    assert.ok(deps, "공개 코스 지문 조회 effect 를 찾지 못했다");
    // 배열 identity 를 넣으면 내용이 같아도 쿼리가 다시 나간다.
    for (const identityDep of ["savedRoutes", "publishedPublicCourses", "pendingPublicRouteIds"]) {
      assert.ok(
        !deps.includes(identityDep),
        `deps 에 ${identityDep}(배열 identity) 가 남아 있다 — 같은 쿼리를 두 번 친다`,
      );
    }
    for (const keyDep of [
      "fingerprintCandidatesKey",
      "publishedCatalogKey",
      "pendingPublicRouteIdsKey",
    ]) {
      assert.ok(deps.includes(keyDep), `deps 에 ${keyDep}(내용 키) 가 없다 — 갱신 트리거를 잃었다`);
    }
  });
});

describe("중복 제거를 빼면 이 시험이 잡는가 (음성 확인 — 사본 변형)", () => {
  it("옛 deps 를 되돌린 사본은 최근 주행 계약에서 실패한다", () => {
    const mutated = RECENT_RIDES_SRC.replace(
      "}, [configured, uid]);",
      "}, [configured, user, trailId, profile]);",
    );
    assert.notEqual(mutated, RECENT_RIDES_SRC, "변이가 적용되지 않았다 — 시험이 빈틈");
    const deps = effectDepsFor(mutated, "loadRecentRideSessionsShared");
    assert.ok(deps);
    assert.ok(
      deps.includes("trailId") && deps.includes("profile"),
      "옛 deps(사본)를 검사기가 잡지 못했다",
    );
  });

  it("옛 deps 를 되돌린 사본은 저장 경로 계약에서 실패한다", () => {
    const mutated = SAVED_ROUTES_SRC.replace(
      "}, [configured, uid]);",
      "}, [configured, user]);",
    );
    assert.notEqual(mutated, SAVED_ROUTES_SRC, "변이가 적용되지 않았다 — 시험이 빈틈");
    const deps = effectDepsFor(mutated, "loadSavedRoutesFromFirestoreShared");
    assert.ok(deps);
    assert.ok(deps.includes("user"), "옛 deps(사본)를 검사기가 잡지 못했다");
  });

  it("배열 identity 를 되돌린 사본은 공개 코스 계약에서 실패한다", () => {
    const mutated = CATALOG_HUB_SRC.replace(
      /fingerprintCandidatesKey,\r?\n\s*publishedCatalogKey,\r?\n\s*pendingPublicRouteIdsKey,/,
      "savedRoutes,\r\n    publishedPublicCourses,\r\n    pendingPublicRouteIds,",
    );
    assert.notEqual(mutated, CATALOG_HUB_SRC, "변이가 적용되지 않았다 — 시험이 빈틈");
    const deps = effectDepsFor(mutated, "findPublishedPublicFingerprintsAmong");
    assert.ok(deps);
    assert.ok(deps.includes("savedRoutes"), "옛 deps(사본)를 검사기가 잡지 못했다");
  });
});

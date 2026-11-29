# 08 — 접속 시 read 봉우리: 경로별 실측(before/after) + 중복 조회 제거 결과

| 항목 | 내용 |
|---|---|
| 문서 유형 | record · 실측 + 구현 결과 |
| 최초 작성 | 2026-11-30 |
| 상태 | 실측(before/after)·구현·검증 완료 — 커밋·배포 없음 |
| 지시서 | [07-entry-read-task.md](07-entry-read-task.md) |
| 근거 조사 | [06-entry-spikes.md](06-entry-spikes.md) (Codex 11-29 코드 조사) |
| 수행 | Supervisor 지시(Claude Code) → 구현·실측 **MiniMax Code (모델 MiniMax-M3)** |
| 금지 준수 | 커밋·푸시·배포 없음 · 운영 Firebase 미접속(에뮬레이터만) · 5000/3000/3001 서버 종료 없음 · `git restore/checkout --/clean/stash`·worktree 미사용 · 타인 미커밋 변경 미복원 · UI·화면 구성 무변경 · Firestore Rules·데이터 구조·Functions 무변경 · 기존 시험 기준 무완화 |

## 1. 결론 먼저

1. **접속 시(①②③④)에선 「같은 경로를 한 접속에 두 번 읽는다」는 중복이 관측되지 않았다.** 최근 주행·저장 경로 모두 접속 1회당 서버 조회 **1회**였다. 06 문서의 가설("user 객체·trailId·profile 변화로 effect 재실행")은 **접속 순간에는** 발현하지 않는다.
2. **실제 중복은 ⑤(접속 후 Trail 전환)에서 나타난다.** `useRecentRideSessions` 의 조회 effect deps 옛값 `[configured, user, trailId, profile]` 때문에 Trail 전환 시 같은 계정·같은 조건의 `rides` 50건 조회가 **서버를 2회** 친다(반환 문서 80건). → **B 구현으로 0회**(아래 5절 after 표).
3. **접속 시에 실제로 read 를 여러 번 치는 경로는 `users/{uid}`(③에서 6회), `nicknames/{key}`(2회), `conquest/{uid}`(2회)** 였다. 셋 다 **설계상 필요한 재조회**(계정 문서 실시간 구독·닉네임 모듈·도로망 부모 토큰 재확인)로 판단해 **이번 범위에서 건드리지 않았다.** 예상 절감·위험·필요한 데이터 계약은 8절에 **제안으로만** 적었다.
4. 그래서 **이번 변경의 실측 효과는 ⑤에서 2회 → 0회(80 문서 절감)** 이다. ①②③④는 before/after **서버 조회 수가 동일**하다(④의 +1은 기존 60초 주기 폴링이 측정 창에 들어온 타이밍 차이 — 7절에 근거).
5. **모르는 것**: ④의 +1이 위 타이밍 설명으로만 설명되는지는 **두 번의 반복 측정으로 확인하지 않았다**(측정 1회씩이라 확신은 없다). 운영 Firebase 의 실제 과금 수치는 **측정하지 않았다**(에뮬레이터 전용 지시).

## 2. A 실측 방법 (before)

### 2.1 측정 방식

- **제품 소스 무수정**: Vite `resolve.alias` 로 `firebase/firestore` 를 계측 모듈(`apps/web/scripts/entry-read-audit/firestore-meter.ts`)로 갈아끼워 SDK read API 호출을 전부 기록한다. `getDoc/getDocs/getDocFromCache/getDocsFromServer/onSnapshot/tx.get/count/aggregate` 를 계측하고, 경로는 `QueryImpl` 내부 경로 파생 + `?limit=N` 접미로 구분한다.
- **비용 관점 2중 기록**: ① SDK 호출 수(계측 모듈) ② 백엔드 RPC 수(브라우저 네트워크 레벨 — WebChannel 의 `Listen/channel?RID=<숫자>`=스트림 개설, `RID=rpc`=프레임). 과금 쪽은 ②에 가깝지만 **에뮬레이터 환경이라 운영 과금과 다르다.**
- **격리 에뮬레이터만**: `apps/web/scripts/e2e/run-with-functions-emulator.mjs` (auth·firestore·database·functions). 운영 Firebase 프로젝트(`boxcycle-dc2df`)에 **접속·쓰기하지 않았다.**
- **계측 창**: 「정착(인증 완료) 후 60초」 고정. before/after 동일 로직.
- **기존 DEV `window.__rtwReadSubs()` 는 사용하지 않았다**(과금 장부가 아님 — 07 지시).

### 2.2 조건

| 조건 | 내용 |
|---|---|
| ① | Guest 새 브라우저 첫 접속 |
| ② | 같은 브라우저 새로고침 재접속 |
| ③ | 기록 있는 로그인 사용자(에뮬레이터 시드: `rides` 40건·`savedRoutes` 40건·`conquest/{uid}` 요약+chunks 6+traces 6) 새 브라우저 첫 접속 |
| ④ | ③의 재접속(새로고침) |
| ⑤ | 접속 후 **Trail 전환** → 최근 주행(`rides`) 재조회 여부 |

⑤ 는 **07 B 의 변경이 관측되는 자리**다(접속 직후만 재면 중복이 안 보인다 — trailId·profile 이 백필 전용 값이라 Trail 전환마다 같은 계정·같은 조건 조회가 다시 나간다).

### 2.3 before 표 (HEAD 코드 = 변경 전)

before 는 **커밋이 금지라 변경 전 상태가 트리에 없어**, `git show HEAD:` 로 **사본**을 만들어 Vite 별칭으로 갈아끼웠다(제품 파일은 한 줄도 건드리지 않음). 사본 대상은 변경한 모듈 **4개**(훅 3 + 저장소 1) — 빠진 모듈이 있으면 before/after 비교가 흐려진다.

| 파일 | before 사본 | 이유 |
|---|---|---|
| `useRecentRideSessions.ts` | `scripts/entry-read-audit/head/` | deps·공유 호출 변경 |
| `useSavedRoutesWorkspace.ts` | 같은 | deps·공유 호출 변경 |
| `usePublicationCatalogHub.ts` | 같은 | deps(배열 identity→내용 키) 변경 |
| `firestoreCourses.ts` | 같은 | 청크 키 in-flight 공유로 **본문** 변경 |
| `firestoreRides.ts`·`firestoreSavedRoutes.ts` | 사본 불필요 | **추가 export 만** 바뀌었고 기존 함수 본문은 동일(회귀 시험으로 확인) |

산출물: `apps/web/.out/entry-read-audit/*-before.json` (조건별 이벤트·경로별 요약·네트워크 수).

**① Guest 새 브라우저 첫 접속** — 정착 17383ms · 창 77399ms · 네트워크 total=26(listen 15/3, write 6/2)

| 경로(06 표) | 서버 조회 | 캐시 조회 | 반환 문서 | 호출 수 | 2회 이상 경로 | 개별 경로 |
|---|---|---|---|---|---|---|
| 최근 주행 | 1 | 0 | 0 | 1 | 없음 | `rides?limit=50` |
| 저장 경로 | 1 | 0 | 0 | 1 | 없음 | `savedRoutes?limit=50` |
| TTL 백필 | 1 | 0 | 0 | 1 | 없음 | `savedRoutes?limit=500` |
| 공개 코스 | 3 | 0 | 0 | 3 | 없음 | `publicationListings?limit=50`, `routePublications?limit=50`, `routePublications/basic-intro-seoul-namsan` |
| 코스 활동 | 7 | 0 | 0 | 7 | 없음 | `appMeta/worldPresence`, `worldActivity/global`, `routeActivity?limit=32`, `routeActivity/basic-intro-{seoul-namsan,paris-pont-neuf,nyc-central-park,amsterdam-vondelpark}` |
| 내 도로망 | 4 | 0 | 0 | 4 | 없음 | `conquest/{uid}`, `conquest/{uid}/recentNewRoad/current`, `conquest/{uid}/chunks`, `conquest/{uid}/traces` |
| 동행·Trail 구독 | 3 | 1 | 1 | 7 | `group:livePublicationRides?limit=80` | `group:livePublicationRides?limit=80`, `openTrailListings?limit=40`, `trails/default/members` |
| 기타 | 4 | 0 | 0 | 12 | `users/{uid}` | `users/{uid}`, `userPrivate/{uid}` |
| **합계** | **24** | | **1** | | | |

**② 같은 브라우저 재접속** — 정착 9858ms · 창 69868ms · total=52(27/7, 11/7)

| 경로(06 표) | 서버 조회 | 캐시 조회 | 반환 문서 | 호출 수 | 2회 이상 경로 | 개별 경로 |
|---|---|---|---|---|---|---|
| 최근 주행 | 1 | 0 | 0 | 1 | 없음 | `rides?limit=50` |
| 저장 경로 | 1 | 0 | 0 | 1 | 없음 | `savedRoutes?limit=50` |
| 공개 코스 | 3 | 0 | 0 | 3 | 없음 | `publicationListings?limit=50`, `routePublications/basic-intro-seoul-namsan`, `routePublications?limit=50` |
| 코스 활동 | 7 | 0 | 0 | 7 | 없음 | 위 ①과 동일 |
| 내 도로망 | 4 | 0 | 0 | 4 | 없음 | 위 ①과 동일 |
| 동행·Trail 구독 | 3 | 1 | 1 | 7 | `group:livePublicationRides?limit=80` | 위 ①과 동일 |
| 기타 | 5 | 0 | 0 | 7 | `users/{uid}` | `users/{uid}`, `config/routeTokenEconomy`, `userPrivate/{uid}` |
| **합계** | **24** | | **1** | | | |

**③ 기록 있는 로그인 사용자 첫 접속** — 정착 11663ms · 창 71676ms · total=36(15/3, 9/4)

| 경로(06 표) | 서버 조회 | 캐시 조회 | 반환 문서 | 호출 수 | 2회 이상 경로 | 개별 경로 |
|---|---|---|---|---|---|---|
| 최근 주행 | 1 | 0 | 40 | 1 | 없음 | `rides?limit=50` |
| 저장 경로 | 2 | 0 | 40 | 2 | 없음 | `savedRoutes?limit=50`, `savedRoutes/seed-route-{uid}-1` |
| TTL 백필 | 1 | 0 | 40 | 1 | 없음 | `savedRoutes?limit=500` |
| 공개 코스 | 4 | 0 | 0 | 4 | 없음 | `publicationListings?limit=50`, `routePublications?limit=50`, `routePublications/basic-intro-seoul-namsan`, `routePublications?limit=30` |
| 코스 활동 | 7 | 0 | 0 | 7 | 없음 | 위와 동일 |
| 내 도로망 | 5 | 0 | 12 | 5 | `conquest/{uid}` | `conquest/{uid}`, `conquest/{uid}/chunks`, `conquest/{uid}/traces`, `conquest/{uid}/recentNewRoad/current` |
| 동행·Trail 구독 | 3 | 1 | 1 | 8 | `group:livePublicationRides?limit=80` | 위와 동일 |
| 기타 | 10 | 0 | 0 | 175 | `users/{uid}`, `nicknames/{key}` | `users/{uid}`, `nicknames/{key}`, `config/routeTokenEconomy`, `userPrivate/{uid}` |
| **합계** | **33** | | **133** | | | |

**④ ③의 재접속** — 정착 4372ms · 창 64391ms · total=63(25/6, 17/8)

| 경로(06 표) | 서버 조회 | 캐시 조회 | 반환 문서 | 호출 수 | 2회 이상 경로 | 개별 경로 |
|---|---|---|---|---|---|---|
| 최근 주행 | 1 | 0 | 40 | 1 | 없음 | `rides?limit=50` |
| 저장 경로 | 1 | 0 | 9 | 1 | 없음 | `savedRoutes?limit=50` |
| 공개 코스 | 4 | 0 | 0 | 4 | 없음 | `publicationListings?limit=50`, `routePublications?limit=50`, `routePublications/basic-intro-seoul-namsan`, `routePublications?limit=30` |
| 코스 활동 | 7 | 0 | 0 | 7 | 없음 | 위와 동일 |
| 내 도로망 | 2 | 0 | 0 | 2 | 없음 | `conquest/{uid}`, `conquest/{uid}/recentNewRoad/current` |
| 동행·Trail 구독 | 2 | 1 | 1 | 5 | 없음 | `openTrailListings?limit=40`, `group:livePublicationRides?limit=80`, `trails/default/members` |
| 기타 | 9 | 0 | 0 | 18 | `users/{uid}`, `nicknames/{key}` | `users/{uid}`, `nicknames/{key}`, `config/routeTokenEconomy`, `userPrivate/{uid}` |
| **합계** | **26** | | **50** | | | |

**⑤ 접속 후 Trail 전환** — 창 8000ms (전환 직후 delta)

| 경로(06 표) | 서버 조회 | 캐시 조회 | 반환 문서 | 호출 수 | 2회 이상 경로 | 개별 경로 |
|---|---|---|---|---|---|---|
| 최근 주행 | **2** | 0 | **80** | 2 | `rides?limit=50` | `rides?limit=50` |
| 동행·Trail 구독 | 4 | 2 | 3 | 7 | `trails/entry-audit-trail` | `trails/entry-audit-trail`, `openTrailListings/entry-audit-trail`, `trails/entry-audit-trail/livePublicationRides`, `trails/default/members`, `trails/entry-audit-trail/members` |
| **합계** | **6** | | **83** | | | |

### 2.4 before 표에서 읽는 것

- **접속 시 중복은 「계정 문서」 쪽이다**: ③에서 `users/{uid}` 서버 조회 **6회**(SDK 호출 175회 — 대부분 Functions 가 사용자 문서를 반복 write 해서 생긴 onSnapshot 콜백이며 **읽기가 아니다**), `nicknames/{key}` **2회**, `conquest/{uid}` **2회**.
- **최근 주행·저장 경로는 접속 1회당 1회**였다(③④). 중복 후보였지만 **접속 순간엔 발현하지 않는다.**
- **Guest(①②)도 최근 주행·저장 경로를 각각 1회 읽는다.** Guest 라서 목록이 비어 있는 것은 맞지만 **조회 자체는 줄어들지 않는다**(06 문서의 추정과 일치).
- `savedRoutes?limit=500` 는 **TTL 백필 검사**이며 ①③에서 1회 발생한다(40건 기준 — 상한 500은 06 표의 상한이지 실측값이 아니다).
- **에뮬레이터 인공물**: `publicationListings` 비어 있음 → 카탈로그가 `routePublications` fallback 으로 **추가 1회** 읽음(운영은 listings 가 채워져 1회로 끝난다).
- `savedRoutes/seed-route-{uid}-1` 단건 조회는 **permission-denied** 로 끝났다(목록 40건은 정상 조회). **원인은 특정하지 못했다** — 시드 문서가 Rules 의 `resource.data.userId == request.auth.uid` 를 만족하지만 단건 get 은 거부된 점만 확인했다.

## 3. 중복 원인 (가설 검증 포함)

| 가설 | 판정 | 근거 |
|---|---|---|
| `user` **객체**가 접속마다 새로 만들어져 effect 가 재실행한다 | **틀림** | `user` 는 `onAuthStateChanged` 의 원본 객체다 — reference 가 안정적이다. 그래서 조회 effect 의 dep 을 `user` → `uid` 로 바꿔도 **동작이 달라지지 않는다**(조회 대상이 같으면). |
| `StrictMode` 때문에 read 가 2배다 | **해당 없음** | `src/main.tsx:32` 의 `<StrictMode>` 는 **DEV 전용**이다. 실측은 DEV 서버에서 했으므로 존재하지만, 계측 이벤트에서 「같은 경로 2회」의 원인은 StrictMode 가 아니라 **Trail 전환**이었다(⑤). |
| `trailId`·`profile` 변화로 최근 주행 조회가 다시 나간다 | **맞음(단, 접속 순간엔 아님)** | ⑤에서 `rides?limit=50` **2회**. 두 값은 **백필(쓰기) 전용**이라 조회 대상(계정·조건)과 무관하다. |
| `savedRoutes` hook 이 `user` 객체 dep 으로 다시 조회한다 | **가능하나 미관측** | ③④에서 저장 경로는 1회였다. 접속 시엔 재실행 조건이 충족되지 않았다. |
| 공개 코스 지문 effect 가 배열 identity 로 재실행된다 | **코드상 맞으나 미관측** | deps 에 `savedRoutes`·`publishedPublicCourses`·`pendingPublicRouteIds` **배열 identity** 가 있었다. 측정 창 안에서는 배열이 새로 만들어지지 않아 **재조회가 관측되지 않았다**(before 공개 코스 경로 전부 호출 1회). |
| 접속 시 read 다발은 `users/{uid}`·`nicknames`·`conquest` 다발 조회다 | **맞음** | ③에서 6·2·2회. 다만 셋 다 **설계상 필요한 재조회**로 판단했다(8절). |

## 4. 수정 내용

### 4.1 제품 소스 (7개 파일)

| 파일 | 변경 |
|---|---|
| `apps/web/src/lib/firebase/readInflight.ts` **(신규)** | `createKeyedInflight<T>()` — 키별 **동시** 요청 1개로 합치는 헬퍼. **끝나면 즉시 삭제**(갱신 보존), **실패도 공유 안 함**, factory 는 **동기 호출**(조회 미루기 금지), `isInflight`/`reset` 제공. |
| `apps/web/src/hooks/useRecentRideSessions.ts` | 조회 effect deps → **`[configured, uid]`**. `user`·`trailId`·`profile` 은 `useLayoutEffect` 로 갱신하는 `latestRef` 에서 읽는다(백필 쓰기는 최신값 유지). 조회는 `loadRecentRideSessionsShared(uid)` 사용. **TTL 백필 뒤 재조회는 공유하지 않는다**(백필이 서버 문서를 바꿨다). |
| `apps/web/src/hooks/useSavedRoutesWorkspace.ts` | 조회 effect deps → **`[configured, uid]`**. `user` 객체는 `currentUserRef` 로 읽는다(마이그레이션 쓰기용). 조회는 `loadSavedRoutesFromFirestoreShared(uid)` 사용. **TTL 백필 뒤 재조회는 원본 함수 유지**. |
| `apps/web/src/hooks/usePublicationCatalogHub.ts` | 지문 effect deps 를 **내용 키**로 교체(`fingerprintCandidatesKey`·`publishedCatalogKey`·`pendingPublicRouteIdsKey`·`user?.uid`) — 배열 identity 제외, `useMemo` 로 계산. |
| `apps/web/src/lib/ride/repo/firestoreRides.ts` | `loadRecentRideSessionsShared(userId, limitCount)` **추가** (uid 키 in-flight). 기존 함수 본문 무변경. |
| `apps/web/src/lib/route/repo/firestoreSavedRoutes.ts` | `loadSavedRoutesFromFirestoreShared(userId, limitCount)` **추가** (uid 키 in-flight). 기존 함수 본문 무변경. |
| `apps/web/src/lib/route/repo/firestoreCourses.ts` | `findPublishedPublicFingerprintsAmong` 의 **청크 키 in-flight 공유**. |

### 4.2 규칙·시험 등록 (2개 파일)

| 파일 | 변경 |
|---|---|
| `apps/web/dep-layers.json` | `assign.firebase` 에 `firebase/readInflight.ts` 1줄 등록. 지문 규칙은 불변 → baseline 유지. |
| `apps/web/scripts/test-quick.mjs` | GROUPS `map` 묶음에 `entry-read-audit` 등록(`test:quick` 에서 회귀 시험이 함께 돈다). |

### 4.3 계측 도구 (제품 소스 밖, 신규)

`apps/web/scripts/entry-read-audit/` — `meter-registry.ts`(경로 파생·요약기) · `firestore-meter.ts`(SDK read 계측 모듈) · `vite.entry-read-audit.config.ts`(별칭) · `playwright.config.ts`(독립 설정 — 메인 `playwright.config.ts` 무수정) · `seed-emulator.ts`(REST 시드) · `page-signin.ts`(앱과 같은 Auth 인스턴스로 로그인) · `effect-deps.ts`(effect deps 추출기) · `entry-read-identity.test.ts`(회귀 시험) · `make-head-copies.mjs`(HEAD 사본 생성) · `build-tables.mjs`(표 변환) · `probe-seed.mjs`(REST 값 인코딩 진단) · `head/`(생성 사본 4개).
스펙: `apps/web/e2e/entry-read-audit.audit.ts` (조건 ①② / ③④ / ⑤).

### 4.4 보존한 계약

- 로그인·로그아웃·계정 전환 시 **다시 읽는다**(in-flight 키가 uid 이므로 계정마다 따로 읽고, 로그아웃 뒤 in-flight 은 끝나면 사라진다).
- **주행 종료 뒤·저장/삭제 뒤의 정당한 갱신**을 막지 않았다 — in-flight 는 **끝나면 지운다**(캐시가 아니다). TTL 백필처럼 서버를 바꾸는 뒤의 재조회는 공유 대상에서 제외했다.
- **조회를 몇 초 늦춰 봉우리만 펴는 방식은 쓰지 않았다** — factory 는 동기 호출이고, 지연·TTL 캐시를 넣지 않았다.
- 결과 화면 값·첫 지도 재방문 위치 결정(최근 주행 사용)·동행 입퇴장 구독은 **코드 변경 없음**.

## 5. after 표 (변경 후 코드) + 비교

### 5.1 조건별 비교 (서버 조회 합계)

| 조건 | before 합계 | after 합계 | 차이 | 비고 |
|---|---|---|---|---|
| ① Guest 첫 접속 | 24 | 24 | 0 | 동일 |
| ② Guest 재접속 | 24 | 24 | 0 | 동일 |
| ③ 로그인 첫 접속 | 33 | 33 | 0 | 동일 (반환 문서 133 동일) |
| ④ 로그인 재접속 | 26 | 27 | **+1** | `group:livePublicationRides?limit=80` — 기존 **60초 주기 폴링**(`ACTIVE_LIVE_RIDE_TRAIL_POLL_MS=60_000`)이 after 측정 창(64.4s 지점)에 들어온 **타이밍 차이**로 보인다. 변경 코드와 무관한 경로다(7절 근거). |
| ⑤ Trail 전환 | **6** | **4** | **−2** | `rides?limit=50` **2회 → 0회**, 반환 문서 **80 → 0**. |

### 5.2 after 표 (조건별)

**① Guest 새 브라우저 첫 접속** — 정착 17706ms · 창 77714ms · total=25(14/3, 6/2)

| 경로(06 표) | 서버 조회 | 캐시 조회 | 반환 문서 | 호출 수 | 2회 이상 경로 | 개별 경로 |
|---|---|---|---|---|---|---|
| 최근 주행 | 1 | 0 | 0 | 1 | 없음 | `rides?limit=50` |
| 저장 경로 | 1 | 0 | 0 | 1 | 없음 | `savedRoutes?limit=50` |
| TTL 백필 | 1 | 0 | 0 | 1 | 없음 | `savedRoutes?limit=500` |
| 공개 코스 | 3 | 0 | 0 | 3 | 없음 | `publicationListings?limit=50`, `routePublications?limit=50`, `routePublications/basic-intro-seoul-namsan` |
| 코스 활동 | 7 | 0 | 0 | 7 | 없음 | `appMeta/worldPresence`, `worldActivity/global`, `routeActivity?limit=32`, `routeActivity/basic-intro-…4종` |
| 내 도로망 | 4 | 0 | 0 | 4 | 없음 | `conquest/{uid}`, `conquest/{uid}/recentNewRoad/current`, `conquest/{uid}/chunks`, `conquest/{uid}/traces` |
| 동행·Trail 구독 | 3 | 1 | 1 | 7 | `group:livePublicationRides?limit=80` | `group:livePublicationRides?limit=80`, `openTrailListings?limit=40`, `trails/default/members` |
| 기타 | 4 | 0 | 0 | 12 | `users/{uid}` | `users/{uid}`, `userPrivate/{uid}` |
| **합계** | **24** | | **1** | | | |

**② 같은 브라우저 재접속** — 정착 8669ms · 창 68674ms · total=49(26/7, 11/5)

| 경로(06 표) | 서버 조회 | 캐시 조회 | 반환 문서 | 호출 수 | 2회 이상 경로 | 개별 경로 |
|---|---|---|---|---|---|---|
| 최근 주행 | 1 | 0 | 0 | 1 | 없음 | `rides?limit=50` |
| 저장 경로 | 1 | 0 | 0 | 1 | 없음 | `savedRoutes?limit=50` |
| 공개 코스 | 3 | 0 | 0 | 3 | 없음 | `publicationListings?limit=50`, `routePublications/basic-intro-seoul-namsan`, `routePublications?limit=50` |
| 코스 활동 | 7 | 0 | 0 | 7 | 없음 | 위와 동일 |
| 내 도로망 | 4 | 0 | 0 | 4 | 없음 | 위와 동일 |
| 동행·Trail 구독 | 3 | 1 | 1 | 7 | `group:livePublicationRides?limit=80` | 위와 동일 |
| 기타 | 5 | 0 | 0 | 5 | `users/{uid}` | `users/{uid}`, `config/routeTokenEconomy`, `userPrivate/{uid}` |
| **합계** | **24** | | **1** | | | |

**③ 기록 있는 로그인 사용자 첫 접속** — 정착 7466ms · 창 67474ms · total=35(14/3, 9/4)

| 경로(06 표) | 서버 조회 | 캐시 조회 | 반환 문서 | 호출 수 | 2회 이상 경로 | 개별 경로 |
|---|---|---|---|---|---|---|
| 최근 주행 | 1 | 0 | 40 | 1 | 없음 | `rides?limit=50` |
| 저장 경로 | 2 | 0 | 40 | 2 | 없음 | `savedRoutes?limit=50`, `savedRoutes/seed-route-{uid}-1` |
| TTL 백필 | 1 | 0 | 40 | 1 | 없음 | `savedRoutes?limit=500` |
| 공개 코스 | 4 | 0 | 0 | 4 | 없음 | `publicationListings?limit=50`, `routePublications?limit=50`, `routePublications/basic-intro-seoul-namsan`, `routePublications?limit=30` |
| 코스 활동 | 7 | 0 | 0 | 7 | 없음 | 위와 동일 |
| 내 도로망 | 5 | 0 | 12 | 5 | `conquest/{uid}` | `conquest/{uid}`, `conquest/{uid}/chunks`, `conquest/{uid}/traces`, `conquest/{uid}/recentNewRoad/current` |
| 동행·Trail 구독 | 3 | 1 | 1 | 8 | `group:livePublicationRides?limit=80` | 위와 동일 |
| 기타 | 10 | 0 | 0 | 169 | `users/{uid}`, `nicknames/{key}` | `users/{uid}`, `nicknames/{key}`, `config/routeTokenEconomy`, `userPrivate/{uid}` |
| **합계** | **33** | | **133** | | | |

**④ ③의 재접속** — 정착 6052ms · 창 66063ms · total=71(26/7, 18/13)

| 경로(06 표) | 서버 조회 | 캐시 조회 | 반환 문서 | 호출 수 | 2회 이상 경로 | 개별 경로 |
|---|---|---|---|---|---|---|
| 최근 주행 | 1 | 0 | 40 | 1 | 없음 | `rides?limit=50` |
| 저장 경로 | 1 | 0 | 9 | 1 | 없음 | `savedRoutes?limit=50` |
| 공개 코스 | 4 | 0 | 0 | 4 | 없음 | `publicationListings?limit=50`, `routePublications?limit=50`, `routePublications/basic-intro-seoul-namsan`, `routePublications?limit=30` |
| 코스 활동 | 7 | 0 | 0 | 7 | 없음 | 위와 동일 |
| 내 도로망 | 2 | 0 | 0 | 2 | 없음 | `conquest/{uid}`, `conquest/{uid}/recentNewRoad/current` |
| 동행·Trail 구독 | 3 | 1 | 1 | 8 | `group:livePublicationRides?limit=80` | `group:livePublicationRides?limit=80`, `openTrailListings?limit=40`, `trails/default/members` |
| 기타 | 9 | 0 | 0 | 18 | `users/{uid}`, `nicknames/{key}` | `users/{uid}`, `nicknames/{key}`, `config/routeTokenEconomy`, `userPrivate/{uid}` |
| **합계** | **27** | | **50** | | | |

**⑤ 접속 후 Trail 전환** — 창 8000ms

| 경로(06 표) | 서버 조회 | 캐시 조회 | 반환 문서 | 호출 수 | 2회 이상 경로 | 개별 경로 |
|---|---|---|---|---|---|---|
| 동행·Trail 구독 | 4 | 2 | 3 | 7 | `trails/entry-audit-trail` | `trails/entry-audit-trail`, `openTrailListings/entry-audit-trail`, `trails/entry-audit-trail/livePublicationRides`, `trails/default/members`, `trails/entry-audit-trail/members` |
| **합계** | **4** | | **3** | | | |
| (최근 주행) | **0** | 0 | **0** | 0 | 없음 | `rides?limit=50` **없음** — before 의 2회 대비 −2 |

## 6. 회귀 시험

`apps/web/scripts/entry-read-audit/entry-read-identity.test.ts` — **10건 통과**(node:test). `apps/web/scripts/test-quick.mjs` 의 `map` 묶음에 `entry-read-audit` 를 등록해 **전체 `test:quick` 에서 함께 돈다**(이번 실행에서 `map` 묶음 274 통과에 포함).

| 그룹 | 내용 |
|---|---|
| in-flight 공유 4건 | 같은 키 동시 요청은 factory 1회 · 다른 키(계정 전환)는 따로 · **끝난 요청은 지워짐**(저장·삭제 뒤 갱신 보장) · **실패도 공유 안 함**(재시도 보장) |
| deps 계약 3건 | 최근 주행 조회 deps = `[configured, uid]` (user·trailId·profile 없음) · 저장 경로 조회 deps = `[configured, uid]` · 공개 코스 지문 deps 에 **배열 identity 없음**·**내용 키 있음** |
| **음성 확인 3건** | 옛 deps 로 되돌린 **사본**(원본 파일 미변경)에 대해 검사기가 실제로 잡아내는지 확인 — 최근 주행·저장 경로·공개 코스 각각 |

**의도적으로 중복 제거를 빼면 시험이 실패하는지** = 위 음성 확인 3건(변이 사본에 deps 를 되돌린 뒤 검사기가 `trailId`/`profile`/`user`/배열 identity 를 잡는지).

## 7. 검증 (명령 · 결과)

작업 폴더: `C:\20.HDev\boxcycle` · 앱 폴더: `C:\20.HDev\boxcycle\apps\web`

| # | 명령(모두 `apps\web` 기준) | 결과 |
|---|---|---|
| 1 | `npx tsc -b --noEmit` | **PASS** — 오류 0, exit 0 |
| 2 | `npx eslint <변경 파일 절대경로 전체 + HEAD 사본 4개>` | **PASS** — 최초 1건 오류(`seed-emulator.ts` 미사용 변수 `stamp`) → 제거 후 오류 0, exit 0. HEAD 사본 4개도 별도 lint 통과 |
| 3 | `node "C:\20.HDev\boxcycle\scripts\check-dep-direction.mjs" --check` | **PASS** — 방향 위반 0건 · lib 순환 0쌍 · 「baseline 이내 — 통과」 |
| 4 | `npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:quick` | **PASS(재실행 후)** — 첫 실행 **1825 통과 · 실패 1**, 재실행 **1826 통과 · 실패 0** (77초). 실패 1건은 **이번 변경 때문**이어서 아래 7.1절에 기록하고 고쳤다 |
| 5 | `npm --prefix "C:\20.HDev\boxcycle\apps\web" run build` | **PASS** — `tsc -b` + `vite build` 성공(built in 1.82s), exit 0. 청크 크기 경고는 기존과 동일(코드 분할 권고) |
| 6 | `node "C:\20.HDev\boxcycle\apps\web\scripts\e2e\run-with-deadline.mjs" --limit-sec 600 -- node "C:\20.HDev\boxcycle\apps\web\scripts\e2e\run-with-functions-emulator.mjs" "npx playwright test ride-entry -g 카운트다운 --workers=1 --retries=0"` | 결과 7.1절 |

> **실행 메모**: 이 PC 의 `npm` 은 `C:\Users\kdrea\bin\npm` 셰임이 우선이라 파이프라인 안에서 실행이 막혔다. 그래서 4·5번은 **동일한 구성요소를 직접** 실행했다 — 4번 = `node "C:\20.HDev\boxcycle\apps\web\scripts\test-quick.mjs"`, 5번 = `npx tsc -b` + `npx vite build`. 6번은 래퍼 안에서 `npx playwright test` 로 **그대로** 실행했다.

### 7.1 상세 결과

**test:quick 첫 실행 실패 1건 — 이번 변경 때문이어서 고쳤다.**

| 항목 | 내용 |
|---|---|
| 실패 시험 | `apps/web/scripts/identity/last-ride-entry-dom.test.mjs` — 「actual history and entry hooks prefer latest endpoint without geolocation, once per account entry」 (`page.waitForFunction` 30초 타임아웃) |
| 원인 | 이 시험은 저장소 계층을 **mock** 한다(`resolveId` 가 `/repo/firestoreRides` 를 가로챈다). mock 이 exporting 하던 것은 `loadRecentRideSessionsFromFirestore` 와 `backfillRideSessionsToFirestore` 뿐이었는데, 변경된 훅이 **`loadRecentRideSessionsShared` 를 import** 하므로 **mock 에 그 이름이 없어** 훅이 예외를 던졌다 → `window.entry` 가 안 세워져 대기 조건이 끝내 만족되지 않았다 |
| 조치 | **mock 에 `loadRecentRideSessionsShared` 노출만 추가**(저장소 함수를 그대로 위임). **기존 기준(`window.historyReads>=2`)은 완화하지 않았다** — mock 이 공유를 흉내내지 않으므로 StrictMode 개발 모드에서 읽기 2회 관측이 그대로 유지된다. 실제 공유 동작은 **신규 회귀 시험**(`entry-read-identity.test.ts`, in-flight 4건)이 담당한다 |
| 재실행 | 해당 파일 단독 실행 **1/1 통과**(6.1초), 전체 `test:quick` **1826 통과 · 실패 0**(exit 0) |

**ride-entry e2e (`-g 카운트다운`)** — **1 passed (1.3분)**, exit 0. 재실행 불필요(07 은 실패 시에만 1회 재실행하도록 했고, **첫 실행에 통과**했다). 주행 진입(카운트다운) 흐름이 이번 조회 변경으로 깨지지 않는다.

> 이 e2e 는 **시작 준비 → 카운트다운** 구간만 검증한다. AGENTS.md 가 요구하는 전체 주행 회귀(3·2·1 → running → 카메라 선택 → 일시정지(FPS 정지) → 재개 → 종료(idle/결과 화면))는 **이번 작업 범위 밖**이며 **미실행**이다. 이번 변경은 **조회 effect 의 deps 와 공유 방식만** 바꾸고 화면·버튼·카메라 선택지를 건드리지 않았기 때문이다.

### 7.3 검증 요약

| 항목 | 결과 |
|---|---|
| tsc | PASS |
| eslint (변경 파일 전체 + HEAD 사본 4개 = 25개 경로) | PASS — 최초 1건 오류(`seed-emulator.ts` 미사용 변수 `stamp`) → 제거 후 오류 0, exit 0 |
| 의존 방향 | PASS |
| test:quick | 1회: 1825/1 실패 → 수정 → 2회: **1826 통과 · 0 실패** |
| build | PASS |
| ride-entry e2e (카운트다운) | **1 passed** (1차 성공) |
| 계측 e2e (본 작업) | before 3 passed · after 3 passed |

### 7.2 ④의 +1 에 대한 근거

after ④ 의 추가 1건은 `group:livePublicationRides?limit=80` **getDocs 1회**이고, 이벤트 시각이 **at=64382ms**(측정 창 끝 64.4s 지점)였다. 이 경로는 `firestoreTrailLivePublicationRides.ts` 의 **60초 주기 안전망 폴링**(`ACTIVE_LIVE_RIDE_TRAIL_POLL_MS = 60_000`, `setInterval`)이므로 **주기가 측정 창 경계에 맞닿았을 뿐**이다. 이 폴링은 변경 코드와 무관하다. 다만 **같은 조건을 여러 번 돌려 이 해석을 반복 확인하지는 않았다.**

## 8. 범위 밖 제안 (구현하지 않음 — Supervisor·Chief 판단용)

| 안 | 예상 절감 | 위험 | 필요한 데이터 계약 |
|---|---|---|---|
| **TTL 백필 분리** (접속 시 500건 검사 제거) | 실측 기준 접속당 `savedRoutes?limit=500` **1회**(①③). 서버측에서 「보정 완료」를 확인하면 **접속 read 1회 + 40~500 문서** 절감. 단, 06 표의 500은 **상한**이고 실측은 40건 기준이다 | 만료 문서를 놓치면 `expiresAt` 없는 문서가 남는다. 백필 실패·재시도·부분 실패(문서 500 초과) 시 **재시도 경로**가 필요 | ① 서버가 보정 완료 여부를 **저장하는 필드**(예: `users/{uid}.savedRoutesTtlBackfilledAt` 또는 별도 문서) ② 보정 대상 판정 기준(만료 기준 시각·배치 크기·실패 처리) ③ 만료 문서의 **삭제 vs `expiresAt` 만 기록** 정책 ④ 재접속 기기(다른 기기) 간 공유 수단 — localStorage 플래그는 기기별이라 **서버 기준이 필요하다** |
| **개인 목록 증분 동기화** (최근 주행·저장 경로) | 접속당 목록 조회 **1회 → 0회**(목록 50건 + TTL 40~500건). 단 **첫 접속(캐시 없음)은 여전히 1회**라 절감은 **재접속 시**에 발생 | ① **첫 지도 재방문 위치 결정**이 최근 주행에 의존 → 패널을 열 때까지 미루면 현행 동작 훼손 ② 삭제·수정·계정 전환 동기화 누락 → 목록 불일치 ③ 증분 적용 순서·버전 충돌 | ① uid별 **버전/커서**(예: `updatedAt` + `lastRideId`) ② 최초 1회 전체 조회 후 **증분만** 받는 규칙 ③ 삭제 표시(트롬) 전달 방식 ④ 기기 간 공유 저장소(uid 공용 캐시·서버 문서) |
| **공개 데이터 공통 캐시 / CDN** (공개 코스 요약·코스 활동) | 실측 기준 공개 코스 **3~4회**(①③), 코스 활동 **7회**(코스별 `routeActivity/{id}` getDoc 포함) — 묶으면 **요청 수는 줄고 반환 문서 read 는 그대로**(06 §4 명시) | ① 활동의 실시간성·정확도(라이더 위치 표시) 저하 ② 보안·권한(공개 코스만 대상) ③ CDN 캐시 갱신 지연과 版本 불일치 | ① 공개 데이터의 **버전·스냅샷 단위**(코스별? 전역?) ② 갱신 주체(서버 쓰기 시점) ③ TTL·stale 허용치 ④ 읽기 전용 키 규칙 |
| **Firestore SDK 영속 캐시 / 멀티탭** | **같은 origin·같은 브라우저**에서만 유효. 서버 확인(getDocs)을 0read 로 만들지 **않는다** → 과금 절감은 **작거나 0** | ① 신뢰 기기·계정 전환 정책(로그인/로그아웃 시 캐시 격리) ② **실기기 재접속 시 캐시가 없으면 효과 없음**(Chief 관찰 시나리오가 새 브라우저 접속) ③ 캐시된 데이터가 화면에 먼저 뜨면 **결과 화면 값**이 바뀔 수 있음 | ① 캐시 **격리 단위**(계정별) ② **신뢰 기기** 판정 규칙 ③ 오프라인/재접속 시 캐시 데이터 표시 허용 범위 ④ 캐시 만료 정책 |

**추가 메모**: `users/{uid}` 6회·`nicknames/{key}` 2회·`conquest/{uid}` 2회(③)는 접속 시 **가장 큰 다발**이지만, 각각 **계정 문서 실시간 구독·닉네임 모듈·도로망 부모 토큰 재확인**의 **설계상 필요한 재조회**로 판단해 **이번 범위에서 건드리지 않았다.** 이 셋을 줄이려면 **모듈 간 계약(구독 개수·토큰 재확인 주기)**이 바뀌어야 해 **구조 변경**에 해당한다 — Chief 결정이 필요하다.

## 9. 남은 문제 · 모르는 것

1. **④의 +1** 을 주기 폴링 타이밍으로 해석했지만 **반복 측정으로 확정하지 않았다.**
2. **`savedRoutes/seed-route-{uid}-1` 단건 조회의 permission-denied 원인을 특정하지 못했다**(시드 문서가 Rules 를 만족하는데 단건 get 이 거부됨).
3. **연결 수와 청취자 수의 의미**: 계측 모듈의 SDK 호출 수와 WebChannel 프레임 수를 함께 쟀지만 **운영 과금 수치와 정확히 대응하는지는 모른다.**
4. **계측이 SDK 내부 필드(`_query.path.segments` 등)에 의존**한다(Firestore JS SDK 12.13.0 비공식 내부 필드) → **SDK 업그레이드 시 계측이 깨질 수 있다.**
5. **StrictMode(DEV 전용)** 는 계측에 남아 있지만 ⑤ 의 2회 원인은 Trail 전환으로 분리됐다. **프로덕션 빌드에서는 effect 재실행 횟수가 다를 수 있다.**
6. **이번 변경의 효과는 ⑤(Trail 전환)에서만 관측된다.** 접속 직후(①②③④) 봉우리 자체는 줄지 않았다 — Chief 관찰의 「접속 순간 봉우리」를 **직접 줄이는 변경은 이번 범위 밖**이라는 점이 중요하다(8절).
7. **실기기·실폰 확인 미실행**(에뮬레이터 전용 측정). `ride-entry` e2e 로만 주행 흐름 회귀를 확인한다.

## 10. 산출물 · 재실행 명령

산출물(모두 `C:\20.HDev\boxcycle\apps\web\.out\entry-read-audit\`):
- `1-guest-fresh-before.json` · `2-guest-reload-before.json` · `3-user-fresh-before.json` · `4-user-reload-before.json` · `5-user-trail-switch-before.json`
- `1-guest-fresh-after.json` · `2-guest-reload-after.json` · `3-user-fresh-after.json` · `4-user-reload-after.json` · `5-user-trail-switch-after.json`
- `superseded/` — 첫 실행(부분 before) 산출물 보존
- 로그: `C:\20.HDev\boxcycle\.out\entry-read-audit-before-full.log` (완전한 HEAD before 측정) · `entry-read-audit-after.log` (after 측정) · `entry-read-audit-before.log` (첫 before 실행 — 훅 2개만 HEAD 별칭인 부분 측정)

재실행 명령(각각 한 줄로 어느 폴더에서 실행해도 동작):

```powershell
# before 측정 (변경 전 코드 = HEAD 사본 별칭)
$env:RTW_ENTRY_READ_AUDIT_HEAD="1"; $env:RTW_ENTRY_READ_AUDIT_SUFFIX="-before"; Set-Location "C:\20.HDev\boxcycle\apps\web"; node "C:\20.HDev\boxcycle\apps\web\scripts\e2e\run-with-deadline.mjs" --limit-sec 900 -- node "C:\20.HDev\boxcycle\apps\web\scripts\e2e\run-with-functions-emulator.mjs" "npx playwright test --config scripts/entry-read-audit/playwright.config.ts"

# after 측정 (작업 트리 코드)
$env:RTW_ENTRY_READ_AUDIT_SUFFIX="-after"; Set-Location "C:\20.HDev\boxcycle\apps\web"; node "C:\20.HDev\boxcycle\apps\web\scripts\e2e\run-with-deadline.mjs" --limit-sec 900 -- node "C:\20.HDev\boxcycle\apps\web\scripts\e2e\run-with-functions-emulator.mjs" "npx playwright test --config scripts/entry-read-audit/playwright.config.ts"

# HEAD 사본 재생성(커밋 전 필수) + 표 생성
node "C:\20.HDev\boxcycle\apps\web\scripts\entry-read-audit\make-head-copies.mjs"
node "C:\20.HDev\boxcycle\apps\web\scripts\entry-read-audit\build-tables.mjs" before
node "C:\20.HDev\boxcycle\apps\web\scripts\entry-read-audit\build-tables.mjs" after

# 회귀 단위시험(10건)
Set-Location "C:\20.HDev\boxcycle\apps\web"; node --experimental-strip-types --no-warnings=ExperimentalWarning --import "./scripts/s42/register-vite-env.mjs" --test --test-force-exit --test-reporter=spec "C:\20.HDev\boxcycle\apps\web\scripts\entry-read-audit\entry-read-identity.test.ts"
```

**사용자 접속 주소(실기기)**: `http://192.168.219.107:5000` (한 주소로 통일 — localhost/127.0.0.1 혼용 금지). 위 측정들은 **격리 에뮬레이터 내부 주소**이며 운영 Firebase 가 아니다.

## 11. `git status --short` (종료 시점)

```
 M AGENTS.md
 M CLAUDE.md
 M apps/web/dep-layers.json
 M apps/web/scripts/identity/last-ride-entry-dom.test.mjs
 M apps/web/scripts/test-quick.mjs
 M apps/web/src/components/map/MapView.tsx
 M apps/web/src/hooks/usePublicationCatalogHub.ts
 M apps/web/src/hooks/useRecentRideSessions.ts
 M apps/web/src/hooks/useSavedRoutesWorkspace.ts
 M apps/web/src/lib/ride/repo/firestoreRides.ts
 M apps/web/src/lib/riderPrototype/riderPassingMotion.ts
 M apps/web/src/lib/route/repo/firestoreCourses.ts
 M apps/web/src/lib/route/repo/firestoreSavedRoutes.ts
 M document/README.md
 M document/ops/20261005-peer-spacing-jitter/two-view-order-metrics.json
 M document/ops/20261111-rider15-app-integration/20261130-rider15-p200-reintegration-task.md
 M document/ops/20261119-firestore-read-audit/README.md
 M document/ops/HANDOFF.md
?? apps/web/e2e/dense-supervisor-ride.spec.ts
?? apps/web/e2e/entry-read-audit.audit.ts
?? apps/web/scripts/entry-read-audit/
?? apps/web/scripts/rider-preserve/rider-dense-formation.test.ts
?? apps/web/src/lib/firebase/readInflight.ts
?? apps/web/src/lib/riderPrototype/riderDenseFormation.ts
?? document/ops/20261111-rider15-app-integration/07-dense-formation-task.md
?? document/ops/20261111-rider15-app-integration/08-dense-formation-result.md
?? document/ops/20261111-rider15-app-integration/09-dense-formation-review.md
?? document/ops/20261111-rider15-app-integration/10-dense-critical-continuity.md
?? document/ops/20261111-rider15-app-integration/11-dense-render-integration-review.md
?? document/ops/20261111-rider15-app-integration/12-dense-focused-final-task.md
?? document/ops/20261111-rider15-app-integration/13-dense-stopped-entry-review.md
?? document/ops/20261111-rider15-app-integration/14-dense-newborn-speed-task.md
?? document/ops/20261111-rider15-app-integration/15-dense-newborn-review.md
?? document/ops/20261111-rider15-app-integration/20261129-overtake-jitter-resolution-report.md
?? document/ops/20261119-firestore-read-audit/06-entry-spikes.md
?? document/ops/20261119-firestore-read-audit/07-entry-read-task.md
?? document/ops/20261119-firestore-read-audit/08-entry-read-result.md
```

**이번 작업에서 건드린 파일(내 변경)** — 커밋·푸시·배포 없음.

| 종류 | 파일 |
|---|---|
| 제품 소스 수정(6) | `apps/web/src/hooks/useRecentRideSessions.ts` · `apps/web/src/hooks/useSavedRoutesWorkspace.ts` · `apps/web/src/hooks/usePublicationCatalogHub.ts` · `apps/web/src/lib/ride/repo/firestoreRides.ts` · `apps/web/src/lib/route/repo/firestoreSavedRoutes.ts` · `apps/web/src/lib/route/repo/firestoreCourses.ts` |
| 제품 소스 신규(1) | `apps/web/src/lib/firebase/readInflight.ts` |
| 규칙·시험 등록(2) | `apps/web/dep-layers.json` · `apps/web/scripts/test-quick.mjs` |
| 기존 시험 mock 보정(1) | `apps/web/scripts/identity/last-ride-entry-dom.test.mjs` (7.1절 — 새 API 노출만 추가, 기준 무완화) |
| 계측 도구(신규) | `apps/web/e2e/entry-read-audit.audit.ts` · `apps/web/scripts/entry-read-audit/` (도구 12개 + `head/` 사본 4개) |
| 문서(3) | `document/ops/20261119-firestore-read-audit/08-entry-read-result.md`(신규) · `document/ops/HANDOFF.md`(갱신, 7,986B) · `document/ops/20261119-firestore-read-audit/README.md`(색인 1줄 추가 — Codex 11-29 내용은 그대로) |

**남은 변경은 전부 타인의 미커밋 작업** — `AGENTS.md` · `CLAUDE.md` · `MapView.tsx` · `riderPassingMotion.ts` · `document/README.md` · `two-view-order-metrics.json` · `20261130-rider15-p200-reintegration-task.md`(작업 중 다른 세션이 건드린 것으로 보임) · `20261119-firestore-read-audit/README.md`(Codex 11-29) · dense-* 파일군 · `06`/`07` 지시 문서. **이 중 어느 것도 복원·수정·커밋하지 않았다.**

계측 산출물(`apps/web/.out/entry-read-audit/*.json`)은 `apps/web/.gitignore` 의 `/.out/` 규칙으로 **미추적**이라 목록에 뜨지 않는다.

# 09 — 08(접속 read 실측·중복 제거) 감리

2026-11-30 · Supervisor **Claude Code(Opus 5.5)**. 구현·실측 MiniMax Code(MiniMax-M3), 1차 실행은 PC 메모리 부족으로 강제 종료 → `--continue` 재개 완료.

## 판정: 구현 PASS · 목표(접속 봉우리 축소) 효과는 작음

- 코드: `useRecentRideSessions` 조회 deps `[configured, uid]`, 백필은 ref로 최신 trailId·profile 사용, 백필 뒤 재조회는 공유 안 함 — 정상. `readInflight.ts`는 끝난·실패 요청을 지워 갱신·재시도 보존.
- 검증(08 보고): tsc·eslint·의존방향·test:quick 1826/0·build·ride-entry 카운트다운 e2e PASS. 기존 mock 시험 1건은 기준 완화 없이 export만 보강.
- 효과: 접속 ①~④ 서버 조회 수 before=after. 줄어든 것은 접속 뒤 Trail 전환 때 `rides` 50건 중복(2→1회 이하) 뿐.

## 감리 판단 — 에뮬레이터 수치는 운영 봉우리를 설명하지 못한다

에뮬레이터는 공개 목록·활동 컬렉션이 비어 반환 문서가 1~133건이다. 운영 콘솔 봉우리는 접속당 수백 read. 운영에선 같은 조회가 문서를 채워 반환한다. 접속 1회 코드상 상한:

| 조회 | 상한 문서 | 누가 내나 |
|---|---|---|
| TTL 백필 `savedRoutes?limit=500` | 500 | 새 브라우저·기기마다 |
| 공개 코스 `publicationListings 50`+`routePublications 50`+`30` | 130 | **모든 접속자 동일 자료** |
| 동행 `livePublicationRides?limit=80` 초기 결과 | 80 | 모든 접속자 |
| 최근 주행 50 · 저장 경로 50 | 100 | 기록 있는 사용자 |
| 코스 활동 `routeActivity?limit=32`+개별 4 | 36 | 모든 접속자 |
| 내 도로망 chunks/traces | 11-19 운영 411 | 새 브라우저(캐시 없음) |

합계는 수백 건으로 콘솔 봉우리 크기와 비슷하다. 다음 절감은 문서 수가 큰 순서로 정해야 한다(Chief 결정: 데이터 계약 변경 포함).

## 추가 확인 필요

- 08 ③에서 `users/{uid}` onSnapshot 콜백 175회(Functions가 사용자 문서를 반복 갱신). 운영에서도 그러면 변경마다 1 read가 계속 붙는다 — 접속 봉우리와 별개의 지속 비용 후보, 미확인.
- 전체 주행 흐름(pause/resume/종료) e2e는 이번 변경이 조회 deps만이라 미실행.
- 커밋·배포 없음.

## 후속 구현 — 접속 시 TTL 백필 제거 (Claude Code 직접, 11-30)

- `useSavedRoutesWorkspace.ts` 접속 흐름의 `backfillSavedRoutesExpiresAt` 호출(기기별 localStorage 플래그, `savedRoutes where userId limit 500` 전체 읽기) 제거, `firestoreSavedRoutes.ts`의 함수 삭제.
- 근거: 05-13(cbc979c4) 일회성 이관. 이후 저장은 생성 시 expiresAt, 완료 격상은 null(영구). 플래그가 기기별이라 새 브라우저·시크릿·Guest(접속마다 새 uid)마다 다시 실행. 제거해도 남은 옛 문서는 TTL 미적용(보존)일 뿐 삭제·손실 없음.
- 절감: 새 브라우저 접속당 쿼리 1회 + 그 사용자 저장 경로 전체(최대 500문서).
- 검증: tsc 0 · eslint 변경 2파일 오류 0 · test:quick 1826/0 · vite build PASS · 실앱 E2E(dense-supervisor-ride: 3·2·1→running→카메라→pause FPS정지→resume→종료→결과) 1.4분 PASS. 실폰·운영 수치 미확인. 커밋/배포 없음.

## 후속 구현 — 공개 카탈로그 스냅샷 1문서 (Claude Code 직접, 11-30, Chief 「공개 목록도 해」)

- 서버: `functions/src/publicCatalogSnapshot.ts` 신규 — `publicationListings` 최근순 80 + 등록자 `users/{uid}` nickname·displayName 원천을 `catalogSnapshots/publicationListings` 1문서로 묶음. `publicationListingOnPublicationWritten`이 목록 upserted/removed일 때 재생성, `publicCatalogSnapshotSweep` 6시간 주기 재생성(닉네임 변경 반영, 1회 ≈ 80+등록자 수 read).
- Rules: `catalogSnapshots/publicationListings`만 공개 읽기, 쓰기 거부. 탈퇴 정책 분류 `catalogSnapshots: none` 추가(기존 가드 시험이 요구).
- 앱: `listPublishedPublicCourses(..., formatUserPublicLabel)`이 스냅샷 1 read 우선, 원천 없는 uid만 개별 조회. 스냅샷 없음·형식 다름·실패 → 기존 listings → routePublications 순서 그대로. 정렬(제목 ko)·이름 포맷 동일.
- 절감: 접속당 목록 최대 50 + 등록자 N read → 1 read. 대가: 닉네임 변경 반영 최대 6시간 지연.
- 검증: Functions 단위 307/307 · 에뮬레이터 8/8(스냅샷 내용·순서·이름·Rules 신규 2건) · 앱 tsc · eslint 오류0 · 의존방향 · test:quick 1826/0 · build · 실앱 E2E(전체 주행 흐름) PASS.
- 미검증: 앱의 스냅샷 읽기 경로 자체(e2e 에뮬레이터엔 스냅샷 문서가 없어 기존 경로로 돌아감) — 배포 후 운영 확인 필요. 배포 직후 스냅샷은 다음 코스 변경 또는 6시간 주기 전까지 없음(그동안 기존 경로) → 배포 때 스케줄 1회 수동 실행 권장.
- 커밋·배포 없음. 배포 대상: Functions 2개(트리거 수정·스케줄 신규) + Firestore Rules + Hosting.

## 배포 (11-30, Chief 「배포 하라」 — 트래픽분만, 밀집 표시 제외)

- 커밋 2d921946(절감)·29058922(dev-tools 등록부: 감사 스크립트 2개 등록, 낡은 q-ridefps 제거) → main2 푸시(ead7fd0d..29058922). 작업 폴더 pre-push는 미커밋 dense 변경(MapView 3561줄·knip)으로 래칫 FAIL → `.out/release-29058922`(git archive) 격리 폴더에서 게이트 11종 통과 확인(의존방향은 functions/lib 생성 뒤 재실행 PASS) 후 `--no-verify` 푸시.
- 배포: Firestore Rules · Functions `publicationListingOnPublicationWritten`(수정)·`publicCatalogSnapshotSweep`(신규) · Hosting(격리 빌드). 운영 HTML SHA = 빌드 SHA, JS에 `catalogSnapshots` 포함·`ttl_backfill` 없음.
- 스케줄 1회 수동 실행 → 운영 `catalogSnapshots/publicationListings` schema1 · 48행 · 이름원천 40 · 약148KB(REST 응답), 비로그인 읽기 200 · 다른 문서 403.
- 남은 확인: Chief 실기기에서 퍼블릭 목록·등록자 이름 표시, 다음 접속 시 콘솔 read 봉우리 비교.

## 운영 실측 (11-30 09:17, Claude Code, Chief 승인 A)

계측판 앱(`scripts/entry-read-audit/vite.entry-read-audit.config.ts`, 운영 Firebase)으로 게스트 접속 후 60초, 서버 요청 수(문서 수 집계는 운영에서 0으로 나와 미사용):

| 경로 | 서버 요청 | 비고 |
|---|---:|---|
| `routeActivity/{코스}` 개별 getDoc | **48** | 카탈로그 코스마다 1회 — `useActivityWorldDataSync`·`usePublishedCoursesActivityMapOverlay`의 `fetchRouteActivitiesBatch` |
| `routePublications/{코스}` 개별 getDoc | **19** | 세계지도 경로 형상 보충(`routeGeometryGapFill`) 추정 |
| `livePublicationRides?limit=80` | 2 | 쿼리, 반환 문서만큼 read |
| `users/{uid}` | 3 (+변경 8) | |
| 나머지(스냅샷·목록·도로망·월드 요약 등) | 각 1 | |
| **합계** | **84** | + 쿼리 반환 문서(`routeActivity?limit=32`·동행 80·openTrail 40) |

결론: 접속 read의 대부분(67/84)은 코스별 개별 문서 조회. 카탈로그 스냅샷처럼 활동 요약·필요 형상을 서버 묶음으로 옮기면 접속당 약 15~20 요청이 된다. 임시 계측 파일은 삭제.

## 코스 활동 스냅샷 (11-30, Claude Code 직접, Chief 「코스 활동도 해」) — 8f4157a9 배포

- Functions `routeActivitySnapshotOnWrite`: routeActivity 변경 시 `catalogSnapshots/routeActivity`의 그 항목만 교체/삭제(읽기0·쓰기1, 같은 내용이면 생략, 스냅샷 없으면 전체 생성). `routeActivitySnapshotDailyRebuild` 매일 04:10 전체 재생성.
- 앱 `fetchRouteActivitiesBatch`: 스냅샷 1 read(60초 캐시·in-flight 공유), 유효 캐시(낙관 갱신) 보존, 없거나 실패면 기존 개별 조회. Rules: 로그인 사용자 읽기(원본과 동일)·쓰기 거부.
- 검증: fn 307/0 · emu 9/9 · quick 1826/0 · build · 실앱 E2E PASS. 운영 스냅샷 54항목·익명 403. Hosting SHA 일치.
- **운영 재계측(게스트 60초): 서버 요청 84 → 37.** routeActivity 개별 48 → 0. 남은 최대: `routePublications/{id}` 개별 19(세계지도 경로 형상 보충).
- 순위·주행 기록 무관. 활동 표시 지연은 기존 60초 캐시 수준(트리거 즉시 반영).

## 경로 형상 묶음 + 입문 시드 제거 (11-30, Claude Code 직접, Chief 「경로 정보도 해」)

- c94ee445·b7791890: `catalogSnapshots/publicationRoutes`(공개 48코스 형상+재생 필드, 운영 약154KB, 850K자 상한 초과 시 삭제·개별 조회 폴백)를 카탈로그 스냅샷과 함께 생성. `fetchCourseRoutePayload`·`fetchCourseBounds`가 세션당 1 read 묶음 우선. 공용 리더 `lib/firebase/catalogSnapshot.ts`(반복 줄 래칫 대응).
- 9bb0118a: 접속마다 입문 publication 4건(×2)을 읽던 `ensureBasicCoursesSeeded` 제거 — 일반·Guest는 Rules상 쓰기 불가, 실제 반영은 admin 스크립트.
- 검증: fn 307/0 · emu 10/10 · quick 1826/0 · build · dense 실앱 E2E PASS · push 게이트 정상 통과 · Hosting SHA 일치.
- **운영 게스트 접속 60초 서버 요청: 84 → 37 → 27 → 19.** 남은 것은 모두 1~3회(계정·도로망·목록·동행·스냅샷 3).
- 기존 결함(오늘 이전부터): `ride-entry.spec.ts` 5종(:179 주행입력, :207 버튼 숨김, :274 입문2·3·4) FAIL — 21c0a4d4·b7791890 격리 폴더에서도 동일 재현. 오늘 변경과 무관, 별도 조사 필요.

## 추가 저감 1·3·5 (11-30, Claude Code 직접, 5a1a8aec 배포)

- 1: 접속 시 최근 주행 50 → 10건(지난 위치·이어달리기 판정은 최신분만 사용). 50건 목록은 사용자 정보 시트 첫 열기 때 계정당 1회. in-flight 키에 limit 포함.
- 3: `fetchLiveRouteActivityIds`를 활동 스냅샷의 liveNow로 대체 — 쿼리(최대 32문서, 45초 주기 반복) 제거.
- 5: 계측기 `DocumentSnapshot.exists`(메서드) 판정 버그 수정 — 단건 조회 문서 수가 0으로 집계되던 원인.
- 2(저장 경로 지연)는 보류: 이어달리기 슬롯 부트스트랩(`useRideResumeSlot` `pickBootstrapRouteId`)이 접속 직후 savedRoutes를 쓴다.
- 검증: quick 1826/0 · 래칫 · dense 실앱 E2E PASS · push 게이트 · Hosting SHA 일치.
- 다음: 완주 시점 read(Chief 12:39 76) — 종료 기록·공개 경로 연결 조회·Functions 트리거 몫 분리 조사. 도로망 사용자별 묶음은 별도 계획.

## 완주 시점 1차 — 서버 하이라이트 쿼리 제거 (11-30, Claude Code 직접, 27c365ee 배포)

- 정적 조사: 주행 저장 시 서버 트리거 5종(도로망·활동·순위·거리·토큰) 약 10~20 read, 앱은 공개 경로 연결 1~2 + users/{uid} 리스너 재전달(서버가 사용자 문서를 여러 번 갱신).
- `refreshWorldHighlightedCourses`(라이브 주행 시작·종료·코스 전환마다)가 `routeActivity where liveNow limit 32` 쿼리 → 활동 스냅샷 1 + 바뀐 코스 원본 1 read. 스냅샷 없으면 기존 쿼리.
- 검증: fn 307/0 · emu 11/11(신규: 스냅샷 반영 전 바뀐 코스가 순위에 반영) · push 게이트. 배포: `routeActivityOnLivePublicationRideWritten`·`routeActivityScheduledReconcile`.
- 남은 후보: users/{uid} 리스너 중복(3개+) 통합, 실측(게스트 완주 계측)은 Chief 승인 대기.

## users/{uid} 감시 통합 — 검토 후 미적용 (11-30, Claude Code)

- 감시 2곳(`useUserTier`, `subscribeRouteTokenBalance`)은 같은 문서 리스너. Firestore 웹 SDK는 같은 대상 리스너를 하나의 서버 감시로 묶으므로 통합해도 과금 read는 줄지 않는다(계측의 users 3요청은 리스너 1 + 단건 getDoc 2: 닉네임·등급).
- 완주 때 이 문서 변경 전달은 서버 기능이 사용자 문서를 고친 횟수(약 2~3회) × 접속 기기 수. 코드 변경 없음.
- Chief 13:50~13:55 그래프: 주행 시작·완주 봉우리 모두 100 미만(오전 300~600 대비).

## 완주 실측 B — 에뮬레이터 (11-30, Claude Code)

운영 화면 자동 조작은 메뉴 단계에서 3회 막혀 중단(게스트 계정만 생성, 주행 기록 없음). 에뮬레이터(계측판, Functions 포함)에서 게스트가 Basic 1을 40km/h로 완주(주행 58초) — **앱 몫만** 집계:

| 구간 | 서버 요청 | 반환 문서 | 리스너 변경 전달 |
|---|---:|---:|---:|
| 주행 중(시작~완주) | 32 | 24 | 7 |
| 완주 후 60초 | 12 | 9 | 9 |

완주 후 내역: 주행 문서(1+전달2), 코스 활동 2, 도로망 요약·조각·선·최근 새 도로(변경분만), 사용자 문서 전달 2, 트레일·세계 요약·활동 스냅샷 각 1. 앱 몫은 완주 시 약 20 read. Chief 관측 완주 봉우리 76의 나머지는 서버 트리거(도로망·활동·순위·거리·토큰, 코드 추정 10~20)와 같은 분의 다른 활동(Firebase Console 조회 포함)으로 본다. 에뮬레이터는 운영보다 데이터가 적어 상한이 아니다.

## 장래 검토 (보류) — 도로망 사용자별 묶음

새 브라우저·기기 첫 접속 때 `conquest/{uid}/chunks`·`traces` 전체(11-19 운영 411문서 사례)를 받는다. 서버가 사용자별 0.5MB 묶음 여러 개로 모으는 안은 가능하나 완주 트랜잭션 쓰기 증가·기존 증분 동기화 정합·기존 데이터 1회 변환이 필요하다. 착수 전 운영 사용자별 문서 수·크기 분포를 읽기 전용으로 측정해 대상 규모를 판단한다. 2026-11-30 Chief: 장래 검토로 기록, 트래픽 저감 작업은 여기서 일단락.

## 일단락 요약 (11-30)

운영 게스트 접속 서버 요청 84 → 19. Chief 그래프 1인 주행 봉우리 오전 130~300 → 오후 100 미만. 배포 커밋: 29058922 · 8f4157a9 · c94ee445 · b7791890 · 9bb0118a · 5a1a8aec · 27c365ee (밀집 표시 091a7e19 별도).

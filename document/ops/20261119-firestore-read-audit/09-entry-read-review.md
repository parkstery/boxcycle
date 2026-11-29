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

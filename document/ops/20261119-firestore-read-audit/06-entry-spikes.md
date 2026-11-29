# 접속 시 read 봉우리 — 현행 코드 재조사

| 항목 | 내용 |
|---|---|
| 문서 유형 | record · 접속 read 조사 |
| 최초 작성 | 2026-11-29 |
| 상태 | 검토됨 · 경로별 실측 미실행 |
| 수행 | Codex 직접 |

## 관찰과 결론

Chief 제공 Firebase 최근 60분 캡처: 최초 read 약 2.1천/listener 최대45/connection 최대8, 후속 약3.5천/64/11. Chief는 우측 네 봉우리가 각각 네 라이더 접속 시점이라고 확인했다. 접속과 봉우리의 대응은 현장 관찰로 받아들인다. 전체 60분 합계나 봉우리 높이를 한 사람의 순수 초기 read로 보지는 않는다. 기존 세션의 갱신·서버 함수·Firebase Console 사용량이 겹칠 수 있다. 연결 수는 사람 수가 아니며 listener 개수만으로 누수를 판정할 수 없다.

현행 코드는 접속 시 개인 목록·공개 카탈로그·코스별 활동 정보를 조회하고 실시간 구독의 초기 결과를 받는다. 새 브라우저/시크릿/기기에서는 도로망 캐시와 마이그레이션 완료 플래그가 없어 추가 조회가 생길 수 있다. 각 경로의 존재와 상한은 확인했으나 이번 네 봉우리에 대한 정확한 기여율은 미측정이다.

## 현행 경로

| 경로 | 확인한 실행/읽기 범위 | 의미 |
|---|---|---|
| 최근 주행 | `useRecentRideSessions.ts` 로그인 시 `loadRecentRideSessionsFromFirestore(uid, 50)` | 최대50문서. effect가 user 객체·trailId·profile에 의존하여 동일 uid에서도 재실행 가능. 취소 플래그는 이미 보낸 요청을 취소하지 않음 |
| 저장 경로 | `useSavedRoutesWorkspace.ts:166` → `firestoreSavedRoutes.ts:571` | 진입 시 최대50문서. user 객체 의존, 저장소 수준 요청 공유 없음 |
| 저장 경로 TTL 백필 | 같은 hook의 localStorage `boxcycle_saved_routes_ttl_backfill_v1_${uid}` → `backfillSavedRoutesExpiresAt` | 기기/브라우저별 플래그 없으면 최대500문서 검사. 전부 보정 완료여도 검사 읽기 발생. 실제 수정 시 목록50 재조회 가능. 500은 이번 실측이 아닌 상한 |
| 공개 코스 | `App.tsx:1152` → `usePublicationCatalogHub.ts` → `listPublishedPublicCourses(...,50)` | 요약 최대50 + 등록자 이름. TTL/in-flight는 해당 앱 인스턴스 안에서 공유하므로 새로고침·별도 브라우저에서는 다시 조회 |
| 코스 활동 | `features/map-overlays/useActivityWorldDataSync.ts:119` | 세계 요약2개, live ID 쿼리, 카탈로그 등에 속한 코스별 `routeActivity/{id}` getDoc. `batch`라는 함수명도 내부는 개별 문서 조회. 메모리 TTL/in-flight는 있으나 새 세션은 차가운 상태 |
| 내 도로망 | `useConquest.ts` → `loadConquestRoadData` → `syncConquestRoadData` | 요약 준비 후 로드, uid별 영속 캐시/버전 일치면 chunks/traces 재조회 없음. 캐시 없음·epoch 변경·legacy token이면 전체 기준선. 변경 시 증분 |
| 동행·Trail 구독 | `firestoreTrailLivePublicationRides.ts:80`, `livePublicationRidesSubscriptionHub.ts` 등 | 초기 결과와 후속 변경 수신. hub는 같은 JS 실행 환경의 동일 Trail/제외 uid만 공유하며 다른 브라우저까지 합치지 않음 |
| SDK | `lib/firebase/app.ts:getFirebaseFirestore` | 기본 `getFirestore`이며 Firestore 영속 캐시/탭 공유 설정 없음. Auth persistence와 별개. 도로망의 자체 영속 캐시는 별도로 존재 |

기존 11-19 기록의 도로망411문서·공개목록39·저장경로165는 당시 운영 수치다. 현재 네 라이더에게 그대로 대입하지 않는다. 이력 없는 Guest가 최근주행/저장경로에서 각각50건을 읽는다고 계산하지 않는다.

일반 경로가 아닌 코드도 제외해서 판단했다. `livePresence` 전체 구독은 `App.tsx:1802`의 debug 플래그 조건이고, `useWorldPublicationPresenceOverlay`도 일반 모드 상시 활성으로 단정할 수 없다. Guest 매일 전수 감사는 Chief 유지 결정이며 접속 네 봉우리의 원인으로 귀속할 근거가 없다. `main.tsx` StrictMode는 DEV effect 재실행 요인이나 SDK 요청 공유가 있어 모든 read를 단순2배로 계산하지 않는다.

## 절감 순서와 확인 방법

1. **좁은 중복 제거**: uid 기준 읽기 identity·in-flight 공유, Trail/profile 변경이 최근 기록 조회를 다시 만들 필요가 있는지 분리한다. 등록/로그아웃/주행 종료 뒤 갱신은 보존. 캐시에서 콜백이 두 번 왔다는 이유만으로 서버 두 번 조회했다고 판정하지 않는다.
2. **접속 시 TTL 마이그레이션 검사 제거 설계**: 보정이 완료됐는지 서버 기준으로 확인하고 별도 관리 작업으로 완료하는 안. 단순 localStorage 플래그 강제 설정이나 검사 삭제로 누락 문서를 방치하지 않는다. expiresAt 보존·재시도·500건 초과/실패 처리 계약을 검토 후 구현한다.
3. **개인 목록 캐시/증분**: 최근 주행·저장 경로를 uid별 버전/커서로 동기화. 첫 지도 재방문 위치 결정에 최근 주행이 쓰이므로 패널을 열 때까지 전부 미루는 안은 현행 동작을 훼손할 수 있다. 최초 필요한 요약과 전체 목록을 나누고 삭제·수정·계정전환을 보존한다.
4. **공개 데이터 공통 캐시**: 공개 코스 요약·활동 요약의 버전 있는 스냅샷/CDN 또는 필요한 코스 범위만 조회하는 안. 코스별 getDoc를 묶기만 하면 요청 수는 줄어도 반환 문서 read는 그대로다. 활동의 실시간성·정확도/보안/갱신 계약은 Chief 결정 필요성을 판정한다.
5. **SDK 영속/멀티탭 캐시는 보조책**: 동일 origin·브라우저 환경에서만 유효하며 서로 다른 브라우저/시크릿/기기의 캐시를 공유하지 않는다. 서버 확인 getDocs를 자동으로0read로 만들지 않으며 신뢰 기기·계정 전환 정책도 필요하다.
6. **다인 지속 비용 별도**: 위치 문서 갱신은 구독자마다 전달된다. 동일 Trail N명이 각자 다른 N-1명을 받는 범위에서는 대략 N(N-1)×갱신빈도 규모. 이는 접속 초기봉우리와 이후 바닥 비용을 구분하는 모델이며 이번 실측값은 아니다. 동행 주기/RTDB/폴백을 이번 조사에서 변경하지 않았다.

후속 측정 담당은 Codex. 경로별 최초 요청/반환문서/캐시적중/fromCache/구독 open-close 및 재연결을 기록해, ① 같은 계정·같은 브라우저 재진입 ② 새 브라우저 첫 진입 ③ Guest ④ 1→4명 순차 접속을 분리한다. 각 접속 첫60초와 안정 후60초를 비교하고 서버 함수 지표를 대조한다. 기존 DEV `window.__rtwReadSubs()`는 일부 구독 현황 확인용이며 과금 장부가 아니다. 운영 재현 전에 격리 에뮬레이터로 초기조회 경로를 검증한다.

합격 기준: 같은 계정/버전에 불필요한 재조회 없음, 새 브라우저에서 TTL 전체 검사 없음(이관 완료 전제), 기록·내 도로망·카탈로그 결과 동일, 동행 입퇴장/복구 보존. 절감률은 경로별 측정 이후 보고한다. 조회를 몇 초 늦춰 봉우리만 펴는 것으로 완료하지 않는다.

## 검증·재개

- 실행: `node scripts/handoff-check.mjs` 통과, 현행 초기조회/캐시/구독/SDK 설정 및 이전 릴리스 문서 정적 대조 완료. 최초 탐색의 잘못된 파일 경로는 실제 경로로 찾아 확인했다.
- 미실행: 이번 세션 운영 read 재현·청구 귀속·빌드/단위/e2e(제품 코드 미변경). 앱·Rules·운영 데이터·배포 변경 없음. 기존 타인 변경 보존.
- 폴더: `C:\20.HDev\boxcycle`. 기록 확인은 아래 명령 한 줄로 가능하며 운영 read를 만들지 않는다.

```powershell
Get-Content "C:\20.HDev\boxcycle\document\ops\20261119-firestore-read-audit\06-entry-spikes.md"
```

실앱 후속 기준 주소는 `http://192.168.219.107:5000`. 접속 전 계정/브라우저 캐시 조건 기록 → 한 명씩 접속시각 기록 → 초기60초/안정60초 → 경로별 요청과 서버 read 대조 순서다. 현재 사용자에게 새 재현 조작은 요구하지 않는다.

공식 근거: [리스너·재연결·Rules 과금](https://firebase.google.com/docs/firestore/pricing), [웹 영속 캐시 기본값/신뢰 기기](https://firebase.google.com/docs/firestore/manage-data/enable-offline), [지표의 의미와 청구 차이](https://firebase.google.com/docs/firestore/monitor-usage). Firebase Console 작업도 사용량에 포함되고, 연결/리스너는 사람 수와 일대일 대응하지 않는다.

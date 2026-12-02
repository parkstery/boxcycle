# Cloud Scheduler 비용 분석 · 스케줄 작업 필수성 판정

| 항목 | 내용 |
|------|------|
| 문서 유형 | **record** — 2026-11 Cloud Scheduler 청구(₩394) 재현 분석 · 스케줄 8종 필수성 판정 · 사용자 규모별 비용 모형 |
| 최초 작성 | 2026-12-02 |
| 상태 | **검토됨** (수치 재현 검증 완료 · 운영 반영 없음) |
| 독자 | chief · AI |
| 수행 agent | **MiniMax Code (MiniMax-M3)** 직접 분석 — 코드·배포·운영 쓰기 없음 |
| 연결 문서 | [Firebase 비용 운영 체크리스트](260523-Firebase-비용-운영-체크리스트.md) · [Firestore read 과다 조사](../../ops/20261119-firestore-read-audit/README.md) · [장기 맥락 메모](261110-Spinatlas-장기-맥락-메모.md) |

---

## 0. 한 줄 결론

**Cloud Scheduler는 11월 청구액의 100%였지만, 그것이 「가장 큰 비용」이라는 뜻은 아니다.** 11월은 다른 모든 SKU가 무료 할당량 안이었던 달이라, 유일하게 무료 범위를 넘은 항목이 스케줄러였을 뿐이다. 스케줄러 과금은 **사용자 수와 무관한 고정비**라서 사용자 1,000명이 되어도 같은 ₩671/월이다. 진짜 스케일 리스크는 **Firestore 쓰기·리드와 RTDB 다운로드 대역폭**에 있고, 특히 **RTDB 동행 motion 채널의 N² 다운로드**가 규모가 붙을 때 유일하게 급격히 무너지는 항목이다.

---

## 1. 11월 ₩394 완전 재현 (검증 완료)

### 1.1 공식 단가

Google 공식 단가([Cloud Scheduler pricing](https://cloud.google.com/scheduler/pricing)):

| 항목 | 단가 |
|---|---|
| job 1개 | **$0.10 / job / 31일** = $0.003 / 일 (과금 대상 job당) |
| 무료 | **계정(billing account)당 3개 job / 월** — 과금 *계정* 단위, 프로젝트 단위가 아님 |
| 무료 구간 | 0 count ~ 93 count 무료 (= 3 job × 31일), 93 count 초과분 $0.10/31 count |
| 과금 단위 | 1 count = **job 1개 × 1일**(job-day) |
| 실행 횟수 | **과금하지 않는다** — 주기와 무관하게 job당 $0.003/일 |
| Paused job | **과금 대상** |

### 1.2 청구서 숫자와의 대조

| 청구서 표기 | 값 | 재현 |
|---|---|---|
| 총 청구 금액 | ₩394 | ✅ |
| 사용량 | 184 count | ✅ |
| SKU | Jobs (A5D6-43A2-28A7) | ✅ |
| 11/1~15 | ₩0 | ✅ |
| 11/16 | ≈₩13 | ✅ |
| 11/17~28 | ≈₩26/일 | ✅ |
| 11/29~30 | ≈₩35/일 | ✅ |

**원인 확정 — 11월 job 6개 → 11/29에 +2 = 8개**

`firebase functions:list`로 운영 배포 상태를 직접 조회한 결과 **스케줄 기반 함수 8개**가 `asia-northeast3`에 ACTIVE로 있다. 이를 11월 job-day와 대조하면 완전히 닫힌다.

```
11/1 ~ 11/28 : 6 job × 28일 = 168 job-day
11/29 ~ 11/30: 8 job ×  2일 =  16 job-day
합계                              184 count  ← 청구서와 일치 ✅

무료 구간 93 count → 과금분 184 − 93 = 91 count
91 × ($0.10 / 31) = $0.2935
$0.2935 × ₩1,343.3 = ₩394.31      ← 청구서와 일치 ✅
```

(₩1,343.3/USD는 청구서에서 역산한 함의 환율이다. Google Cloud SKU는 USD로 청구되고 화면에서 KRW로 환산된다.)

### 1.3 일별 막대가 이렇게 나온 이유

무료 구간이 **월 누적 93 count**로 소진되는 구조이므로, 누적치가 93을 넘긴 다음 날부터 billable job-day가 쌓인다.

| 날짜 | job 수 | 누적 count | 그날 과금된 job-day | 일 과금 | 화면 값 |
|---|---:|---:|---:|---:|---|
| 11/1~15 | 6 | 15일째 90 ≤ 93 | 0 | ₩0 | ₩0 ✅ |
| 11/16 | 6 | 96 | 96−93 = 3 | 3 × ₩4.33 = ₩13 | ₩13 ✅ |
| 11/17~28 | 6 | 102 → 168 | 6 /일 | ₩26 | ₩26 ✅ |
| 11/29~30 | 8 | 176 → 184 | 8 /일 | ₩35 | ₩35 ✅ |

> **결론: 184 count는 「작업이 184번 실행」이 아니라 「job 8개가 30일 동안 살아 있던 일수」다.** 실행 횟수와 과금은 무관하다.

### 1.4 12월 예측 (job 8개 유지)

| job 수 | job-day (31일) | 과분 | USD | KRW |
|---:|---:|---:|---:|---:|
| **8 (현행)** | 248 | 155 | $0.50 | **₩671** |
| 7 | 217 | 124 | $0.37 | ₩537 |
| 6 | 186 | 93 | $0.30 | ₩403 |
| 5 | 155 | 62 | $0.20 | ₩269 |
| 4 | 124 | 31 | $0.10 | ₩134 |
| **3 (무료 한도)** | 93 | 0 | $0.00 | **₩0** |

→ 8 job을 3 job으로 줄이면 **월 ₩671 절약**(연 ₩8,052). 금액 자체는 작다. 진짜 이유는 **무료 한도 안에서 운영 여유를 확보**하는 것이고, 부수 효과로 Cloud Run cold start와 Pub/Sub topic 수가 줄었다.

---

## 2. Cloud Scheduler의 역할 — 무엇을 예약하느냐

`onSchedule`은 **Cloud Scheduler job 1개 + Pub/Sub topic 1개 + Cloud Run 서비스 1개**를 만들어 등록한 주기에 함수를 호출한다. 즉 **cron(예약잡기) 그 자체**다. 사용자 요청과 무관하게后台에서 도는 정리·집계 작업이다.

### 2.1 운영 배포 중인 스케줄 8종 (현황)

`firebase functions:list` 조회 결과 · 프로젝트 `boxcycle-dc2df` · 리전 `asia-northeast3` · 배포 함수 총 44개(HTTP 21 · Firestore 트리거 15 · 스케줄 8)

| # | 함수 | 주기 | 호출/일 | 하는 일 | Firestone 읽기/일(추정) |
|---|---|---|---:|---|---:|
| 1 | `guestLifecycleSweep` | `15 3 * * *` (KST 03:15) | 1 | 만료 게스트 삭제·익명화, 고아 데이터 정리 | **3,290** (11-19 실측) |
| 2 | `openTrailListingsSweep` | `every 10 minutes` | **144** | stale `openTrailListings` 삭제 | ~144 |
| 3 | `publicCatalogSnapshotSweep` | `every 6 hours` | 4 | 공개 코스 카탈로그·경로 묶음 문서 재생성 | ~700 |
| 4 | `routeActivitySnapshotDailyRebuild` | `every day 04:10` | 1 | 활동 스냅샷 문서 전체 재생성(drift 복구) | ~60 |
| 5 | `routeActivityScheduledReconcile` | `every 24 hours` | 1 | live 집계 안전망 — **`collectionGroup` 전체 스캔** | ~200 |
| 6 | `routeActivityHeatReconcile` | `0 4 * * 0` (일 04:00) | 0.14 | heat 배지 선택적 백필 | ~30 |
| 7 | `subscriptionExpireSweep` | `0 19 * * *` (UTC=KST 04:00) | 1 | 만료 구독 `registered_paid` 강등 | ~1 |
| 8 | `trailInstanceLifecycle` | `every 12 hours` | 2 | Trail `open → closed → archived → 삭제` | ~700 |
| | **합계** | | **≈154** | | **≈5,130/일** |

스케줄 호출 154회/일 × 30 = **월 ≈4,620회** — Cloud Functions 무료 할당량(월 200만) 대비 **0.23%**. 호출 수 자체는 비용 문제가 아니다.

---

## 3. 사용자 규모별 비용 시뮬레이션

### 3.1 사용한 단가 (서울 `asia-northeast3`, Firestore Standard)

| 서비스 | 무료 할당량 | 초과 단가 (USD → KRW) |
|---|---|---|
| Firestore read | 50,000/일 (태평양 자정 리셋) | $0.03/10만 → **₩0.00403/건** |
| Firestore write | 20,000/일 | $0.09/10만 → **₩0.01209/건** |
| Firestore delete | 20,000/일 | $0.01/10만 → ₩0.00134/건 |
| Firestore storage | 1 GiB | $0.000205/GiB·월 → ₩0.276/GiB·월 |
| Firestore egress | 10 GiB/월 | $0.12/GiB → ₩0.161/GiB |
| Cloud Functions 호출 | 2,000,000/월 | $0.40/100만 → ₩0.000537/회 |
| Functions CPU | 200,000 vCPU-s/월 | $0.000016/vCPU-s → ₩0.0215/vCPU-s |
| Functions 메모리 | 400,000 GB-s/월 | $0.0000025/GB-s → ₩0.00336/GB-s |
| RTDB 다운로드 | 10 GB/월 | **$1/GB → ₩1.343/GB** |
| RTDB 저장 | 1 GB | $5/GB → ₩6.72/GB |
| Hosting 전송 | 360 MB/일 | $0.15/GB → ₩0.201/GB |
| Hosting 저장 | 10 GB | $0.026/GB → ₩0.035/GB |
| Auth MAU | 50,000 | $0.0055/MAU → ₩0.0074 |
| **Cloud Scheduler** | **3 job/월 (계정)** | **$0.10/job/31일 → ₩4.33/job-day** |

### 3.2 모형 가정 (가정임을 명시 — 실측 아님)

| 가정 항목 | 값 | 근거 |
|---|---|---|
| 앱 접속 | 12회/월 | 가정 |
| 그중 주행 | 8회/월, 1회 25분 | 가정 |
| 접속당 Firestore read | 가벼운 계정 10 · 일반 60 · 중량 520 | 경량 계정 산출물 기준. 중량은 read 감사 A계정(도로망 411 + 최근 50 + 저장 50) |
| 중량 계정 비중 | 10% (평균 81 read/접속) | 가정 |
| 주행 1회 Firestore write | **375건** | 하트비트 12초(125) + 속도변화 ≤10/분(250). 정책상한 기준, 실측 아님 |
| 동행 백업 read | 동시 N명 × (N−1) × 300 read/시간 | read 감사 §6 모델 (12초 하트비트 → 300/시) |
| RTDB motion payload | **300바이트** | `LiveLocationSnapshot` 필드 14개 JSON 추정 — **가장 민감한 가정** |
| RTDB publish | 5Hz (`PEER_MOTION_PUBLISH_INTERVAL_MS` 200ms) | 코드 상수 |
| 트리거 CPU | live 쓰기당 0.05vCPU-s · 주행종료 0.5vCPU-s | heartbeat 조기 return 유지 가정 |

### 3.3 결과표 (동시 동행 3명 기준)

| 항목 | 현재(11월 실측) | 활성 100명 | 활성 1,000명 |
|---|---:|---:|---:|
| 접속 read/일 | ~5,500 (11/7~18 실측) | 3,240 | 32,400 |
| 동행 백업 read/일 | ~0 | 6,667 | 66,667 |
| 스케줄 read/일 | ~5,130 | ~7,000 | ~25,000 |
| **read 합계/일** | **~10,600** | **~16,900** | **~124,000** |
| → 과금 read | 0 (무료) | **0 (무료)** | 2,222,000/월 → **₩896** |
| **write/일** | ~40 | 10,267 | 102,667 |
| → 과금 write | 0 (무료) | **0 (무료)** | 2,480,000/월 → **₩2,995** |
| Functions 호출/월 | ~5,000 | ~345,000 | ~3,115,000 |
| → 과금 호출 | 0 | **0** | 1,115,000/월 → **₩604** |
| → 과금 CPU | 0 | **0** | ~0 (194,620 vCPU-s, 200,000 한도 직전) → **₩0** |
| RTDB 다운로드/월 | <1 GB | 5.4 GB | **54 GB** |
| → 과금 대역폭 | 0 | **0** | 44 GB → **₩59,092** |
| Hosting 전송 | ~0 | ~0.4 GB/일 | ~1.2 GB/일 |
| → 과금 | 0 | **0** | 25 GB → **₩5,238** |
| **Cloud Scheduler** | ₩394 | **₩671** | **₩671** |
| **월 합계** | **≈₩394** | **≈₩671** | **≈₩69,500** |

### 3.4 규모가 붙을 때 무너지는 항목을 순서대로

1. **RTDB 동행 motion 다운로드 — 유일한 N² 항.** 같은 Trail에 N명이 붙어 있으면 구독자는 전원이 전원의 motion을 받는다.
   `그룹 1시간 다운로드 = N² × 5.4 MB`

   | 동시 동행 | 1,000명 시 월 다운로드 | 과금 대역폭 비용 |
   |---:|---:|---:|
   | 3명 | 54 GB | ₩59,092 |
   | 10명 | 180 GB | **₩228,310** |
   | 20명 | 360 GB | ₩470,000 |

   → **사용자 수보다 「동시 동행 인원」이 지수를 결정한다.** 1,000명이 아무나 붙는 게 아니라 같은 코스를 함께 타는 구조라면, 이 항목만으로 1,000명 시 월 20~50만 원이 된다.
   → payload 300바이트는 **추정치**다. 실제 400바이트면 위 수치가 1.33배, 200바이트면 0.67배. **이 값 하나로 비용이 좌우되므로 실측 우선.**

2. **Firestore write — 12초 하트비트 + 속도변화 쓰기.** 1,000명 시 10만 write/일로 무료 한도(2만)를 5배 넘는다. → ₩2,995. 크지 않지만 **무료 한도를 5배 넘는다는 사실이 문제**(§4-2).

3. **Functions CPU가 임계선에 붙는다.** 1,000명 시 194,620 vCPU-s / 200,000 한도. heartbeat 조기 return이 깨지면 여기서부터 과금이다. → **조기 return 유지가 비용 방어선**.

4. **Hosting 전송** ₩5,238 — 앱 번들은 immutable 캐시라 세션당 1~3 MB. 낮게 잡았다.

5. **스케줄러는 끝까지 고정비.** 1,000명이어도 ₩671. **사용자 수를 곱하지 않는다.**

### 3.5 100명이 1,000명보다 중요한 이유

**100명까지는 전부 무료 할당량 안이다.** Cloud Scheduler ₩671만 낸다. 즉 **출시 초기 100명은 스케줄러 job 수를 3개로 줄여 ₩0으로 만들 수 있다.** 1,000명이 되기 전에 구조를 고칠 여지가 남는다.

---

## 4. 스케줄 작업 8종 — 필수성 판정

판정 축: (a) 제거하면 **무엇이 깨지는가**, (b) 대체 경로가 있는가, (c) 비용 기여도.

### 4-1. 결론 요약

| # | 함수 | 판정 | 근거 |
|---|---|---|---|
| 1 | `guestLifecycleSweep` | **필수** | Chief 11-22 「매일 유지로 확정」. 게스트 삭제 = 계정 정리 요구. 단 **비용이 데이터 총량에 선형 증가**하는 유일한 스케줄 작업 → 장기 개선 1순위 |
| 2 | `openTrailListingsSweep` | **안전망 — 주기 완화 후보** | 이벤트 projection 5종이 주 경로. 144회/일 중 가장 잦음. 주기 30분~1시간 완화 가능 |
| 3 | `publicCatalogSnapshotSweep` | **필수 (비용 감소 작업)** | 이게 없으면 접속자마다 코스 50 + 활동 48을 개별 getDoc → 접속당 48 read 절감. **비용을 만드는 job이 아니라 절약하는 job** |
| 4 | `routeActivitySnapshotDailyRebuild` | **필수 (안전망)** | 이벤트 미러가 주 경로, 하루 1회 전체 재생성이 누락·삭제 drift 복구. 읽기 ~60/일로 매우 저렴 |
| 5 | `routeActivityScheduledReconcile` | **안전망 — 스캔 범위 개선 필요** | **`collectionGroup().get()` 무제한 전체 스캔**이 남아 있음. 지금은 ~105건(11-19 실측)이라 싸지만 **유일하게 스캔이 무제한인 스케줄 작업** |
| 6 | `routeActivityHeatReconcile` | **선택적 백필** | 코드 주석 명시 「선택적 백필 — ride increment 가 주 경로」. 주간 실행이라 비용 최소. heat 표시 계약(7일/24h)을 먼저 확인 |
| 7 | `subscriptionExpireSweep` | **유지 권장** | Stripe webhook이 주 경로, 이것은 안전망. `users where tier=registered_paid` 인덱스 쿼리 1회/일 — 유료 전환 후에도 거의 0원 |
| 8 | `trailInstanceLifecycle` | **필수** | 실측 근거 있음 — 「열린 Trail 147개 중 145개가 하루 넘게 죽어 있었고 최장 131일」. 닫힘→보관→삭제 3단계를 실제로 청소 |

### 4-2. 항목별 상세

#### ① `guestLifecycleSweep` — 필수, 그러나 가장 위험한 성장 항

- **하는 일**: 만료 게스트의 `users`·`conquest`·`rides`·`savedRoutes`·`routeAutoRouteCache`·`routeTokenLedger`·`nicknames`·members/livePublicationRides/chunks/traces 등 **14개 경로 전수 스캔** 후 삭제.
- **실측**: 11-19 기준 스캔 합계 **3,290 read/일**, 03:15:07 완료(4.88초). Monitoring 03:16분에 3,277 read 집중 — **원인 확정**.
- **성장**: **사용자 수와 데이터 총량에 선형으로 증가**. 10만 문서가 되면 매일 10만 read를 넘는다.
- **판정**: 제거 불가(Chief 확정). 대신 **성장 구조를 바꿔야** 한다 — 만료 후보만 인덱스로 좁혀 조회하고, 전수 감사(고아 발견)를 별도 회차로 분리. read 감사 §7 권고 3번 그대로.

#### ② `openTrailListingsSweep` — 안전망, 주기 완화 가능

- **하는 일**: `openTrailListings` 중 `updatedAt`이 240초(=`TRAIL_PRESENCE_STALE_MS`) 넘은 것 삭제, limit 80.
- **주 경로**: 이벤트 projection 5종(`openTrailListingOnTrailWritten` / `…OnMemberCreated` / `…OnMemberDeleted` / `…OnLiveCourseRideCreated` / `…OnLiveCourseRideDeleted`)이 즉시 반영. 스윕은 그 경로가 놓친 것만 치운다.
- **판정**: 144회/일은 가장 잦지만 **Cloud Scheduler 과금은 주기와 무관**하므로 비용 임팩트는 0. 절감 효과는 호출 수·cold start뿐.
- **주의**: 주기를 늘리면 **목록 잔존 시간이 그만큼 길어진다**(현재 240초 + 스윕 지연 ≤10분 → 최대 14분). 제품 지표(빈 목록 표시)와 함께 봐야 하는 trade-off.
- **권고**: 30분~1시간으로 완화 검토. **비용 절감이 아니라 잡음 절감** 목적임을 명확히 할 것.

#### ③ `publicCatalogSnapshotSweep` — 필수 (이건 비용을 절약하는 job)

- **하는 일**: `catalogSnapshots/publicationListings`(목록 80행) + `catalogSnapshots/publicationRoutes`(경로 기하 묶음) 2문서를 서버가 만들어 모든 접속자가 1 read로 받게 한다.
- **왜 필수**: 11-30 접속 read 봉우리 대응으로 도입. 도입 전에는 **접속자마다 `publicationListings` 최대 50문서 + `routeActivity` 48문서를 개별 getDoc → 게스트 1회 접속 48 요청**. 스냅샷이 없으면 그 비용이 그대로每位 접속자에게 돌아온다.
- **비용**: 1회 약 150~180 read → 6시간 주기 × 4 = ~700/일. 8 job 중 비용 대비 효과가 가장 크다.
- **개선 여지**: 주 목적이 「목록 변경 반영(트리거)」이고 6시간 주기는 「닉네임 변경 반영」용. **트리거가 이미 목록 변경을 잡으므로 6시간은 안전망**이다. 주간/일 1회로 늘려도 사용자 체감 지연은 24시간 → 닉네임 반영이 하루 늦어질 뿐.

#### ④ `routeActivitySnapshotDailyRebuild` — 필수 (안전망)

- **하는 일**: `routeActivity/*` 전체를 읽어 `catalogSnapshots/routeActivity` 한 문서로 재생성.
- **주 경로**: `routeActivitySnapshotOnWrite`(이벤트 미러)가 항목 단위 갱신 — 읽기 0 · 쓰기 1.
- **왜 필요**: 이벤트 미러는 **삭제 반영**(mirrorRouteActivity의 `FieldValue.delete`)이 유일한 수단이고, 중간에 유실되면 스냅샷이 어긋난 채 클라이언트가 잘못된 활동 정보를 받는다. 하루 1회 전체 재생성이 drift를 잡는다.
- **비용**: 읽기 ≈ 활동 문서 수(현재 ~48~80). 무시할 수준.

#### ⑤ `routeActivityScheduledReconcile` — 안전망이지만 **무제한 스캔이 남아 있음**

- **하는 일**:
  1. `scanAllLiveRideDocs()` → `LIVE_RIDE_SUBCOLLECTIONS` 각각에 **`db.collectionGroup(group).get()`** (조건 없음, 전체)
  2. `db.collection(ROUTE_ACTIVITY_COLLECTION).get()` — **limit 없는 전체 조회**
  3. `byPublication` 집계 → `routeActivity` batch write + `worldActivity` write
- **현재 크기**: 11-19 기준 `group:members` 103 + `group:livePublicationRides` 2 → ~105 read. 지금은 싸다.
- **왜 위험**: **유일하게 스캔 범위가 무제한인 스케줄 작업.** Firestore read 감사 §2가 「중~높」으로 지목한 항목이 그대로 남아 있다. 동행이 늘면 `livePublicationRides` 문서가 쌓이고 스캔량이 함께 늘어난다.
- **판정**: 주기(24h)는 이미 보수적이라 **주기 줄이 아니라 스캔 방식 개선**이 답이다. `lastSeenAt > now − 180초` 조건 쿼리로 좁히면 읽기가 **전체 스캔 → 활성 라이더 수**로 준다. `routeActivity` 전체 조회도 `activeRiderCount > 0` 조건으로 좁힐 수 있다.
- **주의**: 180초 freshness 창을 적용하면 **무활동 publication의 `activeRiderCount = 0` 갱신 경로**(코드 70~78행)가 깨질 수 있다. 조건 쿼리로 바꾸면 이 경로를 별도로 남겨야 한다 — 구현 시 설계 필요.

#### ⑥ `routeActivityHeatReconcile` — 선택적 백필

- **하는 일**: 최근 24h `completed` rides를 페이지 스캔해 `recentRideCount7d`·`lastCompletedRideAt` 보정.
- **주 경로**: ride increment(완주 시 이벤트). 주석이 **「선택적 백필」**이라 명시.
- **비용**: 주 1회, 24h rides만. ~30 read/일. 사실상 0.
- **판정**: 유지해도 비용 영향 없음. 다만 **heat 배지가 실제로 무엇을 뜻하는지(7일 누적인지 24시간인지)**가 필드명(`recentRideCount7d`)과 주기(주 1회 = 24h 집계)에 어긋난다. 주간 스윕인데 7일 누적값을 덮어쓰면 **값이 앞으로 이동하지 않는다** — 이게 실제 결함일 수 있다. **표시 계약 확인 필요.**

#### ⑦ `subscriptionExpireSweep` — 유지 권장

- **하는 일**: `users where tier == "registered_paid" and subscriptionExpiresAt <= now` → `registered_free` 강등.
- **주 경로**: Stripe webhook(`stripeSubscriptionWebhookHttp`). 스윕은 webhook 유실 복구 안전망.
- **비용**: 인덱스 쿼리 1회/일. 유료 사용자가 늘어도 `tier == registered_paid` 인덱스 범위만 읽으므로 매우 작다.
- **판정**: 유지. 유료 전환 후에도 임플릭트 과금.

#### ⑧ `trailInstanceLifecycle` — 필수

- **하는 일**: 3단계 청소 — ① 아무도 없는 `open`(24h 조용) → `closed` ② `closed`(24h) → `archived` ③ `archived`(7d) → 하위 컬렉션(members·livePublicationRides) 포함 삭제.
- **왜 필수**: 실측 근거 — 「열린 Trail 147개 중 145개가 이미 하루 넘게 죽어 있었고 가장 오래된 것은 131일」. 이걸 닫지 않으면 사용자가 아무도 타지 않는 죽은 Trail을 계속 본다.
- **비용**: `trails` 전체 status 쿼리 × 2/일 ≈ ~700 read/일. Trail 수는 공개 코스 수(수십~수백)에 묶여 있어 **사용자 수에 거의 비례하지 않는다** — 1,000명이어도 크게 늘지 않는다.
- **주의**: `RUN_BUDGET_MS = 45초`로 시간 예산이 있고, 예산 소진 시 남은 일은 **다음 실행(12시간 뒤)** 이 이어 간다. 데이터가 늘면 12시간 주기가 부족해질 수 있다.

### 4-3. job 수를 줄이는 방법 — 논리 sweep 과 job 수는 다르다

**Cloud Scheduler 과금은 job(=Cloud Function 진입점) 단위이고, 논리적 sweep 개수가 아니다.** 하나의 스케줄 진입점이 여러 sweep 함수를 순차 호출할 수 있다. 동작을 바꾸지 않고 job 수만 줄이는 방법:

| 안 | 구성 | job 수 | 월 비용 |
|---|---|---:|---:|
| 현행 | 8개 독립 | 8 | ₩671 |
| A | `daily-maintenance`(03:15): guest + trail + subscription / `daily-rebuild`(04:10): activity snapshot + reconcile + heat / `listings`(30분): open trail / `catalog`(6h): public catalog | 4 | ₩134 |
| B | 위에서 `catalog`를 `daily-rebuild`에 합치고 주기를 일 1회로 완화 | **3** | **₩0** |

- **B안의 실질 절감은 ₩671/월뿐**이다. 비용만을 근거로 보면 **이득이 크지 않다.**
- 진짜 이유는 **① 무료 한도 안에서의 여유 확보** ② 호출·cold start 감소 ③ Cloud Run 서비스·Pub/Sub topic 개수 감소.
- **주의**: `guestLifecycleSweep`은 timeout 540초. 같은 job에 묶으면 총 실행 시간이 540초 안에 들어와야 한다. 게스트 스캔이 5초(11-19 실측)이면 지금은 무해하지만, **데이터가 커지면 게스트 스캔이 지배적이 되므로 순서와 timeout 설계가 필요하다.** 게스트 스캔은 별도 job 유지가 안전하다(B안 → job 4개 = ₩134).
- **결론**: 비용만 보면 **현행 유지도 합리적**이다. job 수는 **Chief 결정 대상** — Chief 승인 없이 스케줄러를 줄이거나 주기를 바꾸지 않는다.

---

## 5. 우선순위 — 비용이 실제로 커지는 곳

| 순위 | 항목 | 현재 → 1,000명 | 성격 | 결정 필요 |
|---|---|---|---|---|
| **1** | RTDB 동행 motion payload·주파수 | 5Hz × 300B → N² 다운로드 | **N², 유일한 급성장 항** | Chief (동기화 구조) |
| **2** | `guestLifecycleSweep` 전수 스캔 | 3,290/일 → 선형 증가 | 데이터 총량 비례 | Chief (정책·데이터 모델) |
| **3** | 접속 시 개인 도로망 전체 재조회 | A계정 411 read → 사용자 수 비례 | 누적 이력 비례 | Chief (캐시 설계) |
| **4** | Firestore live 하트비트 write | 375 write/주행 | 무료 한도 5배 초과 | 설계 |
| **5** | `routeActivityScheduledReconcile` 전체 스캔 | 무제한 → 무제한 | 상한 없음 | 설계 (조건 쿼리) |
| 6 | Hosting 전송 | 360 MB/일 한도 | 선형 | 무시 가능 |
| — | **Cloud Scheduler** | ₩394 → ₩671 **고정** | **사용자 무관** | Chief (없음) |

---

## 6. 검증 기록

| 항목 | 방법 | 결과 |
|---|---|---|
| 배포 스케줄 함수 목록 | `firebase functions:list --json` (프로젝트 `boxcycle-dc2df`) | 44개 중 스케줄 8개 · `asia-northeast3` · 전부 ACTIVE ✅ |
| 11월 184 count 재현 | 6 job(11/1~28) + 8 job(11/29~30) | 184 job-day — 청구서와 일치 ✅ |
| 11월 ₩394 재현 | (184 − 93) × $0.10/31 = $0.2935 × ₩1,343.3 | ₩394.31 — 청구서와 일치 ✅ |
| 일별 막대 4구간 | 누적 93 초과 시점 역산 | 11/1~15 ₩0 · 11/16 ₩13 · 11/17~28 ₩26 · 11/29~30 ₩35 — 전부 일치 ✅ |
| 스케줄 8종 코드 | `functions/src/*.ts` `onSchedule(` 직접 확인 | 주기·동작 코드 확인 ✅ |
| 게스트 스캔 3,290 read/일 | 저장 증거 `evidence/counts-summary.json` (11-19) | 확인 ✅ (당시 스냅샷, 현재 아님) |
| Firestore Seoul 리전 단가 | [Firestore pricing](https://cloud.google.com/firestore/pricing) | read $0.03 · write $0.09 /10만 ✅ |
| Cloud Scheduler 단가 | [Cloud Scheduler pricing](https://cloud.google.com/scheduler/pricing) | $0.10/job/31일 · 계정당 3개 무료 ✅ |

**미실행·미확인**
- 운영 Console의 Cloud Scheduler job 화면 직접 조회(콘솔 로그인 세션 미사용) — 대신 `firebase functions:list` + 청구서 수치로 교차검증.
- RTDB motion payload **실측 바이트 수**(300B는 추정) — 가장 민감한 가정이라 실측 필요.
- 동시 동행 N명 분포 — 100명/1,000명 시나리오에서 N=3(기본)·10·20을 나눠 계산했지만, 실제 N 분포는 미측정.
- `routeActivityHeatReconcile`의 heat 필드(7일) vs 주기(주 1회) 불일치 — 실제 표시 계약 확인 필요.
- 1,000명 시나리오는 **모형 추정치**다. 사용자 수만 곱한 단순 곱셈이 아니라 접속·주행·동행·대역폭 항을 따로 세었으나, 실사용 데이터로 검증되지 않았다.
- **운영 쓰기·배포·코드 변경 없음.** 이 문서는 분석만이다.

---

## 7. 변경 이력

| 날짜 | 내용 |
|---|---|
| 2026-12-02 | 최초 작성 (MiniMax Code / MiniMax-M3) — 11월 ₩394 완전 재현, 스케줄 8종 필수성 판정, 100/1,000명 비용 모형 |

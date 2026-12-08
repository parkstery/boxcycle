# RTW Ontology — 무엇이 존재하고, 무엇이라 부르는가

| 항목 | 내용 |
|------|------|
| 문서 유형 | **product** — RTW에 존재하는 개념(정의·관계·금지어)의 **단일 진실(SoT)** |
| 최초 작성 | 2026-07-14 |
| 상태 | **채택** — UI·카피·신규 문서·신규 코드 식별자는 본 문서를 따른다 |
| 연결 문서 | [마스터 비전](260511-RTW-마스터-비전-및-종합계획.md), [Conquest 설계](../architecture/260703-Conquest-정복-레이어-설계.md), [Trail·Trailhead 상세](260517-제품-용어-Trailhead-Trail.md), [tier·진입 정책](260519-사용자-tier-및-진입-정책.md), [Route Token 경제](260518-Route-Token-경제-설계.md), [World Activity Presence](../architecture/260523-World-Activity-Presence-설계.md), [결정 로그](../../260707-RTW-결정-로그.md), [문서 지침 §6.1](../../260509-BOXCYCLE-문서-생성-및-수정-지침.md) |

---

## 0. 이 문서의 경계

**담는 것** — 각 개념이 ① 무엇인가 ② 무엇이 아닌가 ③ 서로 어떤 관계인가 ④ 무엇이라 부르고, 무엇이라 부르지 않는가.

**담지 않는 것** — 아래는 다른 문서 소관이며, 여기 쓰지 않는다.

| 질문 | 답이 있는 곳 |
|------|--------------|
| 왜·언제 그렇게 결정했나 | [결정 로그](../../260707-RTW-결정-로그.md) |
| 어디까지 구현됐나 | [상태보드](../../260707-RTW-기능-인벤토리-상태보드.md) |
| 어떻게 동작하나 (메커닉·수치·스키마) | 각 도메인 SoT (연결 문서) |
| 용어를 바꾸려면 | [지침 §6.1](../../260509-BOXCYCLE-문서-생성-및-수정-지침.md) |

### 0.1 레이어 스코프 — 이 문서의 구속력 (중요)

| 레이어 | 구속력 |
|--------|--------|
| UI 문자열·카피·`aria-label` | **지배** — 즉시 적용 |
| 신규 문서·회의·커밋 메시지 | **지배** |
| **신규** 코드 식별자(변수·파일·훅) | **지배** — 새로 짓는 이름은 본 문서 용어를 쓴다 |
| **기존** 코드 식별자·파일명 | 참고 — rename은 [결정 로그](../../260707-RTW-결정-로그.md)를 거쳐 점진(레거시 별칭 유지) |
| Firestore 컬렉션·필드 | 참고 — 변경은 반드시 별도 마이그레이션 계획 |

> **AI 작업 지시 해석 규칙:** "Ontology 기준으로 작업해" = 사용자 노출 문자열·문서·**신규** 식별자에 본 문서를 적용하라는 뜻이다. **기존 코드·데이터의 일괄 rename 지시가 아니다.**

### 0.2 브랜드 명명 — 제품 표시명 (2026-10-18)

- **현재 제품 표시명: Spinatlas** (한글 호칭 스핀아틀라스). UI 문자열·브라우저 타이틀·신규 문서 제목에 이 이름을 쓴다.
- **RTW / Ride the World는 과거 브랜드**다. 내부 코드 식별자·Firestore 경로·Firebase projectId(`boxcycle`)·과거 문서 파일명은 그대로 유지한다.
- **「내 도로망」** 은 달린 도로가 영구 자산으로 쌓이는 기존 기능 그대로다. **「내 지도」** 는 2026-10-18 인트로 카피의 감성 표현이다.

---

## 1. 개념 지도

```mermaid
%%{init: {
  "theme": "base",
  "themeVariables": {
    "darkMode": "true",
    "background": "transparent",
    "primaryColor": "transparent",
    "primaryTextColor": "#e6edf3",
    "primaryBorderColor": "#8b949e",
    "secondaryColor": "transparent",
    "secondaryTextColor": "#e6edf3",
    "secondaryBorderColor": "#8b949e",
    "tertiaryColor": "transparent",
    "tertiaryTextColor": "#e6edf3",
    "tertiaryBorderColor": "#8b949e",
    "lineColor": "#8b949e",
    "textColor": "#e6edf3",
    "mainBkg": "transparent",
    "nodeBorder": "#8b949e",
    "clusterBkg": "transparent",
    "clusterBorder": "#8b949e",
    "titleColor": "#e6edf3",
    "edgeLabelBackground": "transparent"
  }
}}%%
flowchart LR
  User[User] -->|만들고 보관| Route[Route / SavedRoute]
  Route -->|공개 등록| Pub[Publication]
  User -->|수행| Ride[Ride]
  Ride -.->|"따른다 0..1, ad-hoc 가능"| Route
  Ride -->|속한다| Trail[Trail]
  Trailhead[Trailhead] -.->|"자동 개설"| Trail
  Ride -->|생성| Claim["Claim 내 도로망"]
  Claim -->|영구 축적| Conquest[Conquest 레이어]
  Ride -->|적립| Token["Route Token · 마일리지"]
  Pub -->|"activity dot 1개"| RedDot["Red Dot Activity World"]
  Ride -->|하트비트| Presence[Presence]
```

관계 문장(요약):

- **User**는 Route를 **소유**하고, Ride를 **수행**하고, Tier(계정)·Trust Tier(입력 신뢰)를 **가진다**.
- **Ride**는 Route를 **따르거나**(0..1, ad-hoc 가능) Trail에 **속하며**, Claim을 **생성**하고 Route Token·마일리지를 **적립**한다.
- **Route**는 Publication으로 **공개될 수 있고**, 여러 번 Ride **될 수 있다**.
- **Publication**은 월드 맵에 Red Dot **1개로 표시**된다.
- **Trail**은 Trailhead에서 ▶로 **자동 개설**된다. 사용자는 "방을 만들지" 않는다.
- **Claim**(휘발 아님·영구)과 **Red Dot / Presence**(휘발)는 **보완 관계**다 — "역사적으로 누가" vs "지금 누가".
- **관전자**는 Trail을 **주행하지 않고 본다**. 동행은 같은 Trail을 **함께 달린다**. 둘 다 **Trail 구독**으로 실시간 데이터를 받지만 받는 범위가 다르다.
- (재설계) **연결된 라이더**끼리 **Trail 초대**로 코스를 함께 달리자고 제안하고, **응원**을 남긴다. 요청과 반응은 **알림함**에 모인다(§2.7).

---

## 2. 용어 사전

### 2.1 계정·신뢰

| 용어 | 무엇인가 | 무엇이 아닌가 | 현행 코드·데이터 |
|------|----------|---------------|-------------------|
| **User** (사용자) | `uid`를 가진 인증 주체. 모든 활동은 uid에 귀속 | `user === null`(세션 없음)은 사용자가 아니라 **서비스 밖** | `users/{uid}` |
| **Tier** (계정 등급) | 권한·쿼터의 축: `anonymous`(Guest) → `registered_free` → `registered_paid`, 별도 `admin` | 입력 신뢰 등급이 아님(아래 Trust Tier와 독립 축) | `users.tier` — SoT: [tier 정책](260519-사용자-tier-및-진입-정책.md) |
| **Guest** | **익명 인증을 마친** 사용자 (`tier: anonymous`) | "비로그인 사용자" 아님 — 비로그인 개념은 존재하지 않는다 | `isAnonymous === true` |
| **Trust Tier** (입력 신뢰 등급) | 정복 인정에만 관여하는 입력 검증 축: T0 no-sensor(체험) / T1 케이던스 / T2 트레이너·파워 | 계정 Tier와 무관(곱집합). 주행 자체를 제한하지 않음 — 제한은 오직 정복 **인정** | SoT: [Conquest §3.2](../architecture/260703-Conquest-정복-레이어-설계.md) |

### 2.2 경로 — 지도 위의 설계도

| 용어 | 무엇인가 | 무엇이 아닌가 | 현행 코드·데이터 |
|------|----------|---------------|-------------------|
| **Route** (경로) | 지도 위에 설계된 주행 경로 — **설계도이자 저장 가능한 자산**. 여러 번 Ride할 수 있다 | 운동 기록이 아님(그건 Ride). 공개 카탈로그 항목도 아님(그건 Publication) | `savedRoutes`, RouteDock |
| **SavedRoute** (저장 경로) | 사용자가 보관하는 Route 문서. 진행률·완주 여부를 가지며 쿼터(보유·미완료)의 대상 | — | `savedRoutes/{id}`, `lastProgressRatio` — 수치 SoT: [tier quota](260519-tier-quota-정책.md)·[Conquest §9.5](../architecture/260703-Conquest-정복-레이어-설계.md) |
| **Publication** (공개 경로) | Route가 공개 카탈로그에 등록된 **불변 스냅샷 인스턴스**. 월드 dot·동승·입문 코스의 단위 | Route 원본과 별개 문서. geometry가 바뀌면 새 Publication | `routePublications/{id}` — SoT: [Presence 설계](../architecture/260523-World-Activity-Presence-설계.md) |
| **코스** (한국어 UI) | "탈 수 있게 공개된 경로(Publication)"의 한국어 제품 표기 — 입문 코스·퍼블릭 코스 | 영문·코드의 `course`/`courseId`는 **퇴역**(Phase 7) — 신규 코드 사용 금지 | UI 문자열만. 장기 지위는 §4 미결 |
| **Ready Ride** | 시스템이 **사용자 대신 만들어 바로 달릴 수 있게 내놓은 Route**. 사용자가 출발·도착·방향을 설계하지 않는다. 표기는 영문 그대로 「Ready Ride」(조사 붙임 — "Ready Ride를 시작") | **새 데이터 모델이 아니다** — 그릇은 Route(필요 시 SavedRoute). Publication도 아니고(공개 카탈로그 아님), 입문 코스(고정 3경로)도 아니다. 「추천 코스」와 달리 목록에서 고르는 것이 아니라 **한 건이 제시**된다 | 생성: `distanceAutoRouteCore.ts` · 그릇: `savedRoutes` — SoT: [Local First 실행계획](../../archive/260923-RTW-Local-First-Ride-실행계획.md) |
| **Journey** (여정) 💭 | (구상) 미완주 SavedRoute를 장기 프로젝트로 부르는 **표면명 후보** — "서울 한 바퀴 42%" | 새 데이터 모델이 아님(그릇 = SavedRoute + 진행률, 기구현) | 미확정 — [상태보드 §5](../../260707-RTW-기능-인벤토리-상태보드.md) |

### 2.3 주행·세션

| 용어 | 무엇인가 | 무엇이 아닌가 | 현행 코드·데이터 |
|------|----------|---------------|-------------------|
| **Ride** (주행) | 한 번의 실제 운동 기록(불변 로그). Route를 따르거나 ad-hoc. 운동·Claim·Pioneer는 **즉시 인정**, Route 완주 격상만 ≥98% 게이트 | 지도 경로가 아님(그건 Route) | `rides/{id}` — 인정 규칙 SoT: [Conquest §9.5](../architecture/260703-Conquest-정복-레이어-설계.md) |
| **Trail** | **같이 달리는 한 판** — 동시 접속·관전·진행률 공유의 라이브 세션 인스턴스. ▶ 시 자동 개설, 사람에게는 3자리 `displayNumber`(`Trail 035`) | 채팅방·게임방·대기실이 아님. 코스(설계도)도 아님 — `○○ 코스 · Trail 3`처럼 병기 | `trails/{id}` — 상세: [260517](260517-제품-용어-Trailhead-Trail.md) |
| **동행** | **같은 Trail 에서 함께 달리는 사람.** HUD 동행 블록·인원수의 범위. 같은 경로라도 Trail 번호가 다르면 동행이 아니다 | publication 범위 집계(다른 Trail 의 같은 경로 주행자)가 아님. 전역 GPS 트래킹 아님 | Trail 실시간 구독 `livePublicationRides` — [4D](../../ops/route-relay/260903-동행-Trail단일진실-이탈반영-4D-작업지시서.md) |
| **페이서** (Pacer) | **혼자 달릴 때 곁에 붙는 로컬 가상 라이더.** 내 속도를 기준으로 ±20m 안에서 가감속하며 추월·피추월을 만든다. 나에게만 보이고 실제 동행이 생기면 빠진다. 설정에서 끌 수 있다(기본 켜짐) | 동행이 아님(사람이 아니다). 정복·기록·Trail 멤버·동행 수에 들어가지 않는다. 서버로 송수신하지 않는다. UI 에 「더미」·「봇」 금지 | `lib/ride/pacer/` — [ops 20261008-pacer-riders](../../ops/20261008-pacer-riders/README.md) |
| **Trailhead** | 길로 나가기 **전** 모이는 허브 — 코스·Trail 선택, MENU, 계정, 설정. presence상 `trailId=default` | "방 목록 로비"가 아님. 사용자는 방을 만들지 않는다 | `trailId=default` — 상세: [260517](260517-제품-용어-Trailhead-Trail.md) |
| **Presence** | 실시간 존재·위치·하트비트 — **휘발성**. Trail 스코프(같은 Trail만 관전) | 영구 기록이 아님(그건 Conquest). 전역 GPS 트래킹 아님 | `trails/{id}/members`, `livePublicationRides` |
| **관전자** (Spectator) | **어떤 Trail을 주행하지 않고 그 Trail 주행자들의 진행을 지도에서 보는 사람.** 메뉴·합류 화면 등 주행 전·후 상태에서 같은 Trail의 관전 점을 본다 | 동행이 아님 — Trail 정원(공개 Trail 40명)·동행 수·Trail 멤버 인원에 들어가지 않고 좌석을 차지하지 않는다. 세계 지도의 전역 표시(Activity World·Red Dot)를 보는 사람과 구분 — 관전은 Trail 스코프. 소셜 팔로워가 아님 | 관전 점 신선도 30초(`SPECTATOR_LIVE_RIDE_STALE_MS`, 동행 15초와 별개). 밀집 Trail(16명 이상)은 서버 관전 요약 `trailSpectatorSnapshots/current`(8초 갱신)로 전환, 요약이 없거나 낡으면 원본 — [다인 중계 설계](../../ops/20261119-firestore-read-audit/10-multi-rider-relay-design.md) |
| **Trail 구독** | **한 Trail의 실시간 데이터를 받아 두는 연결** — 받는 쪽 기준의 내부·문서 용어. 쓰임에 따라 ① **라이더 구독**(동행 표시: RTDB 고빈도 motion + Firestore 백업) ② **관전 구독**(관전자: 원본 또는 관전 요약) ③ 세계 지도 라이브 표시가 있다. 같은 브라우저 안에서는 Trail별로 공유한다 | **유료 플랜 「구독」(Stripe, `registered_paid`)과 다르다** — UI에 「Trail 구독」을 쓰지 않는다. 사용자가 Trail을 즐겨찾기·팔로우하는 기능이 아님(그런 기능은 없다). 보내는 쪽 기록(하트비트·motion 쓰기)이 아님 | 라이더: RTDB `trails/{id}/motion` 전체, 타인 16명 초과 시 같은 Publication 최대 16명 개별 경로로 제한(12명 이하 복귀) · Firestore `livePublicationRides` 전체, 24명 이상은 근거리 16명 + 요약. 관전: `trailSpectatorSubscription.ts`. 공유 허브: `keyedSubscriptionHub.ts` — [다인 중계 설계](../../ops/20261119-firestore-read-audit/10-multi-rider-relay-design.md) |
| **주행경로 전체거리** | 설정한 Route의 **전체 길이**(출발~도착, 라우팅 응답값). 주행 중 목표·진행률의 분모 | 이번에 달린 거리가 아님(그건 주행경로 누적거리). 누적 운동 이력도 아님(그건 마일리지) | `routeDistanceMeters` — HUD 거리 셀 「진행 / 전체」 병기 |
| **스토리** | 주행 기록의 사실을 **사람의 노력을 알아주는 한두 문장**으로 건네는 표현 층. 「Claim 은 도로를, 스토리는 사람을 인정한다」. 순간(결과 시트·이어달리기·주행 중 이정표·계정 패널)마다 한 조각 | 새 도메인·데이터 모델이 아님(Ride·Route·Claim 의 사실을 쓴다). 응원 문구 모음·푸시 알림이 아님. 남과의 비교가 아님 | 원칙 SoT: [주행 스토리 원칙](261007-RTW-주행-스토리-원칙.md) |
| **주행경로 누적거리** | 이번 세션에서 **지금까지 달린 거리**(재개 시 offset 차감). 진행률의 분자 | 경로 전체 길이가 아님. 전 기간 누적(마일리지)도 아님 | `sessionDistanceMeters` — HUD 거리 히어로 값 |

### 2.4 정복 (Conquest)

| 용어 | 무엇인가 | 무엇이 아닌가 | 현행 코드·데이터 |
|------|----------|---------------|-------------------|
| **Conquest** (정복) | 주행 흔적을 **영구 자산**으로 축적하는 레이어 전체. 핵심 판타지 「Ride = Claim」의 구현 | 휘발성 presence가 아님 — red dot과 보완 관계 | SoT: [Conquest 설계](../architecture/260703-Conquest-정복-레이어-설계.md) |
| **Claim** | 달린 도로가 영구히 내 것으로 기록되는 것. 관대 판정(달리면 인정), Trust Tier 한도 내 | 배타적 소유가 아님(남의 Claim을 뺏지 않음). 면적 점령이 아님 — 자산은 **도로(선)** | `conquest/{uid}`, `rides.conquest` |
| **내 도로망** | Claim 자산의 사용자 표기 — 달린 도로 궤적의 영구 렌더. 지표 = **신규 도로 km** | 내부 단위(z20 셀·청크·타일)는 UI에 노출하지 않는다 | `traces`, 「새 도로 +N km」·「🏴 +N km」 |
| **Pioneer** (개척자) | 구간(교차로~교차로·IC~JC)을 자격 조건으로 **최초 완주**한 라이더의 write-once 기록 | 공정 제도가 아니라 **역사 기록**(등기 원칙). 셀 단위 pioneer는 폐기됨 | Phase B 설계 과제(OQ-13) — [Conquest §3.4](../architecture/260703-Conquest-정복-레이어-설계.md) |

### 2.5 경제

| 용어 | 무엇인가 | 무엇이 아닌가 | 현행 코드·데이터 |
|------|----------|---------------|-------------------|
| **Route Token** | 운동 활동 **보상 포인트** — 완주·습관에 소량 지급, 동기·시각·개인화에 소비 | Mapbox/Firebase **API 토큰과 무관**. "세계 조작 자원"·MMO 재화 아님 | `routeTokenLedger`, `users.routeTokenBalance` — SoT: [Token 경제](260518-Route-Token-경제-설계.md) |
| **마일리지** | **절대 줄지 않는** 누적 운동 이력(총 km·시간·연속일) | 소비 재화가 아님 — 토큰과 분리, 원장 혼합 금지 | 미구현 — [Token 경제 §4](260518-Route-Token-경제-설계.md) |
| **Quota** (쿼터) | tier별 생성·저장 **수량 한도** — 차별화는 기능 잠금이 아니라 수량으로 | 기능 잠금이 아님. 코어 루프(주행·정복·개척)는 전 tier 무료 | `tierQuotaCore.ts` — SoT: [tier quota](260519-tier-quota-정책.md) |

### 2.6 표시 레이어 (지도 위)

| 용어 | 무엇인가 | 무엇이 아닌가 | 현행 코드·데이터 |
|------|----------|---------------|-------------------|
| **Activity World / Red Dot** | Publication당 **1개 dot**로 "지금·최근 어디서 달렸나"를 알리는 전역 **휘발성** 레이어. active=진한 red, closed=경과일 fade | 실시간 GPS 트래커 아님(dot는 midpoint 고정). 영구 기록 아님(24h~fade — 회귀 의심 전에 윈도우 확인) | `publicationPresence` — SoT: [Presence 설계](../architecture/260523-World-Activity-Presence-설계.md) |
| **관전 점** (같은 Trail) | 같은 Trail 주행자의 실시간 진행 표시. 관전자(§2.3)가 보는 점 | 전역이 아님 — Trail 스코프. Activity World와 혼동 금지 | `livePublicationRides` 또는 관전 요약 `trailSpectatorSnapshots/current` — [260517 §2](260517-제품-용어-Trailhead-Trail.md) |

### 2.7 라이더 소통 (Social) — 2026-12-05 재설계

함께 달릴 계기를 만들고 라이더 간 격려를 돕는 기능이다. 2026-12-05 이후 기준은 [라이더 소통 설계 전면 재검토](../../ops/20261203-rider-social/12-design-reassessment.md)다. 아래 용어 중 운영 수치와 동작의 예전 설명은 v3 기록이며, 신규 설계의 세부 계약은 재검토 문서에서 결정한다.

| 용어 | 무엇인가 | 무엇이 아닌가 | 현행 코드·데이터 |
|------|----------|---------------|-------------------|
| **라이더 소통** (Social) | 라이더 관계·Trail 초대·응원·차단·알림함과 실시간 채팅을 통해 함께 달릴 계기를 만드는 기능 | 영구 채팅 기록이나 오프라인 메시지함과 구분한다 | 신규 설계 검토 중 |
| **연결된 라이더** (Connection) | 한쪽의 요청을 상대가 수락해 맺는 상호 관계. 30일 비활동만으로 해제하지 않는다 | 네트워크 접속 상태와 구분한다. UI에서는 「연결된 라이더」·「연결 요청」을 쓴다 | 신규 설계 검토 중 |
| **같이 달린 라이더** | 최근 30일 안 같은 Public Trail에서 실제로 달린 시간이 5분 이상 겹친 미연결 라이더의 발견 목록 | 일시정지와 단순 접속은 동행 시간에서 제외한다 | 조회·집계 단위 및 표시 상한 결정 전 |
| **Trail 초대** (Trail Invite) | 연결된 라이더에게 **코스(Publication) 하나를 같이 달리자고 보내는 1회성 제안**. 일시는 선택. 수락하면 두 사람이 같은 Trail 번호로 합류하는 것이 목표 | Trail 자체가 아님 — Trail은 ▶ 때 자동 개설되므로 초대 대상은 코스다(이미 열린 Trail을 함께 지정하는 것은 선택). 사용자가 방을 만드는 것이 아님. 대화가 아님 | 신규 `trailInvite`(미구현) |
| **응원** (Kudos) | 연결된 라이더가 **완료한 Ride에 1회 남기는 인정 표시**. 글이 없다. 한국어 UI 표기는 「응원」(Chief 2026-12-03) | 스토리(시스템이 건네는 문장)가 아님. **사람이 보내는 응원**이며, 앱이 주행 중에 보여 주는 인터벌 사건별 응원·반환점 응원 연출과 다르다. 주행 중 동행에게 실시간으로 보내고 사라지는 **엄지척**(`rtdbThumbsUp.ts`)과도 다르다 — 응원은 주행이 끝난 뒤 기록에 남는다 — 문서·코드에서 둘을 가를 때는 「응원(Kudos)」과 「주행 응원 연출」로 쓴다. 순위·점수가 아님 | 신규 코드 식별자 `kudos`, ID `(rideId, 보낸 uid)` |
| **차단** (Block) | 상대와의 초대·연결 요청·응원·알림을 **양방향으로 막는 것**. 상대에게 알리지 않는다 | 계정 정지·신고 처리 결과가 아님. **Trail 안의 표시는 막지 않는다** — 같은 Trail이면 동행 점·관전 점·닉네임은 그대로 보이고 엄지척도 차단과 무관하다(Chief 2026-12-03, A안) | 신규 `userBlock`(미구현). Trail 구독 경로는 건드리지 않는다 |
| **신고** (Report) | 부적절한 프로필(닉네임)·초대 문구를 운영자에게 알리는 것 | 차단이 아님(신고해도 자동 차단되지 않는다) | 신규 `report`(미구현) |
| **알림함** (Inbox) | 연결 요청·수락, Trail 초대·수락, 응원을 앱 안에서 모아 보는 곳 | 실시간 채팅 메시지와 구분한다 | 신규 설계 검토 중 |
| **Open Chat** | 회원이 열 수 있고 참여자가 있는 동안 유지하는 실시간 공개 대화. Public Trail과 공개 채팅 링크는 해당 방으로 연결되는 경로다. Offline은 읽기 전용 관전이며 발신·방 유지·방장 승계 권한이 없다 | Trail 자체 및 동행 모션과 구분한다 | 로컬 앱 구현 |
| **Private Chat** | 연결된 라이더가 초대를 수락해 여는 1:1 실시간 대화 | 함께 참여하는 동안 발신하고 방이 살아 있으면 새 초대를 수락해 다시 참여한다 | 로컬 앱 구현 기본값 |

---

## 3. 금지·지양 용어

| 쓰지 않음 | 대신 쓸 말 | 적용 범위 | 근거 |
|-----------|------------|-----------|------|
| Room·방, Lobby·로비 | **Trail**, **Trailhead** | UI·문서·구어 | [260517 §5](260517-제품-용어-Trailhead-Trail.md) |
| Party, Arena, Match | Trail | UI | [260517 §5.2](260517-제품-용어-Trailhead-Trail.md) |
| Session (사용자 노출 라벨) | 이 Trail·Trail 3 (Session은 코드 내부만) | UI·HUD | [260517 §5.2](260517-제품-용어-Trailhead-Trail.md) |
| 비로그인 (사용자) | **인증 전·세션 없음**(기능 불가) / **Guest**(익명 인증 완료) | 전 레이어 | [tier 정책 §1.2](260519-사용자-tier-및-진입-정책.md) |
| `course`·`courseId` (신규 코드) | `route`·`publication` 계열 | 코드·데이터 | Phase 7 퇴역 — [체크리스트](../../archive/260616-Phase7-Firestore-필드-terminology-체크리스트.md) |
| z16·z20·블록·타일·셀·청크 | **내 도로망**·**새 도로 +N km** | UI | [Conquest §6](../architecture/260703-Conquest-정복-레이어-설계.md) |
| 세계 확장권·세계 조작 (토큰 카피) | 운동 보상 / 경로 계산 쿼터 | UI 카피 | [Token 경제 §3.1](260518-Route-Token-경제-설계.md) |
| 「Trail 구독」 (사용자 노출) | 관전·동행 표시는 화면 이름으로(「관전」·「동행」). UI의 「구독」은 **유료 플랜 구독**에만 | UI | §2.3 Trail 구독 |
| 친구·팔로우·팔로워 | **연결된 라이더**·**연결 요청** | UI·문서·신규 코드 | §2.7 |
| DM·메시지·채팅 (R1) | **Trail 초대**·**알림함** (대화는 R2 💭) | UI·문서 | §2.7 |
| 방 초대·초대 방 | **Trail 초대** | UI·문서 | §2.7, Room 금지와 같은 이유 |

---

## 4. 미결 용어 ⚠️

결정되지 않은 표기 — 확정 시 본 문서를 먼저 고치고 [결정 로그](../../260707-RTW-결정-로그.md)에 남긴다([지침 §6.1](../../260509-BOXCYCLE-문서-생성-및-수정-지침.md)).

| 항목 | 현황 |
|------|------|
| 「새 영토 +N」 카피 | v1 타일 시절 언어가 주행 요약 등에 잔존 ↔ v2 자산 언어는 도로(내 도로망·신규 km). 통일 여부·시점 미결 — [상태보드 §3.2](../../260707-RTW-기능-인벤토리-상태보드.md) |
| Journey(여정) 표면명 | SavedRoute 장기 프로젝트의 사용자 명칭 후보(§2.2) — UI 네이밍 미확정 |
| 코스(한국어)의 장기 지위 | Publication의 제품 표기로 유지 vs 경로(Route)로 통일 — 현행은 유지 |

---

## 5. 개정 이력

| 날짜 | 내용 |
|------|------|
| 2026-12-03 | §2.3 **관전자**·**Trail 구독** 등재(Chief) — 관전자는 주행하지 않고 보는 사람(정원·동행 수 제외), Trail 구독은 받는 쪽 실시간 연결의 내부 용어로 유료 플랜 「구독」과 구분. §2.7 **라이더 소통** 신설(Chief, 계획 v3) — 연결된 라이더·Trail 초대·Kudos·차단·신고·알림함·대화(💭 R2). §3 금지어 4행, §4 미결 추가 없음. 같은 날 Chief 확정: Kudos 한국어 표기 「응원」(주행 응원 연출·엄지척과 구분), 차단은 소통만 막고 Trail 동행·관전 표시와 엄지척은 유지(A안). 연결 자격은 같은 Trail 5분 이상 겹친 주행·최근 30일·닉네임 검색 없음. 근거: [라이더 소통 묶음](../../ops/20261203-rider-social/README.md) |
| 2026-10-08 | §2.3 **페이서** 등재(Chief, 「더미 라이더」 대신 「페이서」) — 혼자 주행 시 곁에 붙는 로컬 가상 라이더, 동행과 구분. 근거: [ops 20261008-pacer-riders](../../ops/20261008-pacer-riders/01-plan.md) |
| 2026-10-07 | §2.3 **스토리** 등재(Chief, 「Narrative」 대신 「스토리」) — 주행 기록을 사람의 말로 건네는 표현 층. 근거: [주행 스토리 원칙](261007-RTW-주행-스토리-원칙.md) |
| 2026-09-23 | §2.2 **Ready Ride** 등재 — 사용자 노출 명칭으로 확정(Chief). 새 데이터 모델이 아니라 **자동 생성된 Route**이며, 목록에서 고르는 「추천 코스」·고정 3경로인 「입문 코스」와 구분한다. 근거: [결정 로그 09-23](../../260707-RTW-결정-로그.md) · [Local First 실행계획](../../archive/260923-RTW-Local-First-Ride-실행계획.md) |
| 2026-09-03 | §2.3 **동행** 등재 — 같은 Trail 만 동행. 같은 경로·다른 Trail 은 동행이 아님. 인원수 진실은 Trail 실시간 구독([4D](../../ops/route-relay/260903-동행-Trail단일진실-이탈반영-4D-작업지시서.md)) |
| 2026-07-17 | §2.3에 **주행경로 전체거리**·**주행경로 누적거리** 등재 — HUD 거리 셀 「진행 / 전체」 병기 도입에 맞춰 두 거리 개념(마일리지와도) 구분 명문화 |
| 2026-07-14 | 최초 작성 — 흩어져 있던 용어 정의를 단일 문서로 통합(자문 4층 구조 제안 수용). [260517](260517-제품-용어-Trailhead-Trail.md)의 온톨로지 역할 이관, 레이어 스코프·AI 해석 규칙 명시 |

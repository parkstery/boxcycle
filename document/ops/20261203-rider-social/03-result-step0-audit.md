# 라이더 소통 Step 0 감사 결과

## 1. 요약

- 기존 Ride는 Trail ID와 종료 시각을 저장하지만 시작 시각은 `null`이고 일시정지 시간대와 당시 계정 유형이 없다. **과거 기록만으로 연결 자격을 부여할 수 없다.** 서버가 확인한 주행 구간을 앞으로 기록하고 자격 검증에 쓰는 안을 권한다.
- 이미 열린 Trail은 기존 합류·좌석 흐름을 재사용한다. 아직 열리지 않았다면 같은 초대에서 양쪽이 공통 Trail을 선택할 수 있게 하고, 만석이면 기존 같은 코스 선택 창을 사용한다.
- 라이더 소통은 별도 Firestore 경로에서 처리하며 주행 중 소통 구독은 **0건**으로 유지한다. 앱 안 알림함으로 R1 범위가 성립한다.
- 계획의 manifest 부재 서술은 정정이 필요하다. 저장소에는 manifest가 있고 푸시 등록은 확인되지 않았다. 아래 정책·설계 선택은 Chief 결정 뒤 적용한다.

## 2. 항목별 감사 (16개)

아래 근거는 `C:\20.HDev\boxcycle`의 로컬 소스에 대한 정적 확인이다. 제안의 운영 적용 여부나 효과는 검증 대상이다.

| # | 항목 | 결과 및 확인 방법 |
|---:|---|---|
| 1 | 인증·Guest | Firestore는 일부 회원 전용 조건에서 `request.auth.token.firebase.sign_in_provider`를, 라이브 데이터 무결성에서는 `isAnonymous` 일치를 검사한다. Google 연결 성공 경로는 현재 사용자를 링크하므로 UID를 유지한다. 기존 계정으로 로그인하는 대체 경로는 별도 UID가 될 수 있으며 이력 이전을 전제하지 않는다. 호출·분기 확인. [firestore.rules:121](/C:/20.HDev/boxcycle/firestore.rules:121) [apps/web/src/hooks/useAppAuth.ts:424](/C:/20.HDev/boxcycle/apps/web/src/hooks/useAppAuth.ts:424) [apps/web/src/lib/identity/guestGoogleLink.ts:22](/C:/20.HDev/boxcycle/apps/web/src/lib/identity/guestGoogleLink.ts:22) |
| 2 | Firestore 구조·이름 | Rules의 최상위와 하위 match를 열었다. `users`, `userPrivate`, `nicknames`, `livePresence`, `openTrailListings`, `trails`(members/livePublicationRides/trailSpectatorSnapshots), 레거시 `rooms`, `rides`, `savedRoutes`, `config`, `publicRouteRequests`, `routePublications`, `publicationListings`, `catalogSnapshots`, `publicationSessions`, `appMeta`, `routeActivity`, `publicationPresence`, `routeElevations`, `worldActivity`, `conquest`, `pioneerChunks`, `routeTokenLedger`, `billingProcessedEvents`, `guestLifecycle`, `guestLifecycleRuns`가 있다. 서버 관리 경로 예는 `activeRides`와 Trail 좌석이다. 신규 이름은 camelCase와 Publication 용어를 따른다. 이 목록은 로컬 Rules·서버 경로이며 운영 목록은 §13 참조. [firestore.rules:267](/C:/20.HDev/boxcycle/firestore.rules:267) [firestore.rules:368](/C:/20.HDev/boxcycle/firestore.rules:368) [firestore.rules:599](/C:/20.HDev/boxcycle/firestore.rules:599) [firestore.rules:676](/C:/20.HDev/boxcycle/firestore.rules:676) [functions/src/activeRide.ts:57](/C:/20.HDev/boxcycle/functions/src/activeRide.ts:57) |
| 3 | Firestore Rules | 파일 상단 인증·자기 소유·쓰기 가능 helper를 확인했다. `rides`는 본인만 조회하고 활성 리스로 생성 권한을 확인하지만, 작성한 `trailId`와 리스의 `trailId` 일치는 이 create 규칙에서 검증하지 않는다. 신규 소통 match는 최상위에서 분리하고 §5 정책을 적용한다. [firestore.rules:5](/C:/20.HDev/boxcycle/firestore.rules:5) [firestore.rules:26](/C:/20.HDev/boxcycle/firestore.rules:26) [firestore.rules:469](/C:/20.HDev/boxcycle/firestore.rules:469) [firestore.rules:482](/C:/20.HDev/boxcycle/firestore.rules:482) |
| 4 | RTDB | 모션·엄지척 Rules와 추가 RTDB 연결 설정을 열었다. 유럽 인스턴스가 별도이며 R1은 RTDB 경로 추가·변경 없이 설계할 수 있다. [database.rules.json:15](/C:/20.HDev/boxcycle/database.rules.json:15) [functions/src/rtdbInstances.ts:16](/C:/20.HDev/boxcycle/functions/src/rtdbInstances.ts:16) [firebase.json:6](/C:/20.HDev/boxcycle/firebase.json:6) |
| 5 | Functions | Node 24, Firebase Functions v7, 서울 리전, v2 HTTP·Firestore 트리거 및 export 관례를 확인했다. 실행되는 `onCall`/`httpsCallable` 사례는 검색 범위에서 찾지 못했다. `onCall` 배포의 OPTIONS 403 이력이 있어 §6에서 검증과 대안을 제안한다. 콜드스타트 실측 없음. [functions/package.json:5](/C:/20.HDev/boxcycle/functions/package.json:5) [functions/package.json:51](/C:/20.HDev/boxcycle/functions/package.json:51) [functions/src/region.ts:13](/C:/20.HDev/boxcycle/functions/src/region.ts:13) [functions/src/index.ts:127](/C:/20.HDev/boxcycle/functions/src/index.ts:127) [functions/src/index.ts:530](/C:/20.HDev/boxcycle/functions/src/index.ts:530) |
| 6 | 푸시·PWA | **manifest가 있다.** HTML 연결과 실제 파일 확인. 서비스 워커 등록·FCM 구현은 §13 검색 범위에서 찾지 못했다. 다른 앱이나 닫힌 화면에 전달하지 않아도 R1은 성립한다. [apps/web/index.html:7](/C:/20.HDev/boxcycle/apps/web/index.html:7) [apps/web/public/manifest.webmanifest:1](/C:/20.HDev/boxcycle/apps/web/public/manifest.webmanifest:1) |
| 7 | 플랫폼 알림 도달 | 아래 R3 표의 플랫폼 문서를 확인했다. 이 앱의 기기별 실제 전달은 시험하지 않았다. |
| 8 | 프로필·공개 정보 | `users`는 인증 사용자에게 공개된다. 닉네임 예약 규칙과 지정 국가 필드를 확인했다. 소통 카드는 **닉네임**만 기본 사용하고 국가 추가는 필요 시 결정한다. Google 실명이 섞일 수 있는 `displayName`, 이메일·사진 URL·ID 토큰·위치를 넣지 않는다. 공개 PII 차단과 과거 제거 도구를 대조했다. [firestore.rules:86](/C:/20.HDev/boxcycle/firestore.rules:86) [firestore.rules:117](/C:/20.HDev/boxcycle/firestore.rules:117) [firestore.rules:164](/C:/20.HDev/boxcycle/firestore.rules:164) [firestore.rules:267](/C:/20.HDev/boxcycle/firestore.rules:267) [apps/web/src/lib/identity/repo/firestoreUser.ts:86](/C:/20.HDev/boxcycle/apps/web/src/lib/identity/repo/firestoreUser.ts:86) [functions/src/cliStripPublicPii.ts:1](/C:/20.HDev/boxcycle/functions/src/cliStripPublicPii.ts:1) |
| 9 | 차단·신고·연령 | R1용 차단·신고 컬렉션·연령 입구를 §13 범위에서 찾지 못했다. 기존 닉네임 검증은 별개다. 신고 운영 큐와 소통 동의/연령 판정을 §8에 제안한다. [apps/web/src/components/auth/SignUpNicknameCard.tsx:1](/C:/20.HDev/boxcycle/apps/web/src/components/auth/SignUpNicknameCard.tsx:1) [apps/web/src/lib/identity/nickname.ts:1](/C:/20.HDev/boxcycle/apps/web/src/lib/identity/nickname.ts:1) [firestore.rules:86](/C:/20.HDev/boxcycle/firestore.rules:86) |
| 10 | 연결 자격 | `startedAt: null`, `endedAt`와 누적 시간, Trail ID가 저장된다. 기존 필드로 실제 동시간대를 복원할 수 없으며 §4의 서버 증빙이 필요하다. URL은 선택 상태이고 합류 증빙이 아니다. 페이서를 판정에 쓰지 않는다. [apps/web/src/lib/ride/repo/firestoreRides.ts:44](/C:/20.HDev/boxcycle/apps/web/src/lib/ride/repo/firestoreRides.ts:44) [apps/web/src/lib/ride/repo/firestoreRides.ts:156](/C:/20.HDev/boxcycle/apps/web/src/lib/ride/repo/firestoreRides.ts:156) [apps/web/src/lib/trail/trailUrl.ts:7](/C:/20.HDev/boxcycle/apps/web/src/lib/trail/trailUrl.ts:7) [firestore.indexes.json:3](/C:/20.HDev/boxcycle/firestore.indexes.json:3) |
| 11 | 도메인 | 순수 도메인과 `repo/` 관례 및 dep-layer 게이트를 확인했다. 현 baseline 0 위반·0 순환을 읽기 전용 검사에서도 확인했다. 신규 규칙 초안과 지문 처리 방법은 §3에 있다. [apps/web/dep-layers.json:2](/C:/20.HDev/boxcycle/apps/web/dep-layers.json:2) [apps/web/dep-layers.baseline.json:1](/C:/20.HDev/boxcycle/apps/web/dep-layers.baseline.json:1) [scripts/check-dep-direction.mjs:444](/C:/20.HDev/boxcycle/scripts/check-dep-direction.mjs:444) |
| 12 | 화면·문자열 | 앱 전체 i18n 진입점은 §13 범위에서 찾지 못했다. Trailhead 메뉴는 알림함·연결된 라이더, 결과 시트는 실제로 함께 탄 상대에게 연결 요청, 코스 상세는 연결된 라이더 대상 초대 후보. 소통 문구·문구 ID는 `lib/social/socialStrings.ts`에 모으고 시안 승인 후 연결한다. [apps/web/src/components/MenuPanel.tsx:1](/C:/20.HDev/boxcycle/apps/web/src/components/MenuPanel.tsx:1) [apps/web/src/components/ride/RideSummarySheet.tsx:1](/C:/20.HDev/boxcycle/apps/web/src/components/ride/RideSummarySheet.tsx:1) [apps/web/src/App.tsx:1430](/C:/20.HDev/boxcycle/apps/web/src/App.tsx:1430) |
| 13 | 시험 | Auth·Firestore·RTDB·Functions 에뮬레이터 설정, Rules·Functions 에뮬레이터 예제, 빠른 시험 그룹 등록 방식을 확인했다. §11에 후속 명령을 적었다. [firebase.json:39](/C:/20.HDev/boxcycle/firebase.json:39) [apps/web/package.json:14](/C:/20.HDev/boxcycle/apps/web/package.json:14) [apps/web/scripts/test-quick.mjs:27](/C:/20.HDev/boxcycle/apps/web/scripts/test-quick.mjs:27) [functions/package.json:11](/C:/20.HDev/boxcycle/functions/package.json:11) [functions/package.json:44](/C:/20.HDev/boxcycle/functions/package.json:44) |
| 14 | 비용 | 기존 동행/관전 Read와 겨냥할 비용을 §9에서 비교했다. Mapbox 서버 fetch 경로는 있으나 청구 요청별 집계는 확인되지 않았다. SDK 텔레메트리 비활성화는 사용량 계측과 별개다. [functions/src/index.ts:227](/C:/20.HDev/boxcycle/functions/src/index.ts:227) [functions/src/index.ts:352](/C:/20.HDev/boxcycle/functions/src/index.ts:352) [apps/web/src/lib/map/disableMapboxTelemetry.ts:10](/C:/20.HDev/boxcycle/apps/web/src/lib/map/disableMapboxTelemetry.ts:10) [document/reference/operations/261202-Firebase-비용-분석-Cloud-Scheduler와-스케줄-필수성.md:121](/C:/20.HDev/boxcycle/document/reference/operations/261202-Firebase-비용-분석-Cloud-Scheduler와-스케줄-필수성.md:121) |
| 15 | 문서 위치 | 감사와 승인 이력은 이 ops 묶음·HANDOFF, 승인된 설계는 `document/reference/architecture/261203-RTW-라이더-소통-R1-설계.md`를 제안한다. 확정 용어와 결정은 Ontology·결정 로그, 출시 상태는 상태보드에 등록하는 기존 규칙을 확인했다. [document/reference/operations/261027-RTW-에이전트-상세-작업-규칙.md:24](/C:/20.HDev/boxcycle/document/reference/operations/261027-RTW-에이전트-상세-작업-규칙.md:24) [document/reference/product/260714-RTW-Ontology.md:161](/C:/20.HDev/boxcycle/document/reference/product/260714-RTW-Ontology.md:161) [document/260707-RTW-결정-로그.md:3](/C:/20.HDev/boxcycle/document/260707-RTW-결정-로그.md:3) [document/260707-RTW-기능-인벤토리-상태보드.md:1](/C:/20.HDev/boxcycle/document/260707-RTW-기능-인벤토리-상태보드.md:1) |
| 16 | Trail 합류 | 90초 리스로 40좌석을 서버 트랜잭션에서 제한한다. 선택·URL 변경, 시작 시 자동 개설, 만석 버튼을 정적으로 추적했다. 초대→동일 Trail 연결은 §10에 제안했다. [functions/src/activeRide.ts:10](/C:/20.HDev/boxcycle/functions/src/activeRide.ts:10) [apps/web/src/App.tsx:1430](/C:/20.HDev/boxcycle/apps/web/src/App.tsx:1430) [apps/web/src/App.tsx:1653](/C:/20.HDev/boxcycle/apps/web/src/App.tsx:1653) [apps/web/src/App.tsx:3848](/C:/20.HDev/boxcycle/apps/web/src/App.tsx:3848) |

| R3 플랫폼 | 도달 조건 |
|---|---|
| Android Chrome | HTTPS 환경에서 서비스 워커·푸시 등록과 사용자 알림 권한 필요. 브라우저·OS 차단 상태에 따라 도달이 달라진다. [Chrome Android](https://developer.chrome.com/blog/notifying-you-of-changes-to-notifications) |
| 데스크톱 Chrome | HTTPS, 서비스 워커·푸시 등록과 권한이 있는 경우 페이지가 열려 있지 않아도 처리할 수 있다. 브라우저 완전 종료·OS 알림 설정은 별도 실기기 확인. [Chrome Web Push 동작](https://developer.chrome.com/docs/capabilities/web-apis/badging-api) |
| iOS/iPadOS | 16.4 이상 홈 화면에 추가한 웹 앱에서 사용자 동작으로 권한 요청. 서비스 워커·푸시 등록 필요. [WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) |

## 3. 현재 구조와 R1의 차이 (중점 6.6)

현재 앱에는 라이브 Trail 전송과 그 수명주기가 있다. R1에는 두 사람의 비동기 상태, 서버 발신 자격 증빙, 각 사용자 알림함, 신고 운영이 추가된다. 합류는 앱 조립부가 기존 Trail 기능을 호출한다. 정책·상태 전이·입출력 타입은 `apps/web/src/lib/social/`, 서버 호출·Firestore 조회는 `social/repo/`에 둔다. Functions는 `functions/src/social/`에 도메인 검증·집행을 두고 기존 export 패턴과 `REGION`을 따른다. [apps/web/src/App.tsx:1430](/C:/20.HDev/boxcycle/apps/web/src/App.tsx:1430) [apps/web/dep-layers.json:2](/C:/20.HDev/boxcycle/apps/web/dep-layers.json:2) [functions/src/index.ts:530](/C:/20.HDev/boxcycle/functions/src/index.ts:530) [functions/src/region.ts:13](/C:/20.HDev/boxcycle/functions/src/region.ts:13)

게이트 초안은 `assign.social = ["social/"]` 같은 기존 **폴더 접두사 규칙**으로 새 파일을 지정하고 `domains.social.mayImport = ["terms"]`로 시작한다. 필요한 기존 도메인 조회는 앱 조립에서 받는다. 실제 타입 의존이 생길 때만 기존 공개 leaf를 검토하며 기존 도메인에서 social 방향은 허용하지 않는다. 위반·순환 기준값은 계속 **0 / 0**, 선언으로 인한 규칙 지문 변경만 Step 1 승인 내역과 함께 재고정할 후보이다. 현행 assign 형식과 게이트 동작을 대조했다. [apps/web/dep-layers.json:2](/C:/20.HDev/boxcycle/apps/web/dep-layers.json:2) [scripts/check-dep-direction.mjs:44](/C:/20.HDev/boxcycle/scripts/check-dep-direction.mjs:44) [scripts/check-dep-direction.mjs:471](/C:/20.HDev/boxcycle/scripts/check-dep-direction.mjs:471) [apps/web/dep-layers.baseline.json:1](/C:/20.HDev/boxcycle/apps/web/dep-layers.baseline.json:1)

## 4. 권장 데이터 모델과 판정 (중점 6.1)

| 경로 | ID·주요 필드·조회 |
|---|---|
| `socialRideEvidence/{rideId}` | 서버 전용. `uid, trailId, trailGeneration, startedAt, endedAt, runningIntervals, wasGuest, expiresAt` 및 완료 확인. `trailGeneration`은 최초 서버 `createdAt` 또는 immutable 세대 키. 색인 `uid ASC, endedAt DESC`와 `uid ASC, trailGeneration ASC, endedAt DESC`. 복합 필터 실측은 에뮬레이터 후 운영 승인 범위에서 확인. |
| `socialConnections/{pairId}` | 정렬한 2 UID를 길이 구분해 인코딩하거나 해시한 키. 단순 밑줄 결합 충돌 방지. `participantUids, requesterUid, recipientUid, status, updatedAt`; 목록 `participantUids ARRAY_CONTAINS, status ASC, updatedAt DESC`. 교차 요청은 같은 문서에서 수락 대기 처리. |
| `trailInvites/{inviteId}`, `socialInvitePairs/{pairId}` | 발신 UID와 요청 UUID를 결합한 멱등 키. `participantUids, senderUid, recipientUid, publicationId, preferredTrailId?, preferredTrailGeneration?, acceptedTrailId?, scheduledAt?, templateId?, status, createdAt, updatedAt, expiresAt`. 쌍 잠금은 활성 invite ID와 재발송 가능 시각을 저장. 초대에 필요한 복합 쿼리는 참석자·상태·갱신순 목록을 추가할 때만 등록. |
| `kudos/{kudosId}` | `rideId`와 발신 UID 정규화 해시. `rideId, senderUid, recipientUid, createdAt`. 완료 Ride 소유자와 현재 연결 확인, 차단 확인 후 생성. |
| `userBlocks/{pairId}` | 양방향 소통 차단을 한 쌍 문서로 관리. `participantUids, blockedByUids, updatedAt`. 내 차단 목록은 `blockedByUids`로 제한해 callable에서 투영. 상대의 차단 플래그는 비공개. |
| `socialReports/{reportId}` | 발신 UID+요청 UUID 해시. `reporterUid, subjectUid, subjectType, subjectId, reasonCode, limitedSnapshot, createdAt, moderationStatus, expiresAt`. 운영 큐는 `moderationStatus ASC, createdAt ASC`; 신고자 투영·정리용 단일 필드 조회. |
| `socialSettings/{uid}`, `socialInbox/{uid}/items/{eventId}` | 설정은 수신·표시 토글과 업데이트 시각. 항목은 `type, actorUid, subjectId, createdAt, readAt, expiresAt`. `createdAt DESC`로 커서 페이지, 정확한 미읽음 집계가 필요할 때만 `readAt ASC, createdAt DESC` 검토. 메타 `socialInbox/{uid}`는 `unreadCount, updatedAt`와 삭제/차단 정합성 유지. |
| `socialRateLimits/{uidActionWindow}`, `socialOutbox/{eventId}` | 서버 전용. 계정·작업별 제한, 고정 만료 시각, 원본 이벤트·버전·투영 처리 시각. 참여자 인덱싱은 계정 정리에 이용. |

**현행 자료의 문제와 수정안.** 실제 쓰기 함수는 `trailId`와 `endedAt`, 누적 `elapsedSec`, 완료 상태, 공간상 시작·끝 지점을 저장한다. 시간상의 `startedAt`은 `null`, 일시정지 시간대·타임라인·주행 당시 Guest·공개 범위는 표준 Ride 필드가 아니다. 종료 시각은 클라이언트에서 오고 활성 리스는 권한 장치이며, 취득 시점은 카운트다운 이전일 수 있다. `endedAt - elapsedSec`, `createdAt`, 화면상의 번호를 증거로 쓰면 잘못 승인될 수 있다. 소유자 비공개 Ride와 Publication 가시성은 별도다. [apps/web/src/lib/ride/repo/firestoreRides.ts:44](/C:/20.HDev/boxcycle/apps/web/src/lib/ride/repo/firestoreRides.ts:44) [apps/web/src/lib/ride/repo/firestoreRides.ts:124](/C:/20.HDev/boxcycle/apps/web/src/lib/ride/repo/firestoreRides.ts:124) [apps/web/src/lib/ride/repo/firestoreRides.ts:156](/C:/20.HDev/boxcycle/apps/web/src/lib/ride/repo/firestoreRides.ts:156) [firestore.rules:469](/C:/20.HDev/boxcycle/firestore.rules:469) [firestore.rules:599](/C:/20.HDev/boxcycle/firestore.rules:599) [apps/web/src/App.tsx:1653](/C:/20.HDev/boxcycle/apps/web/src/App.tsx:1653)

**서버 증빙.** Step 1 승인 후 설계해야 할 선행 사항이다. 서버가 인증·리스·Trail 세대를 검증하고 실제 `running` 구간만 서버 관측 시각으로 누적한다. 카운트다운과 일시정지는 제외한다. 기존 리스 갱신의 상태 신호를 재사용할 수 있는지 검토하되, 통신 공백과 유효기간을 넘어 시간을 추정하지 않는다. 완료 시 Ride 소유·서버 리스 식별자·보존 정책을 검사해 증빙을 멱등 확정하고, 실패 시 Ride 결과 저장과 분리하여 자격만 보류한다. 조작된 상태 입력에 대한 검증은 서버 검증이라는 것과 실제 센서 운동 입증을 구별해 설계한다. `default`/null, 폐기된 Ride, 시각 누락, Guest 당시 유형 불명은 기본 제외를 권한다. 폐기 임계값과 인터벌 예외는 기존 정책을 재사용하고 연결의 5분은 별도 문턱이다. 같은 표시 번호는 같아도 동일 세대가 아니면 제외, 문서가 아카이브·삭제되어도 30일 내 서버 증빙은 사용한다. [functions/src/activeRide.ts:35](/C:/20.HDev/boxcycle/functions/src/activeRide.ts:35) [apps/web/src/hooks/useActiveRide.ts:69](/C:/20.HDev/boxcycle/apps/web/src/hooks/useActiveRide.ts:69) [functions/src/rideRecordPolicy.ts:21](/C:/20.HDev/boxcycle/functions/src/rideRecordPolicy.ts:21) [functions/src/trailInstanceLifecycle.ts:55](/C:/20.HDev/boxcycle/functions/src/trailInstanceLifecycle.ts:55) [apps/web/src/lib/trail/repo/firestoreTrailInstance.ts:62](/C:/20.HDev/boxcycle/apps/web/src/lib/trail/repo/firestoreTrailInstance.ts:62)

**조회와 읽기.** 고정된 두 UID만 평가한다. 각자의 `uid == X AND endedAt > now-30d ORDER BY endedAt DESC`(현재 `rides(userId, endedAt)`와 동일 형태)를 조회해 세대별로 교차 비교하거나, 내 종료 결과에서 세대를 받은 뒤 상대에게 `trailGeneration == G`를 추가한다. 기간은 서버 시각으로 자르고 같은 세대에서 `max(startA,startB,cutoff)`~`min(endA,endB)`의 실제 주행 교집합이 한 Ride 쌍에서 총 300초 이상인지 확인한다. 다수 Ride의 짧은 구간을 합산하지 않는 안이다. 정상 예는 증빙 3+3건 및 권한·제한·상태 조회를 포함해 약 10~12 read. 한 요청에서 내·상대 최대 20행씩 평가하고, 더 많은 결과를 발견하면 자격 없음 대신 서버 커서로 이어서 검사하거나 보류한다. 빈 쿼리 최소 읽기와 트랜잭션 재시도를 계측한다. `startedAt` 범위 조건까지 추가할 경우 별도의 색인과 다중 범위 색인 읽기 비용이 생길 수 있으므로 1차 안에서는 후처리한다. 기존 `rides(status, endedAt)`와 `rides(publicationId, status, endedAt)`는 Trail 세대 판정용이 아니다. [firestore.indexes.json:3](/C:/20.HDev/boxcycle/firestore.indexes.json:3) [Firestore 과금 방식](https://cloud.google.com/firestore/pricing)

**대안.** 종료 시 동행 쌍을 미리 만들면 요청 판정은 증빙 1 read까지 줄일 수 있다. 순차 이탈까지 포함한 40명 그룹의 최대 고유 쌍은 780개이고, 종료마다 후보 스캔·쓰기·멱등 처리와 삭제 정리가 생긴다. 비용 표는 증빙 생성과 요청 시 비교를 선택한다. 커서가 자주 발생하거나 연결 요청량이 주행 대비 커질 때 쌍 캐시를 다시 평가한다. [functions/src/activeRide.ts:11](/C:/20.HDev/boxcycle/functions/src/activeRide.ts:11) [document/ops/20261119-firestore-read-audit/10-multi-rider-relay-design.md:60](/C:/20.HDev/boxcycle/document/ops/20261119-firestore-read-audit/10-multi-rider-relay-design.md:60)

## 5. Security Rules 설계 (중점 6.3·6.4)

- 신규 match에서 미인증 거절. 회원 판정은 신뢰한 provider가 존재하고 `anonymous`가 아닌지 확인한다. `isAnonymous` 본문과 프로필 `tier`를 발신 권한의 근거로 사용하지 않는다. Guest에게는 기존 공개 정보와 소통 화면의 읽기 전용 안내만 제공하고, 개인 소통·신고·설정은 회원 본인 권한으로 가른다. 전환 중 토큰은 갱신하고 기존 계정 분기에서는 UID를 다시 확인한다. [firestore.rules:121](/C:/20.HDev/boxcycle/firestore.rules:121) [firestore.rules:161](/C:/20.HDev/boxcycle/firestore.rules:161) [apps/web/src/hooks/useAppAuth.ts:424](/C:/20.HDev/boxcycle/apps/web/src/hooks/useAppAuth.ts:424)
- 연결 목록은 `participantUids` 제약이 있는 쿼리만 허용하고 문서 읽기는 당사자만 허용한다. 이미 차단된 쌍 문서는 당사자에게 공통 비활성 상태만 제공한다. 받은 알림과 설정은 소유 UID만 조회한다. 초대는 수락·만료·원본 코스 접근권을 callable에서 재확인하고, 알림함에는 비공개 코스 상세를 복제하지 않는다. 리스 공개 접근권과 Publication 공개 상태는 별도로 확인한다. [firestore.rules:386](/C:/20.HDev/boxcycle/firestore.rules:386) [firestore.rules:599](/C:/20.HDev/boxcycle/firestore.rules:599)
- 클라이언트는 신규 컬렉션을 직접 쓰지 않는다. 상대 UID, 참여자, 상태, 시각, 카운터, 승인 정보를 바꾸는 권한은 전부 서버에 둔다. 신고 원본은 운영자만 읽고, 신고자에게는 본인 접수 내용만 callable로 돌려준다. 제출 상대 UID나 상태를 조작할 수 없고 `actorUid`는 토큰에서 도출한다. 반대쪽 차단자·신고자 정보는 투영하지 않는다. [functions/src/adminDashboard.ts:95](/C:/20.HDev/boxcycle/functions/src/adminDashboard.ts:95) [firestore.rules:482](/C:/20.HDev/boxcycle/firestore.rules:482)
- 차단은 쌍 문서를 연결 요청·수락, 초대 생성·수락·재합류, 응원, 알림 생성·필요 시 접근권 재확인에서 서버가 읽는다. 차단 시 하나의 전이로 새 발신과 대기 초대를 무효화하고, 기존 연결 표시를 비활성화하며 해당 알림을 삭제하거나 정합성을 맞춘다. 과거 알림 정리의 비동기 구간에서는 본문을 제한하고 원본 진입점에서 발신·수락을 즉시 차단한다. 외부 오류는 동일하게 처리한다. Firestore Rules 리스트에 쌍별 `get()`을 걸지 않는다.
- **변경 경계는 소통 경로이다.** RTDB motion·엄지척, Firestore `livePublicationRides`와 관전 요약의 Rules·쿼리·payload·구독 수를 유지한다. 같은 Trail의 동행·관전 점, 닉네임, 엄지척은 현재 자격에 따라 동작한다. [database.rules.json:15](/C:/20.HDev/boxcycle/database.rules.json:15) [firestore.rules:422](/C:/20.HDev/boxcycle/firestore.rules:422) [firestore.rules:457](/C:/20.HDev/boxcycle/firestore.rules:457) [apps/web/src/lib/ride/repo/rtdbThumbsUp.ts:26](/C:/20.HDev/boxcycle/apps/web/src/lib/ride/repo/rtdbThumbsUp.ts:26) [apps/web/src/lib/trail/repo/trailSpectatorSubscription.ts:110](/C:/20.HDev/boxcycle/apps/web/src/lib/trail/repo/trailSpectatorSubscription.ts:110)

## 6. Functions 설계와 빈도 제한 (중점 6.4·6.6)

| 제안 함수군 | 호출·기능 | 초기 제한 후보 |
|---|---|---|
| `requestConnection`, `respondConnection` | 회원 callable. 상대 확인, 쌍 상태, 자격, 차단, 멱등성 검증. 수락 전이에는 받는 사람 확인. | 발신 5회/일·쌍당 대기 1개. 응답 20회/일. |
| `createTrailInvite`, `respondTrailInvite`, `resolveTrailInviteJoin` | 연결·공개 범위·차단·기간 확인. 수락은 초대 상태만 변경하며 합류 호출에서 재검증. | 발신 10회/일·쌍당 대기 1개. 응답 30회/일, 합류 확인 20회/분. |
| `sendKudos`, `setUserBlock`, `submitSocialReport` | 응원은 완료 Ride와 연결 확인 및 1회 제약. 차단은 보안상 바로 반영. 신고는 제한된 유형·사유. | 응원 30회/일, 차단 상태 변경 30회/일, 신고 3회/일·같은 대상 1회/일. |
| `updateSocialSettings`, `markSocialInboxRead` | 본인 설정 및 서버 카운터 갱신. 같은 이벤트를 다시 읽어도 한 번만 감소. | 설정 20회/일, 읽음 묶음 30회/분·최대 20개씩. |
| `finalizeSocialRideEvidence` | 서버 검증으로 기존 주행 종료 경로 또는 별도 서버 호출에서 확정. 수명주기와 기존 리스 변경 범위는 §14 승인 대상. | Ride당 1건 멱등 처리. |
| `projectSocialInboxItem` | Firestore outbox 생성 트리거. 최신 상태·차단·설정·계정 유효성 재검사 후 ID 기준 항목 생성 및 카운터 갱신. | 내부 호출. 이벤트 재전달은 같은 항목 ID·영수증으로 중복 억제. |

서버 시각을 기준으로 UID·작업 단위 제한 문서를 트랜잭션으로 갱신한다. 기존 멱등 응답 재조회는 신규 발신을 소비시키지 않고, 입구의 폭주 제한은 별도로 적용한다. 안정적인 초대 키·쌍 잠금·알림 이벤트 ID를 쓰고 동시 승인·차단이 동일 쌍 상태에서 충돌하도록 검사한다. §3.1의 설정 확인과 신고 쓰기 정책을 적용하며 차단 상태·자격 실패 원인은 상대에게 세분화해 공개하지 않는다.

v2 callable에서는 `request.auth.token.firebase?.sign_in_provider`를 사용한다(v1 표기로 `context.auth.token`). 인증 후 삭제·Guest tombstone을 검증하고 트랜잭션에서도 쓰기 가능 조건을 확인한다. v2 callable의 인증/CORS 계약을 에뮬레이터에서 먼저 확인하고, 운영 승인 단계 전 시험 배포 환경에서 OPTIONS/401/403을 확인한다. 기존 invoker 문제가 재현되면 `onRequest` + 기존 토큰 검증·tombstone 패턴을 사용하고 provider를 보존하는 서버 helper를 둔다. cold start는 최소 인스턴스 0에서 p50/p95와 처리 자원부터 측정한다. [functions/src/index.ts:127](/C:/20.HDev/boxcycle/functions/src/index.ts:127) [functions/src/guestLifecycleHttp.ts:70](/C:/20.HDev/boxcycle/functions/src/guestLifecycleHttp.ts:70) [functions/src/accountDeletionHttp.ts:77](/C:/20.HDev/boxcycle/functions/src/accountDeletionHttp.ts:77) [functions/src/mileageOnRideCreated.ts:33](/C:/20.HDev/boxcycle/functions/src/mileageOnRideCreated.ts:33) [Firebase callable](https://firebase.google.com/docs/functions/callable)

## 7. 알림함과 구독 (중점 6.5)

연결 요청·수락, 초대·수락, 응원에 대해 원본 상태 전이와 outbox를 원자적으로 기록한다. 트리거는 자기 자신·차단·수신 거부·이미 종료된 사건을 검사한다. 이미 보낸 이벤트와 늦은 이벤트의 중복은 `eventId`와 원본 버전으로 처리하고, 권한이 사라진 항목은 삭제 또는 마스킹한다. 작성자가 아닌 받는 사람 읽음 시각만 서버에서 바꾸며 미읽음 수는 같은 트랜잭션에서 갱신한다. 수락·만료로 종결된 버튼 상태는 원본을 확인한다. 기본 보존 후보는 항목 30일, 증빙 30일 효력 및 최대 2일 처리 여유다. TTL 삭제가 카운터와 경합하므로 미읽음의 물리 삭제는 메타와 함께 원자 처리하거나 주기 재조정하고, TTL 적용 전 비용을 확인한다. [functions/src/mileageOnRideCreated.ts:33](/C:/20.HDev/boxcycle/functions/src/mileageOnRideCreated.ts:33) [document/ops/20261203-rider-social/01-plan-v3.md:138](/C:/20.HDev/boxcycle/document/ops/20261203-rider-social/01-plan-v3.md:138) [Firestore TTL 과금](https://cloud.google.com/firestore/pricing)

| 안 | 비용·동작 |
|---|---|
| **권장** · idle 앱 진입 1회 메타 읽기 + 알림함 열 때 첫 페이지 1회 | 회원 앱 진입 1 read, 열린 화면은 페이지 최대 20건과 수동 새로고침. 정확한 숫자가 없어도 되면 새 항목 표시만 유지할 수 있다. 캐시를 로그아웃/UID 변경에서 폐기한다. |
| 대안 · 알림함을 열었을 때만 Firestore listener 1개 | 첫 페이지 읽기 + 변경/재연결 읽기. 화면 닫기·언마운트·UID 변경·주행 진입에서 즉시 해지. 역방향 목록은 앱 진입의 단발 읽기와 동일하게 유지. |

**주행 중 0건**이 기본이다. 시작 준비부터 결과·idle 복귀까지 소통 listener와 미읽음 폴링을 가동하지 않는다. Trail 공유 허브·관전 요약은 §5 경계대로 유지한다. [apps/web/src/lib/trail/keyedSubscriptionHub.ts:1](/C:/20.HDev/boxcycle/apps/web/src/lib/trail/keyedSubscriptionHub.ts:1) [apps/web/src/lib/trail/repo/trailSpectatorSubscription.ts:110](/C:/20.HDev/boxcycle/apps/web/src/lib/trail/repo/trailSpectatorSubscription.ts:110) [document/ops/20261119-firestore-read-audit/10-multi-rider-relay-design.md:32](/C:/20.HDev/boxcycle/document/ops/20261119-firestore-read-audit/10-multi-rider-relay-design.md:32)

## 8. 남은 정책 권장안 (계획 v3 §3.2)

| 정책 | 제안·이유 |
|---|---|
| 최소 연령 | 만 16세를 **제품 정책 후보**로 두고 소통 최초 진입에서 필요한 최소 정보만 확인한다. 출생일 공개 저장은 피한다. 관할·법적 근거·검증 방식은 출시 승인 전에 확인한다. |
| 신고 처리 | 사유 코드로 접수 후 운영자 큐에서 72시간 이내 1차 검토 목표. 신고 3건은 서로 다른 회원·같은 증빙일 때 우선순위 표식으로 쓰고, 임시 노출 제한은 검토 결정으로 둬 신고 악용을 줄인다. |
| 삭제·보존 | 일반 소통·투영·알림·인증 증빙은 삭제 연동. 운영상 필요한 신고 최소 정보만 제한 접근으로 90일 보존 후보. 정확한 삭제·익명화 조건은 Chief 결정 사항. |
| 초대 만료 | 지정 시각이 지나면 미응답 초대 수락 불가, 미지정은 14일. 수락 후 합류 유효 기간은 별도로 둔다. 예시는 지정 시각 이후 2시간 또는 미지정 수락 뒤 24시간. |
| 거절 후 재초대 | 같은 상대에 7일 대기. 수신 설정과 제한을 함께 적용한다. |
| 차단 해제 후 | 기존 초대·연결·알림을 복구하지 않는다. 지금의 자격을 다시 확인한 새 요청으로 재연결한다. |
| Guest 전환 | 당시 Guest로 확정되거나 유형을 검증할 수 없는 과거 Ride는 연결 자격에서 제외하는 안. UID 연속성은 회원 자격의 소급 증거로 쓰지 않는다. |

정책 근거와 확인 경로. [document/ops/20261203-rider-social/01-plan-v3.md:108](/C:/20.HDev/boxcycle/document/ops/20261203-rider-social/01-plan-v3.md:108) [apps/web/src/components/auth/SignUpNicknameCard.tsx:1](/C:/20.HDev/boxcycle/apps/web/src/components/auth/SignUpNicknameCard.tsx:1) [functions/src/accountDeletionCore.ts:187](/C:/20.HDev/boxcycle/functions/src/accountDeletionCore.ts:187) [apps/web/src/hooks/useAppAuth.ts:424](/C:/20.HDev/boxcycle/apps/web/src/hooks/useAppAuth.ts:424)

## 9. 비용 (중점 6.7)

하루 DAU당 가정은 메타 0.8회×1R, 알림함 0.25회×8R, 연결 요청 0.05회×(12R/3W/1F), 초대·응원 0.15회×(6R/3W/1F), 응답 0.05회×(6R/3W/1F), 읽음 0.2회×(1R/1W), 알림 투영 0.2회×(4R/2W/1F), 비Guest 증빙 0.5회×(2R/1W/1F)다. 읽음 서버 호출 0.2회/DAU도 포함하므로 호출 합계 1.15회/DAU다. $0.03/10만 read, $0.09/10만 write, $0.40/100만 요청, 1달러 약 ₩1,343인 12-02 모형 단가를 사용한다. R은 읽기, W는 쓰기, F는 함수 실행이다. [document/reference/operations/261202-Firebase-비용-분석-Cloud-Scheduler와-스케줄-필수성.md:121](/C:/20.HDev/boxcycle/document/reference/operations/261202-Firebase-비용-분석-Cloud-Scheduler와-스케줄-필수성.md:121) [Firestore](https://cloud.google.com/firestore/pricing) · [Cloud Run 요청 기반 과금](https://cloud.google.com/run/pricing)

| DAU | 읽기/일 | 쓰기/일 | 함수/일 (30일) | 한도 전 30일 | 무료 한도를 전부 쓸 수 있을 때 |
|---:|---:|---:|---:|---:|---:|
| 100 | 660 | 185 | 115 (3,450) | 약 ₩149 | ₩0 |
| 1,000 | 6,600 | 1,850 | 1,150 (34,500) | 약 ₩1,487 | ₩0 |
| 10,000 | 66,000 | 18,500 | 11,500 (345,000) | 약 ₩14,875 | 약 ₩1,934 (16,000 read/일 초과) |

무료 Write 20,000/일, Read 50,000/일, 요청 200만/월은 프로젝트·과금 계정과 실행 환경의 기존 사용량을 고려해야 한다. 이미 넘었다면 추가분은 한도 전 금액에 가깝다. 표는 문서 작업·함수 요청만 비교한다. CPU/RAM, 저장·TTL, 데이터 전송·Eventarc, 인덱스 추가 과금, 충돌·재시도, 신고·차단 희소 작업과 주행 리스 상태 확인이 추가 쓰기를 일으키는 경우는 별도 측정 항목이다. 알림의 30일 저장·증빙 행 크기도 확인해야 한다.

기존 1,000 DAU 동행 백업 모형의 **66,667 read/일 대비 9.9%**, 총 **102,667 write/일 대비 1.8%**다. 관전 예시 **45,900 read/Trail·시간**과 비교하면 R1 1,000 DAU의 일일 6,600 read보다 크다. 해당 관전 수치는 50명 예시이며 현행 40석 상한에서 그대로 발생하는 운영값으로 쓰지 않는다. R1의 신규 Mapbox 호출은 설계상 **0건**이다. 실제 합류에서 기존 경로 로딩은 일어날 수 있고 지도 비용 대비 비율은 호출별 계측이 없어 산출할 수 없다. 수정안은 Mapbox HTTP fetch 앞에서 엔드포인트·캐시 적중/실패만 집계하고 위치·URL·토큰을 로그하지 않는 계측이다. [document/reference/operations/261202-Firebase-비용-분석-Cloud-Scheduler와-스케줄-필수성.md:152](/C:/20.HDev/boxcycle/document/reference/operations/261202-Firebase-비용-분석-Cloud-Scheduler와-스케줄-필수성.md:152) [document/ops/20261119-firestore-read-audit/10-multi-rider-relay-design.md:32](/C:/20.HDev/boxcycle/document/ops/20261119-firestore-read-audit/10-multi-rider-relay-design.md:32) [functions/src/index.ts:227](/C:/20.HDev/boxcycle/functions/src/index.ts:227) [functions/src/index.ts:352](/C:/20.HDev/boxcycle/functions/src/index.ts:352)

## 10. 기존 기능 영향과 수정안 (중점 6.2·6.4)

**열린 Trail.** 기존 `joinTrailAndCloseMenu`는 idle에서 메타·공개 범위·같은 Publication을 재확인한 뒤 URL·표시 번호·경로를 적용한다. 좌석은 ▶ 시 서버에 신청한다. 초대자의 현재 리스가 같은 공개 Publication을 가리키면 서버에서 Trail ID·세대를 다시 확인해 두 라이더가 같은 대상을 사용한다. 이미 수락했던 초대는 같은 해석을 돌려주되 매번 권한·상태를 검증하고, 수락은 좌석을 예약하지 않는다. 만석이면 기존 같은 코스 목록에서 다른 Trail 직접 선택 또는 새 개설을 제시하고 양쪽이 합류할 공통 대상을 갱신한다. 달리는 초대자를 강제 이동하지 않으므로 지금은 함께 탈 수 없을 수 있다. [apps/web/src/App.tsx:1430](/C:/20.HDev/boxcycle/apps/web/src/App.tsx:1430) [apps/web/src/App.tsx:1687](/C:/20.HDev/boxcycle/apps/web/src/App.tsx:1687) [apps/web/src/App.tsx:3848](/C:/20.HDev/boxcycle/apps/web/src/App.tsx:3848) [functions/src/activeRide.ts:20](/C:/20.HDev/boxcycle/functions/src/activeRide.ts:20) [functions/src/openTrailListingCore.ts:158](/C:/20.HDev/boxcycle/functions/src/openTrailListingCore.ts:158)

**아직 Trail이 없을 때.** 수락만 하면 Publication을 저장하고 합류 예정 상태를 보여 준다. 양쪽 중 먼저 ▶를 누를 때 초대 또는 공동 출발 의도를 기준으로 트랜잭션에서 공개 Trail 하나를 정하고 양쪽에 같은 ID·번호를 돌려준다. 기존 자동 개설을 재사용하되 동시 시작에 양쪽이 따로 `createTrailInstance`를 실행하는 경합을 피하려면 초대별 조건부 생성·공통 바인딩을 서버가 맡아야 한다. 리스 취득·카운트다운 계약을 그대로 적용한다. 닫힘/아카이브·만석으로 동일 Trail 합류가 실패하면 이를 명확히 안내하고 사용자가 공통 대상을 다시 선택한다. 공개/공유 권한이 없는 코스는 R1 초대 발신에서 우선 제한하는 안이다. [apps/web/src/App.tsx:1653](/C:/20.HDev/boxcycle/apps/web/src/App.tsx:1653) [apps/web/src/lib/trail/repo/firestoreTrailInstance.ts:62](/C:/20.HDev/boxcycle/apps/web/src/lib/trail/repo/firestoreTrailInstance.ts:62) [apps/web/src/hooks/useAppTrail.ts:9](/C:/20.HDev/boxcycle/apps/web/src/hooks/useAppTrail.ts:9) [apps/web/src/lib/trail/trailUrl.ts:7](/C:/20.HDev/boxcycle/apps/web/src/lib/trail/trailUrl.ts:7) [functions/src/trailInstanceLifecycle.ts:55](/C:/20.HDev/boxcycle/functions/src/trailInstanceLifecycle.ts:55)

**주행 표시.** 라이브 구독과 엄지척은 §5대로 유지한다. 소통 구독 없이 초대 여부는 idle 진입·알림함에서만 확인한다. 증빙 확정이 주행 저장이나 종료를 지연시키지 않는지 Step 6에서 주행 전체 흐름과 격리 회귀를 확인한다. [apps/web/src/App.tsx:1704](/C:/20.HDev/boxcycle/apps/web/src/App.tsx:1704) [apps/web/src/lib/ride/repo/rtdbThumbsUp.ts:26](/C:/20.HDev/boxcycle/apps/web/src/lib/ride/repo/rtdbThumbsUp.ts:26)

**계정 수명.** `deleteAccountData`에서 양쪽이 참조하는 연결·초대·응원·차단, 소통 설정·알림 (하위 컬렉션 포함), 증빙·outbox·제한 문서를 역색인 및 제한된 배치로 삭제한다. 신고는 §8 승인된 최소 보존 정책으로 별도 처리한다. 삭제 중 late trigger가 새 항목을 쓰지 않도록 삭제 표식·원본 상태를 읽고 재시도 안전하게 만든다. 공통 `deleteGuestUidFirestoreData` 및 Guest 집계/고아 UID 탐색에 관련 범위를 연결하되 Guest 발신을 막아 정상 상태의 청소 비용을 최소화한다. 전환·탈퇴·reset·CLI purge 경로를 함께 시험한다. [functions/src/accountDeletionCore.ts:187](/C:/20.HDev/boxcycle/functions/src/accountDeletionCore.ts:187) [functions/src/purgeGuestUsersCore.ts:226](/C:/20.HDev/boxcycle/functions/src/purgeGuestUsersCore.ts:226) [functions/src/purgeGuestUsersCore.ts:306](/C:/20.HDev/boxcycle/functions/src/purgeGuestUsersCore.ts:306) [functions/src/guestLifecycleAdmin.ts:375](/C:/20.HDev/boxcycle/functions/src/guestLifecycleAdmin.ts:375) [functions/src/guestLifecycleAdmin.ts:449](/C:/20.HDev/boxcycle/functions/src/guestLifecycleAdmin.ts:449)

## 11. 후속 구현·시험 후보

- 도메인·repo 후보 `C:/20.HDev/boxcycle/apps/web/src/lib/social/` [apps/web/dep-layers.json:2](/C:/20.HDev/boxcycle/apps/web/dep-layers.json:2) [scripts/check-dep-direction.mjs:42](/C:/20.HDev/boxcycle/scripts/check-dep-direction.mjs:42)
- 권한·색인·서버 후보 [firestore.rules:267](/C:/20.HDev/boxcycle/firestore.rules:267) [firestore.indexes.json:3](/C:/20.HDev/boxcycle/firestore.indexes.json:3) `C:/20.HDev/boxcycle/functions/src/social/` [functions/src/index.ts:530](/C:/20.HDev/boxcycle/functions/src/index.ts:530) [functions/src/region.ts:13](/C:/20.HDev/boxcycle/functions/src/region.ts:13)
- 승인 뒤 증빙·합류·정리 연동 후보 [functions/src/activeRide.ts:35](/C:/20.HDev/boxcycle/functions/src/activeRide.ts:35) [apps/web/src/hooks/useActiveRide.ts:69](/C:/20.HDev/boxcycle/apps/web/src/hooks/useActiveRide.ts:69) [apps/web/src/App.tsx:1430](/C:/20.HDev/boxcycle/apps/web/src/App.tsx:1430) [functions/src/accountDeletionCore.ts:187](/C:/20.HDev/boxcycle/functions/src/accountDeletionCore.ts:187) [functions/src/purgeGuestUsersCore.ts:306](/C:/20.HDev/boxcycle/functions/src/purgeGuestUsersCore.ts:306) [functions/src/guestLifecycleAdmin.ts:449](/C:/20.HDev/boxcycle/functions/src/guestLifecycleAdmin.ts:449)
- 화면 시안 승인 뒤 [apps/web/src/components/MenuPanel.tsx:1](/C:/20.HDev/boxcycle/apps/web/src/components/MenuPanel.tsx:1) [apps/web/src/components/ride/RideSummarySheet.tsx:1](/C:/20.HDev/boxcycle/apps/web/src/components/ride/RideSummarySheet.tsx:1)
- 후속 시험 등록 위치 [apps/web/scripts/test-quick.mjs:27](/C:/20.HDev/boxcycle/apps/web/scripts/test-quick.mjs:27) [functions/package.json:11](/C:/20.HDev/boxcycle/functions/package.json:11) [apps/web/package.json:14](/C:/20.HDev/boxcycle/apps/web/package.json:14) [firebase.json:39](/C:/20.HDev/boxcycle/firebase.json:39)

예정 검증 명령이다. 빠른 시험에 social 그룹 등록 후 해당 그룹을 지정하고, Functions 시험 목록에 social core를 등록한다. Emulator Suite에는 격리 프로젝트를 쓰고, 상대/제3자/Guest·두 사람 동시 수락·40번째/41번째 좌석·차단 전후 동행 ·이벤트 재전달·Guest 링크 및 삭제를 계획 v3 §8과 대조한다.

```powershell
Set-Location "C:\20.HDev\boxcycle"; npm run test:quick -- social
npm --prefix "C:\20.HDev\boxcycle\functions" test
Set-Location "C:\20.HDev\boxcycle"; firebase emulators:exec --only auth,firestore,database,functions --project demo-boxcycle-social --config "C:\20.HDev\boxcycle\firebase.json" 'node --test "C:/20.HDev/boxcycle/functions/lib/social/social.emulator.test.js"'
Set-Location "C:\20.HDev\boxcycle"; node "C:\20.HDev\boxcycle\scripts\check-dep-direction.mjs" --check
```

마지막 구조 게이트만 Step 0에서 실행해 통과했다. 앱 실행, 제품 시험, 에뮬레이터는 정적 감사 범위라 미실행이다.

## 12. 주요 위험과 대응

| 위험 | 대응 |
|---|---|
| 기존 Ride로 자격을 잘못 부여 | 서버 관측 시간·Trail 세대가 있는 완료 증빙만 사용. 구기록은 보류. 5분·30일 경계와 일시정지·네트워크 공백 시험. [apps/web/src/lib/ride/repo/firestoreRides.ts:189](/C:/20.HDev/boxcycle/apps/web/src/lib/ride/repo/firestoreRides.ts:189) [functions/src/activeRide.ts:51](/C:/20.HDev/boxcycle/functions/src/activeRide.ts:51) |
| 초대 응답은 성공했지만 실제로 합류 실패 | 수락과 좌석 확보를 별도 상태로 표시. 재확인하고 만석 시 기존 같은 코스 선택. [apps/web/src/App.tsx:1430](/C:/20.HDev/boxcycle/apps/web/src/App.tsx:1430) [apps/web/src/App.tsx:3848](/C:/20.HDev/boxcycle/apps/web/src/App.tsx:3848) |
| 차단·신고의 간접 노출 | 쌍 상태 응답을 일반화하고 알림 투영이 상대의 차단 플래그나 신고를 복제하지 않도록 검증. [document/reference/product/260714-RTW-Ontology.md:170](/C:/20.HDev/boxcycle/document/reference/product/260714-RTW-Ontology.md:170) |
| 새 구독 또는 청구 급증 | 최초 단발 조회를 기본값으로 삼고 주행 중 활성 소통 구독 0건을 강제. 증빙 fan-out과 알림 재시도 비용을 계측. [document/ops/20261119-firestore-read-audit/10-multi-rider-relay-design.md:7](/C:/20.HDev/boxcycle/document/ops/20261119-firestore-read-audit/10-multi-rider-relay-design.md:7) |
| 삭제/트리거 경합 | 탈퇴 표식, 역색인 정리, 이벤트 중복 방지, 하위 문서 삭제와 신고 예외 보존 정책. [functions/src/accountDeletionCore.ts:187](/C:/20.HDev/boxcycle/functions/src/accountDeletionCore.ts:187) [functions/src/guestLifecycleAdmin.ts:449](/C:/20.HDev/boxcycle/functions/src/guestLifecycleAdmin.ts:449) |

## 13. 확인 불가 및 검색 범위

- 운영 Firestore 컬렉션 목록·예전 Ride 필드 분포·색인 배포 상태·실제 권한, 운영 RTDB·소통 사용량, 함수 cold start·배포 CORS, Mapbox 청구 건수는 미확인이다. 운영 데이터를 읽거나 쓰지 않았다. 운영 확인이 필요하다면 실제 Ride 본문/좌표 없이 최근 30일 필드 존재율 통계, 대상 인덱스 상태, 함수 요청 시각 집계만 범위로 제안하고 Chief 승인 후 조회한다. [document/ops/20261203-rider-social/02-task-step0-audit.md:34](/C:/20.HDev/boxcycle/document/ops/20261203-rider-social/02-task-step0-audit.md:34)
- 부재 판정 범위는 `apps/web/src`, `apps/web/public`, `apps/web/index.html`, 앱·함수 의존성 파일, `functions/src`, 로컬 Rules/색인이다. 검색한 기능 키는 `serviceWorker`, `firebase/messaging`, `web push`, `manifest`, `i18next`, `react-intl`, `dateOfBirth`, `birthDate`, `minimumAge`, `socialInbox`, `userBlocks`, `trailInvites`, `onCall`, `httpsCallable` 및 `blockedUsers`이다. 일반적인 `report`·Guest 접근 차단은 별도 기존 용례로 확인했다. 신규 R1 엔티티·웹 푸시 등록 부재는 이 범위에 한정한다. [apps/web/index.html:7](/C:/20.HDev/boxcycle/apps/web/index.html:7) [functions/src/index.ts:127](/C:/20.HDev/boxcycle/functions/src/index.ts:127) [firestore.rules:732](/C:/20.HDev/boxcycle/firestore.rules:732)
- 주행 기록의 실제 시작·정지 데이터와 Guest 당시 유형에 대한 운영 분포는 확인 불가다. 저장소 쓰기 기본 계약에는 증빙이 없어 신규 정책이 필요하다. [apps/web/src/lib/ride/repo/firestoreRides.ts:156](/C:/20.HDev/boxcycle/apps/web/src/lib/ride/repo/firestoreRides.ts:156)

## 14. Chief 결정 필요

1. **연결 자격 증빙**. 증빙 도입 이후의 완료 Ride만 쓸지, 실제 주행 구간 계산·네트워크 공백 기준·Guest였던 주행 제외·동일 세대 판정·30일 보존을 승인할지 결정한다. 이 선택이 Step 1 데이터 모델과 Step 2 구현을 좌우한다.
2. **Trail 합류**. 미개설 초대의 공동 개설 방식, 만석에서 양쪽 합류 대상을 바꾸는 동의, 수락 후 사용 기간, 공개 Publication만 허용하는 초기 범위를 결정한다.
3. **신고와 보호 정책**. 최소 연령·검증 방식, 검토 SLA·누적 처리, 90일 제한 보존, 7일 재초대 대기, 해제 시 새 요청 정책과 빈도 제한을 확정한다.
4. **운영 경계**. 알림함 단발 조회를 기본으로 승인하고, 필요한 경우에만 열린 화면 구독을 검토한다. 계획서의 manifest 항목과 실제 callable 배포 경로를 후속 문서에 정정한다. 신규 권한·색인·주행 리스 변경은 Step 1 이후 승인 범위에 둔다.

## 15. 수행·검증·커밋

Codex 직접 수행. MiniMax 위임 없이 로컬 파일 확인, 검색 및 읽기 전용 구조 게이트를 실행했다. 제품 코드·시험·설정·Rules·Functions의 Step 0 변경은 0건이다. Step 1은 Chief 결정 대기. 이 문서와 묶음 README, HANDOFF의 Step 0 변경만 본 커밋 대상으로 삼았다.

착수 시 `git status -sb`는 `main2...origin/main2 [ahead 2]`, HEAD `ae7c81bc`였다. `HANDOFF.md`의 기존 갱신 문구와 작업 중 등장한 다른 문서 변경은 별도로 보존했다. 아래는 Step 0 검토 시점의 `git status -s`다.

```text
 M .agents/skills/peer-sync/SKILL.md
 M .agents/skills/ride-verify/SKILL.md
 M .agents/skills/rider-cycle-fit/SKILL.md
 M .agents/skills/rider-preview/SKILL.md
 M .claude/skills/peer-sync/SKILL.md
 M .claude/skills/ride-verify/SKILL.md
 M .claude/skills/rider-cycle-fit/SKILL.md
 M .claude/skills/rider-preview/SKILL.md
 M AGENTS.md
 M CLAUDE.md
 M apps/web/scripts/e2e/run-with-functions-emulator.mjs
 M apps/web/scripts/test-quick.mjs
 M document/ops/20261203-rider-social/README.md
 M document/ops/HANDOFF.md
 M document/ops/README.md
 M document/reference/operations/261023-RTW-수퍼바이저-교대-플레이북.md
 M scripts/handoff-check.mjs
?? .ignore
?? apps/web/scripts/test-log.mjs
?? document/ops/20261203-handoff-background.md
?? document/ops/20261203-ops-readme-log-archive.md
?? document/ops/20261203-rider-social/03-result-step0-audit.md
```

검증 명령은 어느 폴더에서나 실행할 수 있다. 화면·접속 확인이 필요한 제품 변경은 없다.

```powershell
node "C:\20.HDev\boxcycle\scripts\handoff-check.mjs"
git -C "C:\20.HDev\boxcycle" diff --check
git -C "C:\20.HDev\boxcycle" show --stat HEAD
```

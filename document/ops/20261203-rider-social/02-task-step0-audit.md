# 작업지시서 — 라이더 소통 Step 0 감사 (Codex)

| 항목 | 값 |
|---|---|
| 발행 | 2026-12-03, Claude Code(Opus 5.5) 작성, Chief 지시 |
| 수행 | **Codex** (HANDOFF 담당 수퍼바이저) |
| 근거 | [계획서 v3](01-plan-v3.md) (Chief 승인 12-03) · [Ontology](../../reference/product/260714-RTW-Ontology.md) §2.3·§2.7 · [결정 로그](../../260707-RTW-결정-로그.md) 12-03 |
| 산출물 | `C:\20.HDev\boxcycle\document\ops\20261203-rider-social\03-result-step0-audit.md` |
| 성격 | **읽기 전용 조사.** 제품 코드·시험·설정·Rules·Functions 수정 금지 |

---

## 1. 목표

R1(연결된 라이더 · Trail 초대 · 응원 · 차단 · 신고 · 알림함)을 구현하기 전에 저장소와 Firebase 구조를 조사하라. 그 결과로 데이터 모델·Rules·Functions·알림함 설계안과 비용 추정을 제출하라. Chief가 이 보고서를 보고 Step 1 착수를 결정한다.

## 2. 먼저 읽을 것

1. `C:\20.HDev\boxcycle\CLAUDE.md` / `AGENTS.md`, `C:\20.HDev\boxcycle\document\ops\HANDOFF.md`
2. `C:\20.HDev\boxcycle\document\ops\20261203-rider-social\01-plan-v3.md` 전체. 특히 0장 실행 규칙, 3장 정책, 4장 아키텍처, 6장 Step 0
3. `C:\20.HDev\boxcycle\document\reference\product\260714-RTW-Ontology.md` §2.3(관전자·Trail 구독), §2.7(라이더 소통), §3 금지어
4. `C:\20.HDev\boxcycle\document\ops\20261119-firestore-read-audit\10-multi-rider-relay-design.md`: 동행·관전 구독 구조와 비용

## 3. 확정된 결정 (다시 묻지 말 것)

| 항목 | 확정 내용 |
|---|---|
| R1 범위 | 연결된 라이더, Trail 초대, 응원, 차단, 신고, 알림함, 소통 설정. 자유 대화는 R2 |
| 용어 | Ontology §2.7. 한국어 UI 「응원」, 코드 `kudos`. 「친구·팔로우·DM·채팅·방 초대·Trail 구독(UI 노출)」 금지 |
| 연결 자격 | 같은 Trail에서 시간이 **5분 이상** 겹친 주행 + 그 주행이 **최근 30일 안** + 닉네임 검색 등 다른 요청 경로 없음. 판정은 서버에서 |
| Trail 초대 대상 | 코스(Publication). 이미 열린 Trail 지정은 선택. 수락 후 같은 Trail 번호로 합류가 목표 |
| 초대 문구 | 정해진 문구 3~5개 중 선택. 자유 입력 없음 |
| 차단 | A안: 소통(초대·연결 요청·응원·알림)만 차단. 같은 Trail의 동행 점·관전 점·닉네임·엄지척은 그대로. **Trail 구독 경로를 건드리지 않음** |
| 알림 | R1은 **앱 안 알림함만**. 웹 푸시·FCM·서비스 워커는 R3 |
| 문자열 | 소통 문자열만 한 모듈에 모은다. 앱 전체 i18n 도입 안 함 |
| Guest | 발신(초대·연결 요청·응원·신고) 불가, 열람만 |
| 담당 | Codex |

## 4. 금지 사항

- 제품 코드, 시험, 설정, `firestore.rules`, `database.rules.json`, `functions/`, `firebase.json` 수정 금지
- 운영 Firestore·RTDB 쓰기·삭제 금지. 운영 읽기(색인 검사, count 조회 등)가 꼭 필요하면 **범위를 적어 Chief 승인을 먼저 받아라**. 승인 없이 할 수 없는 항목은 「확인 불가」로 남겨라
- `firebase deploy`, `firebase use` 운영 별칭 변경, 과금·IAM·API 키 변경 금지
- restore·`checkout --`·clean·stash·worktree·일괄 복원 금지. 다른 세션의 변경은 보존하라
- 커밋·푸시는 Chief 승인 후에만. 승인되면 이 묶음 문서와 HANDOFF만 이름으로 스테이징하라
- 이 지시서와 계획서 v3의 확정 사항을 임의로 바꾸지 마라. 바꿀 근거를 찾으면 보고서의 「Chief 결정 필요」에 적어라

## 5. 작업 순서

1. `git -C "C:\20.HDev\boxcycle" status -sb`로 브랜치(`main2`)와 남의 변경을 확인하고 보고서에 기록하라
2. HANDOFF 「진행 중」에 두 줄을 먼저 적어라. 무엇을 하는지, 대상 파일, 다음 명령. HANDOFF는 8KB 이내를 유지하라
3. 계획서 v3 6장 Step 0 표의 **16개 항목**을 조사하라. 표의 「이미 확인된 내용」은 근거 파일을 다시 열어 사실인지만 확인하고 넘어가라
4. 아래 6장의 **중점 조사**를 반드시 포함하라
5. `03-result-step0-audit.md`를 7장 형식으로 작성하라
6. 묶음 `README.md`의 문서 표와 상태, HANDOFF를 갱신하라
7. 멈추고 Chief에게 보고하라. **Step 1을 시작하지 마라**

## 6. 중점 조사

### 6.1 연결 자격 판정 (확정 규칙의 구현 가능성)
- `rides` 문서에 실제로 저장되는 필드를 확인하라: `trailId`, 시작·종료 시각, 일시정지 구간, Guest 여부, 공개 범위(`apps/web/src/lib/ride/repo/firestoreRides.ts`, `functions/src/rideRecordPolicy.ts` 등)
- 「같은 Trail, 시간 5분 이상 겹침, 최근 30일」을 서버에서 판정하는 쿼리와 필요한 복합 색인을 설계하라. 기존 색인(`firestore.indexes.json`)과의 관계를 적어라
- Trailhead(`trailId=default`) 주행, 같은 Trail ID 재사용, Trail 아카이브 후 기록, 폐기된 주행(discardable) 처리를 판정하라
- 요청 1건당 읽기 수를 추정하라. 판정용 기록을 새로 남기는 편이 싸다면(예: 주행 종료 시 동행 쌍 기록) 대안으로 비교하라

### 6.2 Trail 초대 수락 후 같은 Trail 합류
- 공개 Trail 정원 40명, 만석 시 같은 코스의 다른 Trail 선택, 좌석 리스, Trail 자동 개설 흐름(`trailInstanceLifecycle.ts`, `openTrailListing*`, `useAppTrail.ts`, `trailUrl.ts`)을 확인하라
- 초대자가 아직 ▶를 누르지 않은 경우와 이미 달리는 중인 경우 각각, 수락자가 같은 Trail 번호로 들어가는 방법과 만석일 때의 처리를 제안하라

### 6.3 차단 A안의 경계
- 차단 확인이 Trail 구독(RTDB motion·Firestore `livePublicationRides`·관전 요약)과 엄지척(`rtdbThumbsUp.ts`) 경로에 **들어가지 않는** 설계임을 보이고, 소통 쪽에서만 확인하는 지점을 나열하라

### 6.4 Guest·계정 수명
- Guest 판정을 Rules(`sign_in_provider`)와 Functions(callable `context.auth.token`)에서 같은 기준으로 하는 방법
- Guest → 회원 전환 시 uid 유지 여부와 그때의 연결 자격(Guest 시절 주행을 셀지)
- 계정 삭제(`accountDeletionCore.ts`)·Guest 정리(`guestLifecycle*`, `purgeGuestUsersCore.ts`)에 소통 데이터를 추가할 위치

### 6.5 알림함과 구독
- 알림함 항목 생성 트리거, 읽음 처리, 보존 기간
- 실시간 구독은 열린 알림함 1개만 쓰는 안과, 앱 진입 시 미읽음 수 1회 조회 안을 비교하라. **주행 중 소통 구독 0건**을 기본으로 하라
- 소통 데이터를 Trail 구독에 얹지 않는다는 원칙을 지키는지 확인하라

### 6.6 도메인 경계
- `apps/web/src/lib/social/` + `repo/` 배치안, 구조 게이트(`C:\20.HDev\boxcycle\apps\web\dep-layers.json`, `C:\20.HDev\boxcycle\scripts\check-dep-direction.mjs`)에 넣을 규칙 초안. 선언을 넓혀 통과시키지 말고 baseline 변화도 함께 적어라
- Functions 쪽 파일 배치와 `functions/src/index.ts` 등록 방식, 리전(`region.ts`)

### 6.7 비용
- 100 / 1,000 / 10,000 DAU에서 소통 기능의 Firestore 읽기·쓰기·Functions 호출을 간이 추정하라(무료 한도 적용 전후)
- 기존 동행·관전 비용([12-02 비용 분석](../../reference/operations/261202-Firebase-비용-분석-Cloud-Scheduler와-스케줄-필수성.md), 다인 중계 설계)과 비교해 비중을 적어라. Mapbox 호출 계측 유무도 적어라

## 7. 보고서 형식 (`03-result-step0-audit.md`)

1. 요약: 결론 3~5줄, 쉬운 말로
2. 항목별 결과 (16개 + 중점 6.1~6.7): 결과 · 근거 파일 절대경로·행 · 확인 방법
3. 현재 구조와 R1 요구의 차이
4. 권장 데이터 모델: 컬렉션 경로, 문서 ID 규칙, 필드, 색인
5. Security Rules 설계안: Guest·제3자·차단·필드 변경 방지
6. Functions 설계안: 함수 목록, 호출/트리거, 빈도 제한 방식과 권장 값
7. 알림함 설계안
8. 계획서 3.2절 남은 정책 권장안: 최소 연령, 신고 처리, 삭제·보존, 초대 만료, 재초대 대기, 차단 해제 후
9. 간이 비용 추정
10. 기존 기능 영향: 주행 화면, Trail 합류, 계정 삭제, Guest 정리
11. 구현 파일 후보 목록 (절대경로)
12. 위험과 대응
13. 확인 불가 항목과 이유, 「없다」고 한 항목의 탐색 범위
14. Chief 결정 필요 항목
15. 수행 agent(Codex 직접 / MiniMax 위임 여부)와 커밋 상태

## 8. 완료 조건

- 16개 항목과 6.1~6.7 중점 조사가 모두 결과 또는 「확인 불가(이유)」로 채워져 있다
- 모든 주장에 근거 파일 경로가 있다
- 제품 코드·설정·Rules·Functions 변경이 0건이다. `git -C "C:\20.HDev\boxcycle" status -s` 결과를 보고서에 붙여라
- README·HANDOFF가 갱신되어 있다
- Chief 보고 후 멈춰 있다

## 9. 예산

- 조사는 읽기와 검색으로 한다. 앱 실행·e2e는 필요하지 않다
- 같은 의문에 30분 이상 막히면 「확인 불가」로 남기고 다음 항목으로 넘어가라

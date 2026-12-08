# 라이더 소통 Step 4 — 앱 안 알림함

| 항목 | 값 |
|---|---|
| 문서 유형 | ops 실행 결과 |
| 최초 작성 | 2026-12-03 |
| 상태 | 코드 반영 완료(2026-12-03, 로컬 작업 트리) |
| 독자 | chief · AI |
| 연결 문서 | [계획 v3](01-plan-v3.md) · [Step 3 결과](06-result-step3-invites-kudos.md) |

## 구현

- Codex 직접 수행. Firestore outbox 트리거가 연결 요청·수락, Trail 초대·수락, 응원을 받는 사람의 알림함에 기록한다. 이벤트 ID를 알림 문서 ID로 재사용하고 트랜잭션에서 처리 표식과 미읽음 수를 함께 갱신한다.
- 트리거는 당사자·자기 발신 여부·차단·수신 설정·삭제 상태와 원본 이벤트의 최신 유효성을 다시 확인한다. 연결이나 초대에 응답하면 지난 대기 알림을 원자적으로 치운다. 차단 시 양쪽의 관련 알림을 제거한다. 코스가 비공개가 되면 관련 초대 알림을 정리한다. 알림에는 초대의 상세 정보나 비공개 경로 지오메트리를 복제하지 않는다.
- 알림함을 끄면 보관 항목을 비우고 신규 알림을 생략한다. 초대 수신을 끄면 새 초대 생성을 제한하고 받은 대기 초대 알림을 제거한다. 다시 켜도 꺼져 있던 기간의 알림은 재생성하지 않는다.
- 알림은 계정당 최대 100건이며 20건씩 단발 조회한다. 읽음은 한 요청당 본인 항목 ID 최대 20개로 처리한다. 이미 읽은 항목은 재시도에서 추가 차감하지 않는다. 미읽음 API는 현재 만료되지 않은 항목을 한 번 집계한다. 앱 진입의 배지 조회와 화면을 열 때의 페이지 조회를 분리했고, 실시간 구독은 추가하지 않았다.
- 보존 상한은 30일이며 초대·합류 만료가 앞서면 더 빨리 목록과 미읽음 집계에서 제외된다. 별도 시간 단위 정리 함수가 문서와 메타 카운터를 같은 트랜잭션에서 정리한다. 회원 탈퇴 시 상대 알림함의 해당 발신 항목도 정리한다.

| 경로 | 변경 |
|---|---|
| `C:\20.HDev\boxcycle\functions\src\social\socialInboxProjection.ts`, `C:\20.HDev\boxcycle\functions\src\social\socialInboxStore.ts` | 이벤트 투영, 보존 한도와 만료·코스 공개 범위·탈퇴 정리 |
| `C:\20.HDev\boxcycle\functions\src\social\socialInboxActions.ts`, `C:\20.HDev\boxcycle\functions\src\social\socialHttp.ts` | 회원 본인의 설정·읽음·미읽음 API |
| `C:\20.HDev\boxcycle\functions\src\social\socialActions.ts`, `C:\20.HDev\boxcycle\functions\src\social\trailSocialActions.ts` | 차단·응답에 따른 원자 삭제, 원본 검증용 정보 |
| `C:\20.HDev\boxcycle\functions\src\index.ts`, `C:\20.HDev\boxcycle\functions\src\accountDeletionCore.ts`, `C:\20.HDev\boxcycle\firestore.indexes.json` | 함수 등록·탈퇴 연동·쿼리 색인 |
| `C:\20.HDev\boxcycle\apps\web\src\lib\social\socialModel.ts`, `C:\20.HDev\boxcycle\apps\web\src\lib\social\repo\firestoreSocial.ts` | 클라이언트 호출 계약·목록과 배지 조회 |
| `C:\20.HDev\boxcycle\functions\scripts\social.emulator.mjs`, `C:\20.HDev\boxcycle\functions\src\guestLifecycleDelete.test.ts` | 격리 시험과 탈퇴 회귀 시험 지원 |

## 확인 방법

현재 개발 PC에서 별도 준비 없이 실행할 수 있다. 작업 폴더는 `C:\20.HDev\boxcycle`이다. 다른 PC에서는 Node 24, npm 의존성, Firebase CLI와 Java 21이 필요하다. 서버와 권한 시험 명령은 로컬 에뮬레이터를 자동으로 시작·종료한다. 앱 UI 연결은 Step 5에서 진행한다.

```powershell
npm --prefix "C:\20.HDev\boxcycle" run test:social:server
npm --prefix "C:\20.HDev\boxcycle" run test:social:rules
npm --prefix "C:\20.HDev\boxcycle\functions" test
node "C:\20.HDev\boxcycle\scripts\check-dep-direction.mjs" --check
```

## 검증과 한계

- 격리 서버 15/15, Rules 6/6, 기존 Functions 307/307, 증빙 단위 3/3, 클라이언트 단위 6/6 통과. 웹 타입 검사, 변경 파일 ESLint, 구조 게이트 위반·순환 0. 중복 전달, 자기 발신, 항목 소유권, 수락 후 대기 알림 삭제, 수신 설정·차단, 만료·비공개 전환, 100건 상한과 탈퇴 시 상대 알림함 정리를 확인했다.
- 만료는 조회에 즉시 반영한다. 시간별 정리 작업은 한 번에 최대 1,000건을 물리 삭제한다. 운영 배포에서 컬렉션 그룹 색인과 신규 Scheduler 작업 하나를 확인하고, Step 6에서 집계·트리거·정리 청구 및 밀린 항목 수를 계측한다.
- 로컬 서버 시험에서는 Pub/Sub 스케줄 실행 대신 정리 함수를 직접 호출한다. 운영 배포·색인 도달 시간·브라우저 UI는 미검증이다. 미커밋·미배포 상태다.

## 진행 단계와 남은 단계

- 완료 · Step 0 감사, Step 1 기반, Step 2 연결·차단·신고, Step 3 Trail 초대·응원, Step 4 알림함.
- 다음 승인 대기 · Step 5 화면 시안. Chief가 시안을 고른 뒤 앱 메뉴와 화면을 연결한다.
- 이후 · Step 6 통합 검증·계측, Step 7 배포.

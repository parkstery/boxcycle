# 라이더 소통 Step 3 — Trail 초대와 응원

| 항목 | 값 |
|---|---|
| 문서 유형 | ops 실행 결과 |
| 최초 작성 | 2026-12-03 |
| 상태 | 코드 반영 완료(2026-12-03, 로컬 작업 트리) |
| 독자 | chief · AI |
| 연결 문서 | [계획 v3](01-plan-v3.md) · [Step 2 결과](05-result-step2-connections.md) |

## 구현

- Codex 직접 수행. 연결된 두 회원 사이에서 공개 코스만 초대할 수 있다. 초대 문구는 고정 ID 3종 중 선택하며 자유 입력과 임의 필드를 거부한다. 요청 UUID와 두 라이더의 대기 초대 잠금으로 중복을 막는다. 회원 수신 설정과 양방향 차단을 판정하며 초대 원본을 받을 때도 현재 연결과 코스 공개 범위를 확인한다.
- 받는 사람만 수락·거절한다. 지정 시각이 지나거나, 시각 미지정 초대가 14일을 넘기면 만료된다. 수락 후 합류는 지정 시각 뒤 2시간 또는 미지정 수락 뒤 24시간까지 가능하다. 거절하면 같은 발신자는 같은 상대에게 7일간 다시 초대할 수 없다. 조회 시에도 만료를 계산하며, 문서는 검토 기간 뒤 TTL로 정리하도록 설정했다.
- 합류 시 열린 지정 Trail이나 이미 달리는 초대자의 같은 코스 Trail을 우선 사용한다. 공통 대상이 없으면 초대 문서와 Trail을 한 트랜잭션에서 연결한다. 기존 Trail은 생성 세대를 비교하고, 초대로 자동 개설한 Trail은 서버가 붙인 식별자로 재검증한다. 클라이언트가 식별자를 만들거나 바꾸는 권한을 차단했다. 초도 시험에서 Firestore 생성 시각과 서버 타임스탬프를 같은 값으로 본 가정을 제거했다.
- 두 라이더가 같은 Trail ID를 받고 기존 좌석 리스를 통해 각각 주행을 시작한다. 수락으로 좌석을 예약하지 않는다. 만석이면 같은 코스의 공개 Trail을 고르거나 새로 개설할 수 있다. 뒤늦게 도착한 대체 선택은 이미 바뀐 공통 대상을 다시 바꾸지 않는다. 한 라이더가 이미 달리는 경우 강제 이동하지 않는다.
- 응원은 연결된 상대의 폐기되지 않은 완료 Ride에 보낸다. 발신 UID와 Ride ID 조합이 같으면 한 건만 생성한다. 차단·연결 상태를 응원 재시도에서도 검사한다. 초대·수락·응원 이벤트는 outbox에 보관하며 Step 4에서 알림함에 투영한다.

| 경로 | 변경 |
|---|---|
| `C:\20.HDev\boxcycle\functions\src\social\trailSocialActions.ts`, `C:\20.HDev\boxcycle\functions\src\social\trailInviteJoin.ts` | 초대·응원 전이, 공개 범위, 공통 Trail 합류 |
| `C:\20.HDev\boxcycle\functions\src\social\socialActions.ts`, `C:\20.HDev\boxcycle\functions\src\social\socialHttp.ts` | 인증·제한 로직 재사용 및 HTTP 연결 |
| `C:\20.HDev\boxcycle\functions\src\trailPaths.ts`, `C:\20.HDev\boxcycle\functions\src\activeRide.ts` | 40석 기준 공유 |
| `C:\20.HDev\boxcycle\functions\src\social\socialAccount.ts`, `C:\20.HDev\boxcycle\functions\src\accountDeletionCore.ts` | 초대·잠금·응원 계정 삭제 정책 |
| `C:\20.HDev\boxcycle\firestore.rules`, `C:\20.HDev\boxcycle\firestore.indexes.json` | 합류 식별자 보호와 초대 TTL |
| `C:\20.HDev\boxcycle\apps\web\src\lib\social\socialModel.ts` | 앱이 호출할 명령·결과 타입 |
| `C:\20.HDev\boxcycle\functions\scripts\social.emulator.mjs`, `C:\20.HDev\boxcycle\apps\web\scripts\social\social.rules.mjs` | 서버·권한 회귀 시험 |

## 확인 방법

작업 폴더는 `C:\20.HDev\boxcycle`이다. 현재 PC는 별도 준비 없이 실행할 수 있다. 다른 PC에서는 Node 24, 프로젝트 npm 의존성, Firebase CLI, Java 21이 필요하다. 명령이 로컬 에뮬레이터를 시작하고 종료한다. 앱 화면과 버튼 연결은 Step 5에서 진행하며, 지금은 서버 시험에서 두 라이더의 합류와 좌석 확보를 확인할 수 있다.

```powershell
npm --prefix "C:\20.HDev\boxcycle" run test:social:server
npm --prefix "C:\20.HDev\boxcycle" run test:social:rules
npm --prefix "C:\20.HDev\boxcycle\functions" test
node "C:\20.HDev\boxcycle\scripts\check-dep-direction.mjs" --check
```

## 검증과 남은 사항

- Functions 회귀 307/307, 소통 서버 11/11(서버 증빙 단위 3/3 별도), Firestore Rules 6/6, 소통 클라이언트 단위 6/6 통과. 웹 타입 검사, Functions 변경 파일 ESLint, 구조 게이트(위반·순환 0) 통과. 새 화면은 연결하지 않아 브라우저 화면 시험은 이 단계에서 진행하지 않았다.
- 초대 생성은 하루 10회, 응답 30회, 응원 30회, 합류 조회 분당 20회, 공통 Trail 재지정 하루 10회를 초기 제한으로 사용한다. 테스트는 대체 Trail과 동시 합류에서 선언된 40석 확인과 실제 리스 취득을 확인한다.
- Step 5는 합류 응답의 Trail ID와 Publication ID를 기존 앱의 Trail 합류·▶ 경로에 전달하며, 좌석 확보 때 만석이 새로 발생하면 다시 선택하도록 연결한다. 운영 TTL·과금과 두 실기기 주행은 Step 6·7 범위다. 미커밋·미배포 상태다.

## 진행 단계와 남은 단계

- 완료 · Step 0 감사, Step 1 기반, Step 2 연결·차단·신고, Step 3 Trail 초대·응원.
- 다음 승인 대기 · Step 4 알림함. outbox 이벤트를 최신 소통 상태·차단·설정과 대조해 투영하고 읽음·미읽음 수를 검증한다.
- 이후 · Step 5 화면, Step 6 통합 검증·계측, Step 7 배포.

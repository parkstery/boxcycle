# 라이더 소통 Step 2 — 연결된 라이더·차단·신고

| 항목 | 값 |
|---|---|
| 문서 유형 | ops 실행 결과 |
| 최초 작성 | 2026-12-03 |
| 상태 | 코드 반영 완료(2026-12-03, 로컬 작업 트리) |
| 독자 | chief · AI |
| 연결 문서 | [계획 v3](01-plan-v3.md) · [감사·승인안](03-result-step0-audit.md) · [Step 1 결과](04-result-step1-foundation.md) |

## 구현

- Codex 직접 수행. 회원의 새 주행에서 서버 리스와 Trail 문서 생성 시각을 결합했다. 주행 시작·재개·일시정지·종료 신호와 리스 갱신 시 서버가 관측한 구간만 합산한다. 시작 준비, 40초 넘는 통신 공백, 실제로 관측되지 않은 구간은 비워 둔다. 완료 Ride가 저장된 뒤 정상 리스 해제 시 증빙을 저장한다.
- 서버는 연결 요청자의 완료 Ride와 대상 UID의 같은 Trail 세대에서 **최근 30일 창 내 한 Ride 쌍의 동시 running 5분 이상**을 요구한다. Guest였던 Ride, 폐기된 Ride, 이전 스키마 기록에는 증빙을 생성하지 않는다. 한 요청은 본인 Ride ID 하나로 시작하며 대상 후보는 최대 120건을 페이지로 조회한다. 한도에 도달하면 자격 미검증 오류를 반환한다.
- 인증 토큰의 회원 여부를 검사한 뒤 연결 요청·수락·거절을 토큰 UID와 Firestore 트랜잭션으로 처리한다. 정렬 UID 쌍을 해시한 단일 문서, 대기 요청 ID, 받는 사람 검사로 동시·중복·오래된 응답을 처리한다. 연결 요청은 UTC 1일 5회, 응답 20회 기준이다.
- 차단은 한 쌍의 양쪽 의사를 따로 저장한다. 차단 즉시 기존 연결·대기 요청을 비활성화하며 양쪽이 해제해도 자동 복원하지 않는다. 차단 변경은 1일 30회, 요청 ID 영수증 보존 중 오래된 재시도는 현재 상태를 돌려준다. Trail 표시·RTDB 데이터 구조·구독 목록·엄지척은 기존 경로를 사용한다.
- 닉네임 신고를 정해진 사유로 받고 1일 3회·대상당 1회 제한을 적용했다. 소통·증빙·차단 기록은 계정 삭제 흐름에서 정리하며 신고는 식별자와 닉네임을 제거한 최소 기록으로 남긴다. 신고 90일, 증빙 30일, 제한·차단 영수증 및 outbox 만료는 로컬 Firestore TTL 설정에 등록했다. 연결 요청·수락의 outbox는 서버에만 저장하며 알림함 투영은 Step 4에서 연결한다.

## 변경 경로

| 경로 | 변경 |
|---|---|
| `C:\20.HDev\boxcycle\functions\src\social\` | 증빙, 연결·차단·신고 트랜잭션, 계정 정리, HTTP 처리, 증빙 단위 시험 |
| `C:\20.HDev\boxcycle\functions\src\activeRide.ts`, `C:\20.HDev\boxcycle\functions\src\guestLifecycleHttp.ts`, `C:\20.HDev\boxcycle\functions\src\index.ts` | 리스 증빙 및 인증 토큰/서버 함수 연결 |
| `C:\20.HDev\boxcycle\functions\src\accountDeletionCore.ts`, `C:\20.HDev\boxcycle\functions\src\purgeGuestUsersCore.ts` | 삭제·익명화 정책과 정리 범위 |
| `C:\20.HDev\boxcycle\apps\web\src\App.tsx`, `C:\20.HDev\boxcycle\apps\web\src\hooks\useActiveRide.ts`, `C:\20.HDev\boxcycle\apps\web\src\lib\ride\repo\activeRide.ts` | 기존 주행 상태에서 관측 신호 전송 |
| `C:\20.HDev\boxcycle\apps\web\src\lib\social\` | 서비스 응답 계약, 클라이언트 HTTP 호출 어댑터 |
| `C:\20.HDev\boxcycle\firestore.indexes.json`, `C:\20.HDev\boxcycle\package.json`, `C:\20.HDev\boxcycle\functions\scripts\social.emulator.mjs`, `C:\20.HDev\boxcycle\apps\web\scripts\social\` | 후보 색인·TTL, 단위·격리 시험 |

## 확인 방법

작업 폴더는 `C:\20.HDev\boxcycle`이다. 기존 개발 PC는 별도 준비 없이 실행했다. 다른 PC는 Node 24, 양쪽 npm 의존성, Firebase CLI와 Java 21을 준비한다. 격리 시험 명령이 로컬 에뮬레이터를 시작하고 종료한다. 소통 화면은 Step 5에서 연결하므로 이 단계의 기능 확인은 서버 시험 명령으로 한다.

```powershell
npm --prefix "C:\20.HDev\boxcycle" run test:social:server
npm --prefix "C:\20.HDev\boxcycle" run test:social:rules
npm --prefix "C:\20.HDev\boxcycle\functions" test
Set-Location "C:\20.HDev\boxcycle"; npm run test:e2e -w boxcycle-web -- active-ride trail-motion-receive-scope
node "C:\20.HDev\boxcycle\scripts\check-dep-direction.mjs" --check
```

## 검증과 한계

- Functions 기존 시험 307/307, 증빙 단위 3/3, 클라이언트 단위 6/6, 로컬 서버 HTTP 6/6, Rules 5/5, 웹 타입 검사와 구조 게이트 통과. ESLint 오류 0건이며 App의 기존 Hook 의존성 경고 6건이 표시됐다.
- 격리 실제 앱의 시작 3·2·1 → running → 카메라 3 → 일시정지(프레임 정지) → 재개 → 종료·동행 구독 회수 통과. 동시 리스와 만석 후 다른 Trail 선택도 통과했다. 묶음 첫 실행은 3/4로 같은 계정 두 브라우저 시험이 첫 브라우저의 일시정지 버튼 대기에서 시간 초과했다. 해당 시나리오를 단독 재실행해 1/1 통과했다.
- 서버 수신 시각과 두 번의 정상 관측으로 구간을 검증한다. 클라이언트 신호를 쓰므로 물리 페달링을 독립적으로 입증하지는 않는다. 연결이 끊기거나 종료 직전 관측이 누락된 짧은 구간은 자격에 반영되지 않을 수 있다. 기존 완료 Ride 저장을 기다리는 동안 증빙 실패가 나면 해당 Ride를 보수적으로 제외한다.
- 주행 중 소통 구독은 추가하지 않았다. 회원의 상태 전환에서는 기존 리스 갱신을 즉시 요청할 수 있어 평상시 갱신 외의 요청·쓰기 비용이 발생한다. 운영 색인 생성·TTL 실행 지연 및 비용, 실제 두 기기의 회원 주행, 주행 동행의 증빙 성공률은 Step 6 이후 측정 대상이다. 운영 배포는 없다.
- 커밋 상태는 미커밋이다.

## 진행 단계와 남은 단계

- 완료 · Step 0 감사, Step 1 도메인 기반, Step 2 연결·차단·신고.
- 다음 승인 대기 · Step 3의 Trail 초대·응원에 같은 쌍 차단 검사와 초대 만료·합류 정책을 적용한다.
- 이후 · Step 3 초대·응원, Step 4 알림함, Step 5 화면·연령 확인 흐름, Step 6 통합 검증·계측, Step 7 배포.

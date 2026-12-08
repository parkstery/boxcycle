# 라이더 소통 Step 6 — 통합 검증·계측

> 이전 계획의 로컬 검증 기록이다. 현재 실행 경로는 [새 설계 재검토](12-design-reassessment.md)를 따른다.

| 항목 | 값 |
|---|---|
| 문서 유형 | ops 실행 결과 |
| 최초 작성 | 2026-12-04 |
| 상태 | 앱 E2E·OFF 차단 확인, lint·알림 전달 후속 검증 필요 |
| 수행 | Codex |
| 연결 문서 | [계획 v3](01-plan-v3.md) · [Step 5 구현 결과](09-result-step5-launcher.md) · [개정 시안](08-step5-preview.html) |

## 검증 범위

- 800×360 앱에서 기존 왼쪽 메뉴의 내 경로 목록과 주행 설정 진입을 확인한다. 메뉴 파일과 CSS의 Git diff는 비어 있다.
- 신규 회원 기본 OFF, 설정에서 만 16세 이상 확인 후 ON, 계정 버튼 왼쪽 말풍선, 클릭으로 플로팅 창 열기 및 Escape로 닫기, OFF 저장과 새로고침을 확인한다.
- 브라우저에서 Firestore WebChannel의 소통 조회 대상 추가·해제와 `riderSocial`·`activeRide` POST를 센다. 서버는 에뮬레이터에서 서로 다른 회원으로 연결 요청·초대·응원 거절과 알림함 미생성을 확인한다.

## 확인 결과

- 개정 정적 시안은 Ego Browser에서 기본 OFF, 기존 메뉴 이미지·톱니바퀴, 계정 옆 말풍선 클릭, 주행 중 숨김, 종료 후 복귀, OFF를 확인했다.
- 주행 진입 셀렉터 22개, 소통 단위 6건, Functions 단위 307건, Firestore Rules 6건, 웹 `tsc -b --noEmit` 및 Vite 빌드가 통과했다. 빌드는 대형 번들 경고를 출력했다.
- 기존 Guest 앱의 주행 회귀는 첫 실행에서 주행 권한 요청 단계가 만료됐다. Functions 에뮬레이터의 HTTP 실행 환경을 예열한 재실행에서 3→2→1, running, 카메라 2→3, 일시정지의 FPS 정지, 재개, 종료·결과 화면, 종료 후 지도 정착까지 통과했다.
- 회원 앱 시험은 초기 검증에서 새로고침 후 메뉴 진입과 위치 선택, 미완성 닉네임 상태에서 멈췄다. 기존 HUD 키보드 메뉴 경로와 위치 선택 헬퍼를 사용하고, 회원 fixture에 Auth 표시 이름·닉네임 예약·회원 프로필을 함께 배치했다.
- 최종 회원 앱 E2E 1건이 통과했다. 설정에서 ON/OFF, 말풍선 위치·수동 열기·Escape 닫기, 새로고침 후 OFF 유지, OFF 주행 시작·일시정지·재개·결과를 확인했다.
- 앱 접속과 새로고침에서 설정 조회가 각각 1회였다. ON 상태에서 알림함을 직접 열었을 때만 조회 1회가 발생했고 임시 조회 대상은 해제됐다. 연결 목록 조회는 0회였다. 소통 API는 명시적인 ON/OFF 저장 2회만 호출됐다.
- OFF 주행의 `activeRide`는 권한 확보 1회 → 정기 갱신 2회 → 해제 1회였다. 시작·일시정지·재개 직후 소통용 즉시 갱신과 주행 관측 샘플은 0건이었다. 권한 확보 본문에는 `rideObservationEnabled: false`가 포함된다. 수치는 브라우저의 논리적 조회 대상과 전송 횟수다.
- 12-04 Chief 복원 지시 후 개정 시안과 회원 앱 E2E가 통과했다. 소통 OFF/ON 전환 전후 계정 버튼의 좌표·크기·구름 마스크가 일치했고 기존 왼쪽 메뉴에서 Trailhead가 표시됐다. 별도 Guest 전체 주행 회귀는 두 차례 모두 에뮬레이터 Functions 로드 오류가 나온 뒤 카운트다운에 진입하지 못했다.
- 서버 두 번 모두 주행 증빙 단위 3건과 서버 에뮬레이터 15건이 통과했다. 신규 기본 OFF 및 명시 OFF 수신 차단 시나리오도 두 번 통과했다. 연결 요청 알림 도착 대기에서 1건이 20초에 만료됐으며, 재실행에서 outbox 문서가 저장되고 `unprocessed` 상태로 남은 것을 확인했다.

## 발견과 수정안

1. **lint 실패.** `App.tsx`의 주행 시작 핸들러가 아래쪽에서 초기화하는 `socialConsent.enabled`를 참조해 `react-hooks/immutability`가 차단한다. `socialIdle`과 `useSocialConsent` 선언을 `useRideStartCountdown` 직후로 옮기고 기존 주행·UI 조건을 유지한 상태에서 lint와 앱 시험을 재실행한다.
2. **이미 열린 다른 탭의 동의 갱신 경로 부재.** `useSocialConsent`는 한 번 읽은 값을 UID별 컴포넌트 상태에 보관한다. 같은 회원의 다른 탭에서 OFF를 저장해도 기존 탭에서 포커스를 복원할 때 다시 읽는 경로가 없다. 서버 연락 동작은 Firestore 동의를 다시 검사하고, 연결·알림함 읽기 Rules는 소유자·페이지 조건을 검사한다. 화면에서 최신 동의를 반영하려면 같은 브라우저 탭에 OFF 변경을 알리고, 다른 기기는 화면 복귀나 소통 창 진입 때 서버 동의를 확인하는 방식이 가능하다. 창이 닫혔을 때 뒤늦게 끝난 목록 조회가 이름 조회까지 이어지지 않도록 목록 응답 직후에도 활성 여부를 검사할 수 있다.
3. **ON 회원의 연결 요청 알림 미처리 재현.** 해당 요청은 성공 응답을 반환했고 outbox 문서도 생겼지만, 제한 시간 안에 프로젝터가 처리 상태를 기록하지 않았다. 에뮬레이터의 이벤트 전달과 프로젝터 트랜잭션 중 어느 쪽에서 멈췄는지는 미확정이다. outbox ID로 트리거 진입·종료를 대조하고 같은 테스트 문서를 멱등 프로젝터로 직접 재처리해 원인을 좁힌다. 미전달이 확인되면 오래된 미처리 항목을 제한된 건수로 재처리하는 방안을 검토한다.

## 재현 명령

실행 폴더는 `C:\20.HDev\boxcycle`이다. 아래 시험은 Firebase 에뮬레이터를 띄운다. 시안에서 왼쪽 톱니바퀴 → 소통 켜기 → 계정 옆 말풍선 순서로 눌러볼 수 있다.

```powershell
Start-Process "C:\20.HDev\boxcycle\document\ops\20261203-rider-social\08-step5-preview.html"
npm --prefix "C:\20.HDev\boxcycle" run test:social:ui
npm --prefix "C:\20.HDev\boxcycle" run test:e2e -w boxcycle-web -- dense-supervisor-ride
npm --prefix "C:\20.HDev\boxcycle" run test:social:server
npm --prefix "C:\20.HDev\boxcycle" run test:social:rules
npm --prefix "C:\20.HDev\boxcycle\functions" test
npm --prefix "C:\20.HDev\boxcycle" run test:social
npm --prefix "C:\20.HDev\boxcycle" run build
node "C:\20.HDev\boxcycle\node_modules\typescript\bin\tsc" -b "C:\20.HDev\boxcycle\apps\web\tsconfig.json" --noEmit
npm --prefix "C:\20.HDev\boxcycle" run lint
```

## 남은 단계

- Step 6에서 수정안 적용 뒤 lint·앱·서버를 다시 확인한다. 실앱의 ON 회원 주행 전후, 두 기기의 설정 전파, 실폰 시험도 남아 있다.
- 초대·응원 1건당 서버 Firestore 읽기·쓰기 및 재시도 비용, R2 판단 지표는 남아 있다.
- 커밋과 Step 7 운영 배포는 Chief 지시 대기다.

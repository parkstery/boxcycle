# 종료 기록 호환 보완과 공용 인계 지침

- 담당: Codex · 2026-11-29 · 로컬 작업, 미커밋·미푸시·미배포.
- 후속 Chief 확인: 버튼 복구를 확인하고 커밋을 지시했다. 결과/대기 화면에도 FPS4~5가 보이는 스크린샷2장을 제공했고, 전체 자원 절약 전략 재수립을 요청했다. 아래 초기 실패 이력은 보존한다. 커밋 결과와 후속 제안은 HANDOFF를 우선한다.
- Chief 확인: 실제 일시정지 버튼을 누르면 FPS0이 된다.
- Chief 제보: 종료 버튼을 눌러도 주행이 계속된다. 기존 다수 주행자 처리 변경과의 관계를 조사할 것.
- Chief 최종 지시: **PC와 스마트폰 모두 `http://192.168.219.107:5000` 하나**. 중간의 localhost 통일 제안은 이 최종 지시로 대체됐다. 다음 에이전트도 같은 기준을 따르도록 공용 지침에 반영한다.

## 확인한 사실

1. 브라우저에서 앱 스크립트를 실행하지 않고 출처의 API 제공 여부만 조사했다. 루프백에서는 `isSecureContext=true`, `crypto.randomUUID=function`. 실제 LAN HTTP에서는 `isSecureContext=false`, `randomUUID=undefined`, `getRandomValues=function`이었다.
2. 종료 훅은 기록 생성 시 `crypto.randomUUID()`를 직접 호출한 다음에야 맨 마지막에서 idle로 전환했다. 따라서 이 API가 없는 환경에서는 기록 생성에서 예외가 나고 종료 상태에 도달하지 않는다. App의 중복 종료 가드도 idle에서만 풀려, 이후 종료 클릭이 계속 차단되는 경로가 있었다.
3. `git blame`의 종료 UUID 호출은 `6558c4868`(2026-05-17)부터 있던 줄이다. 이번 다수 주행자 표시 변경의 diff에는 해당 훅 수정이 없었다. 기존 코드가 있었다는 사실과 현재 접속 환경에서 실패한다는 사실을 구분한다. 안내한 LAN 환경의 종료까지 확인하지 않은 검증 누락은 Codex 측에 있다.
4. Web Crypto 표준은 randomUUID를 보안 컨텍스트로 제한하며 getRandomValues는 일반 컨텍스트에서도 제공한다. [표준](https://www.w3.org/TR/webcrypto/) · [브라우저 API 설명](https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues).

## 수정

- `lib/ride/rideRecordId.ts`: 기존 UUID v4 형식 그대로 유지. native randomUUID가 있으면 사용하고, 없으면 getRandomValues의16바이트로 version/variant 비트를 맞춘다. Math.random이나 전역 API 교체는 사용하지 않는다.
- `useRideEndAndPersistence.ts`·`useRideInterval.ts`: 종료/인터벌 기록 ID 생성2곳을 이 함수로 통일한다. 인증·Rules·기록 자격/거리 기준·저장 경로는 유지한다.
- `App.tsx`: 같은 커밋의 중복 종료는 막되, 예외 뒤 다음 커밋에서는 가드를 풀어 재시도할 수 있게 한다. 현재 열린 탭에서 한 번 실패한 뒤 계속 차단되는 상태도 해소하기 위한 보완이다.
- UI 구성·카메라 선택지·주행 버튼 스타일은 변경하지 않는다.

## 공용 지침

`AGENTS.md`, `CLAUDE.md`, 상세 작업 규칙에 아래3개 공통 문장을 동일하게 추가했고, 내용 일치 검사를 통과했다. README의 상충하는 접속 안내도 정리했다.

1. 사용자 접속은 LAN 주소 하나. PC·스마트폰 동일. 격리 자동시험의 에뮬레이터/루프백 내부 주소는 별개이며 운영 Firebase로 바꾸지 않는다.
2. 표시·연산 최적화 중 임의 UI 변경 금지. 시작 준비의 내부paused와 실제 사용자pause 구분.
3. 시작3·2·1→running→카메라 선택→pause(FPS 정지)→resume→종료(idle/해당 결과)를 확인. 단위/빈 배경 하네스 통과를 실제 앱 전체 흐름 통과로 보고하지 않는다. 실패·미실행 구분.

HANDOFF는 현재 오류/수정 파일/검증 상태/다음 명령을 담고, 이 보고서와 원본 증거를 연결한다. 기존 동시 주행 관측의 한계(PC16GB5명+폰1명, 센서없는폰 발열미체감, 순간튐 원인 미확정)도 유지한다.

## 검증 상태

- 전용3 PASS: native UUID 사용, API 미제공 시 v4 형식·버전·variant/1000개 고유값, 실제 App 종료 가드의 예외 뒤 재시도 및 같은 커밋 중복 차단.
- 최초 build PASS, 의존 방향 PASS. App 가드 후속 변경까지 포함한 최종 build PASS, 관련 lint 오류0·기존 App 경고6. 빌드의 큰 청크 안내는 남아 있다.
- 첫 전체quick은1791 PASS 외에 인증 안내 DOM 시험1개가90초 timeout/cancel됐다. 실행기 요약은실패0으로 표시했으나 이를 전체 성공으로 취급하지 않는다. E2E와 병렬 실행 중 Functions 로드 실패도 관측돼 후속 시험은 직렬 실행한다.
- 두 번째 E2E는 native UUID 없이 실제 앱이 자동 완주·결과 생성까지 도달했으나, 짧은 Basic1이 수동 종료 클릭 전에 완주해 버튼 대기에서 timeout됐다. 수동 종료 성공 증거는 아니다. 세 번째는 낡은 `Basic 4` 명칭으로 코스 버튼을 찾아 timeout됐다. 실패 스냅샷의 실제 이름 「암스테르담 폰델파크」2.02km로 선택자를 수정했다. 종료 뒤 기존 HUD가 유지되는 디자인도 시험에 반영했다.
- 최종 E2E **1 PASS (1.4분, 전체 실행124.9초)**: native UUID 미제공 조건에서 실제 앱의 3·2·1→running→기존 카메라 메뉴/3번 시점→pause/resume→45km/h 유효 거리 주행→수동 종료→결과 화면·종료/일시정지 버튼 숨김·HUD 시간 정지를 확인했다. 브라우저 pageerror 없음. 자동시험은 Firebase 에뮬레이터에 격리했다.
- [종료 화면 증거](evidence/20261129-end-record/ended-result-without-randomuuid.png): 기존 출발 위치 모달이 결과 일부를 덮고 있으므로 이 이미지 하나로 결과 내용을 판독하지 않는다. 결과 영역 visible 및 시간 정지는 브라우저 assertion으로 확인했다. 제품 UI는 변경하지 않았다.
- 최종 직렬 quick **1793 PASS / 실패0, 83.0초**. 앞선 timeout을 포함한 묶음이 모두 통과했다. 에뮬레이터/하네스8파일은 기본 제외이며 위 E2E1건 외 전체 진입 묶음을 실행한 것은 아니다. 실폰에서 종료 버튼 재확인은 별도이며 단위 검증으로 대신하지 않는다.

## 이어받을 때

실행 폴더 `C:\20.HDev\boxcycle\apps\web`. 사용자 앱 서버5000 유지, 3000/3001 종료 금지. 사용자에게 제시할 접속 주소는 `http://192.168.219.107:5000/?ridefps=30&fps=1`이다. 종료 실패 뒤 현재 주행 데이터 보존을 위해 먼저 같은 탭의 종료 재시도를 확인한다.

```powershell
npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:quick
npm --prefix "C:\20.HDev\boxcycle\apps\web" run build
Set-Location "C:\20.HDev\boxcycle\apps\web"; npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:e2e:ride
```

자동시험은 Firebase 에뮬레이터 격리를 유지한다. 이번 회귀 시험은 브라우저에서 native randomUUID만 없는 조건을 주입해, 실제 시작/카메라/pause/resume/유효 거리 주행/수동 종료/결과·시간 정지를 검사한다. 제품의 브라우저 API나 인증을 우회하는 코드는 아니다. 위 마지막 명령은 진입 전체 묶음이며, 이번 실행은 해당 카운트다운 회귀1건 선택 실행이다.

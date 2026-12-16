# 진단 결과

| 항목 | 내용 |
|---|---|
| 문서 유형 | record — 앱 진단 결과 |
| 최초 작성 | 2026-12-12 |
| 상태 | 1차 진단 완료 · 전체 정상 판정 보류 |
| 독자 | chief · AI |
| 수행자 | Codex |
| 연결 문서 | [계획](01-plan.md) |

기준 main2 / a58fa0c7, Node v24.22.1 / npm 11.19.1. 기존 미커밋 문서 2개 보존.
handoff-check 통과(시작 시 8078/8192 bytes). 시작 시 개발·에뮬레이터 포트 미기동, 기존3000·3001 수신 확인. 기존 서버를 직접 종료하는 명령은 실행하지 않았다.

## 현재 판정

기본 자동검사와 핵심 주행·서버 적립은 확인했다. 복구 대비·정책 반영 공백, idle 추가 렌더, 회귀시험 계약 불일치가 남아 **전체 정상·출시 가능 판정은 하지 않는다**. 코드·Rules·운영 데이터·배포 변경 없음. 수행자 Codex.

## 기본 검사

모든 명령의 실행 폴더: `C:\20.HDev\boxcycle`. 상세 로그: `.out/app-health-20261212/`.

| 명령 | 결과 | 근거 파일 |
|---|---|---|
| `Set-Location "C:\20.HDev\boxcycle"; npm run build` | 통과, tsc 포함. 대형 번들 경고 | web-build.log |
| `Set-Location "C:\20.HDev\boxcycle"; npm run lint` | 오류0·경고36, exit0 | web-lint.log |
| `npm --prefix "C:\20.HDev\boxcycle\functions" test` | 빌드·319 통과, 실패/skip0 | functions-test.log |
| `npm --prefix "C:\20.HDev\boxcycle\functions" run lint` | 통과 | functions-lint.log |
| `Set-Location "C:\20.HDev\boxcycle"; npm run test:quick` | 1871 통과·실패0, 에뮬레이터/하네스8파일 제외 | quick.log |
| `Set-Location "C:\20.HDev\boxcycle"; npm run check:dep` | 통과 | dependency.log |
| `node "C:\20.HDev\boxcycle\apps\web\scripts\ride-verify\verify-selectors.mjs"` | 통과 | selectors.log |

## 브라우저 1차

명령: `Set-Location "C:\20.HDev\boxcycle"; npm run test:e2e -w boxcycle-web -- ride-entry active-ride --workers=1 --retries=0 --max-failures=3`(대상명 필터).
결과: 14개 중 통과5·실패3·미실행6(3실패에서 중단). 약3.9분. active-ride5 전부 통과.
통과 범위: 동시 시작·만료·이전 세션 지연 요청, 같은 계정 다른 브라우저 차단/정상 종료 후 시작, 만석38석 fixture+6요청 경합·대체 Trail, release 비콘 토큰 계약, 주행 중 reload 후 즉시 재시작.
실패: H7 idle4프레임, 진입·숨김 시험2개의 5초 안 종료 버튼 미출현.
후자2개의 DOM은 출발 카운트다운3/2와 disabled 시작 버튼 상태다. 앞선 「시작 버튼이 비활성인 상태에서 실패」 설명을 정정: 정확한 실패 assertion은 **종료 버튼 미출현**이다. 시작 준비 중 disabled 자체는 정상 계약이다.
카운트다운 완료를 기다리지 않는 5초 assertion과 최초 지도 준비 부하가 맞물린 가능성이 있으며 앱 진입 불가로 확정하지 않는다. 별도 전체 흐름은 running 이후 종료까지 도달했다. 잔여 진입6개는 실행하지 않았으므로 통과로 계산하지 않는다.
근거: e2e-core.log, e2e-core-launch.log, e2e-core-results/의 DOM·스크린샷.

## 브라우저 2차 — 기존 이어 달리기 시험

명령: `Set-Location "C:\20.HDev\boxcycle"; npm run test:e2e -w boxcycle-web -- ride-continuation --grep=RC[123] --workers=1 --retries=0 --max-failures=3`(대상명 필터).
결과: 선택4 중 실패3·미실행1(RC13), 통과0. 약4.5분.
RC1/RC2는 주행 거리 도달 후 종료 버튼을 누르는 공통 함수에서 timeout15초. 자동숨김 이후 버튼 재표시를 하지 않는다.
RC3는 자동 완주·주행 결과 표시까지 도달한 뒤, 「주행 거리 / 경로 전체거리」 label 요소 미출현으로 실패. 새 경로 연결·기존 geometry 불변 assertion은 실행 전 중단.
단순히 다음 시험이 시작된 것을 이전 시험 통과로 잘못 안내한 중간 보고를 정정했다. 저장·재진입 전체 성공 증거로 쓰지 않는다.
근거: e2e-continuation.log, continuation-results/. 현재 UI에 맞춘 진단 사본은 `.out`에서 별도 실행하며 원본 시험은 보존한다.

## 브라우저 3차 — 소통·툴바

같은 격리 에뮬레이터에서 `toolbar-trail-style.spec.ts rider-social-launcher.spec.ts open-chat.spec.ts chat-rooms.spec.ts`를 worker1·재시도0으로 실행.
결과24 중 통과12·실패12, 약3.5분. 소통 실제 앱3개(독립 Open Chat/차단/동의 Private Chat, Public Trail 메시지·마지막 주행 종료, 회원 소통 설정·소통 끄고 주행) 모두 통과.
툴바21개 중 Trail 탭·목록·지역·권한 관련9개 통과, 4화면크기×대기/주행/일시정지12개 실패. 전부 버튼 개수 assertion에서 대기6→실제7, 주행7→실제8, 일시정지8→실제9.
추가된 「세계 지도 전체보기」 버튼으로 인한 기대값 차이. 이후 화면 경계·겹침·클릭 검증은 해당 실패로 실행되지 않았으므로 미확인. 현재 버튼을 줄이는 수정은 하지 않는다.
근거: frontend.log, frontend-results/.

추가로 1차에서 중단된 진입6개를 별도 실행: 3통과·3실패(약1.9분). 목록·센서 설정 없이 Go·입문1은 통과. 입문2/3/4는 카운트다운 「3」을 5초 안 찾지 못함. DOM에 disabled 시작 버튼이 있으나 카운트다운·종료 버튼은 없어 준비 지연 가능성이 남는다. 시험 시간·지도 준비 영향과 앱 문제를 아직 분리하지 못했으며, 3개 경로의 성공으로 보고하지 않는다.
근거: entry-remaining.log, entry-remaining-results/.

## 브라우저 4차 — UI 동작을 반영한 진단 사본

원본 보존, `.out`에 복사한 이어달리기 시험의 종료 직전에 기존 Shift 조작만 추가. 별도 진단2개는 준비 완료를 최대25초 기다린다. 결과5개 중4통과·1실패(약3.7분).

- RC2 통과: 종료/서버 기록 뒤 늦은 낮은 진행률 write가 높은 진행률을 되돌리지 않음.
- CF-LIVE 통과: 실제 앱 주행→서버 Ride 저장→conquest payload→Functions conquestResult 확인. 새 도로/인정304m, 내부 신규 셀11. 격리 fixture 좌표에서의 결과.
- 1280×720·699×273 통과: 시작→카운트다운 종료→running/일시정지·종료 버튼→5초 자동숨김→Shift로 재표시→수동 종료. 시작 클릭부터 running 확인까지 각각12014ms/11542ms. 단일 PC 에뮬레이터·WebGL 환경 계측이며 운영/실폰 체감 시간으로 일반화하지 않음.
- RC1 실패: 최초 종료·결과→reload 없이 다음 주행 카드→서버 진행률 반영→reload 후 카드·재개 준비·마커까지 확인. 재개 Go 뒤 HUD 누적거리5초 assertion 실패. DOM에 카운트다운1이 남음. 재개 이후 실제 주행·누적 증가 assertion은 미실행, 전체 성공으로 보고하지 않음.

근거: staging-diagnostic.log, diagnostic-checks.json, staging-results/, continuation-diagnostic-evidence/.

## 서버·Rules·채팅 마감과 툴바 후속

실제 프로젝트와 분리된 `demo-boxcycle-social`의 auth/firestore/database/functions 에뮬레이터에서 수행. 운영 쓰기 없음.

| 검사 | 통과 | 실패 | 근거 |
|---|---:|---:|---|
| 소통 Rules·타인/Guest/서버 전용 데이터 보호 | 6 | 0 | social-rules.log |
| 소통 HTTP·차단·동의·초대·알림·소유권 | 15 | 1 | social-http.log |
| 채팅 저장·종료 감시·stale 세션 격리 | 9 | 0 | chat-store.log |
| Tasks의 실제 마감 dispatch·끊긴 마지막 참여자·초대 세대 보호 | 3 | 0 | chat-tasks.log |
| 현재 버튼 개수로 보완한 699×273 대기/주행/pause 툴바 | 3 | 0 | toolbar-diagnostic.log |

HTTP 실패1개: `social.emulator.mjs:183`의 release 뒤 socialRideEvidence 생성 기대. 실제 문서가 없어 uid 접근 TypeError. 12-06 최신 설계140행에 **보류 중인 동행 증빙 저장을 주행 권한 해제에서 분리했다**고 명시돼 있고 activeRide에는 해당 write가 없다. 따라서 현재 정책상 보류 동작을 옛 시험이 기대한 불일치이며, 새 서버 회귀로 판정하지 않는다. 임의로 증빙 생성을 복구하지 않았다.

툴바 진단은 버튼 개수만 +1로 바꾼 사본. 기존 경계·겹침·치수·중앙 hit-test·클릭·카메라 검증을 유지해 699×273에서 통과. 원본12실패를 정상 통과로 덮어쓰지 않으며 다른3크기의 후속 assertion은 여전히 미확인.
근거: backend-checks.json, backend-launch.log, toolbar-diagnostic-results/.

## 발견 사항

### H1 — 기본 Firestore 복구 대비 공백 / 우선 높음

운영 읽기 조회(2026-12-12): `firestore:backups:schedules:list --database '(default)'` 결과 `[]`. 백업 목록과 서울 리전 목록도 별도 조회. `firestore:databases:get '(default)'` 결과 PITR_DISABLED·DELETE_PROTECTION_DISABLED, versionRetentionPeriod 3600s.
예약 백업이 있다는 HANDOFF 문구와 실제 설정이 다르다. 별도 외부 export 존재 여부·복구 훈련은 미확인. 설정을 임의로 켜지 않았다(비용·보존 정책 결정 필요).
근거: backup-schedules.json, firestore-backups.json, firestore-backups-seoul.json, database-config.json.

### H2 — 연령 정책 미반영 / 출시 전 우선 높음

Chief 확정: 가입 만16세·채팅 만19세. 실제 `apps/web/src/lib/social/socialStrings.ts:31`은 「만16세 이상·켜기」. `functions/src/rideChat/rideChatHttp.ts`는 회원·소통동의 조건으로 참여를 허용하며 해당 진입 경로에 연령 확인이 없다. 생년/연령 게이트는 구현 전이라는 HANDOFF와 일치한다.
판정: 정책과 구현의 공백. 미성년 실제 계정으로 재현한 결과가 아니라 코드·정책 대조 결과이며, 법적 적합성 판정은 아님.

### H3 — 거리별 경과 표지 규칙 미반영 / 우선 보통

`apps/web/src/lib/route/rideMilestones.ts`의 실제 함수를 로드해 0.9/3/6km 입력.
기대(FINISH 포함): 1/2/4개. 실제: 4/4/4개. 2개 사례 불일치.
출시 체크리스트 §7의 12-02 지시와 다르다. 기존 quick1871은 이 거리별 요구를 검증하지 못한다.
근거: milestones-probe.json, 재현 스크립트 milestones-probe.mjs. 정책 probe exit1(의도한 실패), 최초 stdin 진단 exit0와 구분.

### H4 — 개발 완화값 유지 / 출시 전 결정·복원 필요

클라이언트·서버 주행 기록 기준은 서로 일치: 100m 초과·5초 초과. 출시 기준 200m·3분과 다르다.
퍼블릭 경로 최소100m(양쪽 일치), T0 속도50km/h·일50km, 순위 LEADERBOARD_SENSOR_ONLY=false 확인.
이는 알려진 개발 설정이며 갑작스런 회귀로 분류하지 않는다. 최종 정책 결정과 함께 클라이언트·서버·배포를 맞춰야 한다.
출시 체크리스트의 클라이언트 경로2개는 이동 전 위치를 가리킴(현재 lib/ride/rideRecordPolicy.ts, lib/route/publicRouteAutoReview.ts).

### H5 — 문서와 실제 상태 불일치 / 우선 보통

루트 README LAN .107 vs 최신 단일 기준 .108. HANDOFF 최상단 마지막 배포 cdf50232 vs 최신 배포 서술 a58fa0c7.
라이더 만화 기본 꺼짐/켜짐 중 최신 지시는 켜짐이며 진단 진입 시 오래된 문구에 대체 표시만 추가했다.
운영 HTML·직접 참조 JS/CSS8개는 로컬 빌드와 SHA256 모두 일치. 운영 진입 번들은 index-CTqNsRpW.js, HTML SHA256 3e1585bd…d88d86c. HANDOFF 이전 번들 정보가 오래된 것으로 확인.
근거: hosting-audit.json. 이 대조는 웹 자산만 보장하고 Functions·Rules 전체 동등성을 보장하지 않는다.

### H6 — 품질·성능 후속 관찰

웹 lint36경고(주로 Hook 의존성). 오류로 단정하지 않되 경로별 재현과 함께 우선순위를 정한다.
진입 HTML이 참조하는 camera1Mode JS 약1.74MB(빌드 gzip474.8KB), index JS 약1.25MB(gzip396.9KB), Three 약605KB(gzip151.2KB). 크기 경고는 확인, 접속 지연·발열의 원인이라고 확정하지 않음.
운영 Functions 목록50개 ACTIVE 확인. 함수의 실제 정상 처리율·최근 오류·비용/통신량은 별도 점검 대상.
`firebase functions:log --lines 60` 읽기 조회에서 실제17줄 수신(12-11 18:40~19:11 UTC). 확인된 표본에 E/W 심각도 없음. 대부분 Scheduler 작업·시작 로그이며 현재 사용자 요청 전체의 정상 여부나 최근24시간 오류율을 보장하지 않는다. 근거: production-functions.log.

### H7 — 종료 후 지도 추가 렌더 재현 / 우선 보통

격리 실앱 `ride-entry.spec.ts:57`에서 시작3·2·1→running→카메라3→pause(1초 render0)→resume(render>0)→수동종료/결과까지 통과. 이후 idle 렌더0 기대에 실제4로 실패(197행).
종료 저장/GeoJSON·타일 worker 응답 뒤 Mapbox `_update` 호출 스택이 관측됐다. 지속 루프인지 정상적인 늦은 로딩인지·어느 소스가 원인인지는 추가 계측 필요. 발열의 원인이라고 단정하지 않는다.
최종 지도 이동 재렌더 assertion과 pageErrors 최종 assertion은 앞선 실패로 실행되지 않았다. 해당 시험 전체를 통과로 보고하지 않는다.

### H8 — 회귀시험과 현재 UI 계약 불일치 / 우선 보통

시작 준비 시간 미대기, 종료 버튼 자동숨김 미처리, 삭제된 결과 거리 label, 세계 지도 버튼 미계수로 기존 E2E가 실제 요구를 끝까지 검증하지 못한다.
특히 quick1871 통과만으로 저장·복구와 화면 전체 정상 여부를 판정할 수 없다. 진단 사본에서는 준비 완료 대기·기존 Shift 조작·현재 버튼 개수만 보완하고 기존 assertion은 가능한 한 유지한다. 원본 시험과 제품 코드는 수정하지 않는다.

## 실행 주의와 미확인

- 첫 E2E 명령의 `--grep`에 공백/파이프를 넣자 래퍼의 shell 재조합으로 exit255 발생. 앱 실패가 아니라 시험 실행 명령 문제. 파이프 없는 파일 단위 명령으로 재실행했다.
- milestone 최초 probe의 Windows 절대 --import가 Node ESM에서 ERR_UNSUPPORTED_ESM_URL_SCHEME. file URL로 교정 후 실제 함수를 평가했다.
- 진단용 `.out` Playwright 설정의 첫 실행은 루트 package의 CommonJS 판정 때문에 import.meta SyntaxError로 시험 시작 전 중단. `.out` 묶음에 type:module을 지정해 재실행. 제품 실패와 구분한다(diagnostic-config-first-error.log).
- PowerShell 직접 emulator 실행의 첫 `--only` 쉼표 인자가 배열로 전달돼 No emulators to start로 중단. 쉼표 목록을 문자열로 감싸 재실행했다.
- 실폰·실센서·독립기기 다인 주행·장시간 발열/전력·네트워크 복구·실사용 재방문은 아직 미확인.
- 운영 Rules/색인·Functions 전체 소스 동등성, 최근24시간 오류율·실제1/3/10인 통신량·비용·Mapbox 주소 제한·외부 export/복구 훈련은 확인하지 않았다. 운영 웹 자산8개 SHA 일치와 기본DB 복구 설정 조회만 해당 운영 상태의 직접 근거로 사용한다.

## 종료 확인

격리 Firebase·시험 Vite 포트5001/5002/8080/9099/9000/4400 모두 종료 확인. 기존3000(PID1568) 유지. 시작 시3001(PID4036)은 종료 조회에서 수신/프로세스가 없으며 원인은 미확인. 본 작업에서3000/3001을 대상으로 한 종료·재시작 명령은 없었고 임의로 재기동하지 않았다.
최종 git diff --check 통과. 추적 변경은 기존 페이서 지시서와 HANDOFF, ops 색인이고 새 진단 묶음은 미추적 상태. 기존 페이서 지시서는 수정하지 않았다. 제품 파일 변경·커밋·푸시·배포 없음.
HANDOFF 최종8180/8192 bytes, handoff-check 통과.

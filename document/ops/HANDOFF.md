# HANDOFF — 지금 상태 한 장

| 항목 | 값 |
|---|---|
| 담당 | **Claude Code**(11-30 Codex 토큰 소진 인계) |
| 갱신 | 11-30 동행 거리 구현·검증(Codex). |
| 브랜치 | `main2` · 지형 기본1배 |
| 마지막 배포 | 11-30 49ad1931 P200(Hosting). 운영 후보 ID·GLB SHA-256 3개 일치. |

## 진행 중

11-30 동행 거리(Codex) · 앞뒤 HUD·기존 Trail 위치 재사용.
계약22·quick1826·빌드·E2E1 통과. Chief 확인·미배포.

11-30 ▶ 잠금(Codex): 탭 즉시~running 비활성·펄스 정지. 계약22·시험15·빌드·실앱 E2E1 통과. 실폰 미확인·미배포.

11-30 P200 [이식 검증](20261111-rider15-app-integration/20261130-rider15-p200-reintegration-result.md) — MiniMax구현·Codex감리. SHA3일치, 계약7/0.
f8634a52·49ad1931 main2 푸시·Hosting 배포 완료(Codex). quick1826/0.
남음: 운영 왼손 엄지척 중 오른손목·실폰 통풍구 육안 확인.

11-30 접속 read: MiniMax 실측+중복제거 구현PASS, 접속봉우리 효과작음(에뮬레이터 빈 컬렉션). [09감리](20261119-firestore-read-audit/09-entry-read-review.md).
TTL백필(접속당 최대500) 제거 완료(Claude직접, quick1826/0·build·실앱E2E PASS). 공개목록 스냅샷 1문서(Functions·Rules·앱) 구현·검증 완료(fn307/0·emu8/8·quick1826/0·E2E). 배포 완료(29058922, 스냅샷 48행 생성). 다음: Chief 실기기 퍼블릭 목록·이름 확인, 콘솔 봉우리 비교. 밀집표시 091a7e19 배포. 게스트84→19요청(최근10·주행중 스냅샷), 완주 앱약20·하이라이트32→2(27c365ee 배포, 에뮬레이터 실측). 도로망 사용자별 묶음은 장래 검토(09 기록). 기존결함 ride-entry 5종 FAIL(오늘 이전부터) 별도 조사.

11-30 밀집표시(5명+4열) 14 감리PASS(Claude, MiniMax구현): [15감리](20261111-rider15-app-integration/15-dense-newborn-review.md). 전용36/0·실앱E2E1 PASS. 남음: 6명 실앱·실폰 미확인, MapView 경로길이 재계산, ride-entry 정착render 간헐. 커밋/배포없음.

표고터치보완완료(Codex): [기록](20261111-rider15-app-integration/20261129-elevation-touch.md). 표고탭 레일wake방지·숨긴레일자손터치차단. map264/0·build·lint PASS. 실폰미확인·미커밋/미배포.

**11-29 자원정책 첫 구현(Codex)**: Chief 측정선행금지·제안순실행지시. 표시30공통(60쿼리무시)·비주행예약취소/시작준비보존→UI좌표200ms→presence중복조회차단. [기록](20261111-rider15-app-integration/20261129-device-resource-strategy.md#실행-결과--11-29-codex). quick1799/0·build·의존방향·실앱E2E1 PASS. 전체화면60초실측/실폰미실행. UI/센서/저장/동기화보존·미커밋/미배포.

**11-29 LAN 주행 종료 복구·공용지침(Codex)**: 종료눌러도계속주행 제보·pause FPS0확인. LAN HTTP에서 crypto.randomUUID미제공 확인→종료기록예외→idle미도달 수정(rideRecordId신규·종료/인터벌2훅·App재시도가드). UI유지. [기록](20261111-rider15-app-integration/20261129-end-record-and-shared-guidance.md). 전용3·실앱E2E1(3·2·1/카메라/pause/resume/종료/결과)·quick1793/0·build PASS. LAN하나·임의UI변경금지·전체주행흐름검증 공용지침 반영. 종료재시도→실폰확인 남음. 커밋/푸시/배포없음.

11-29 시작/카메라복구는 [기록](20261111-rider15-app-integration/20261129-start-staging-regression.md): staging내부paused오판수정·E2E1·quick1790/0. 기존「pause완료」판정의시작검증누락/초기E2E실패보존. App은이후종료가드수정됨.
11-29 pause표시중단·6명관측은 [기록](20261111-rider15-app-integration/20261129-six-rider-and-pause.md): quick1789/0·WebGL0tick/0render·resume29.27fps. PC16GB5명+폰1명·센서없는폰발열미체감·순간튐원인미확정. 데이터/동기화정책유지.

**11-29 LAN 인증 해제(Codex)**: boxcycle-dc2df Auth authorizedDomains에 192.168.219.107만 추가(7→8, 기존7개 보존). 필드한정PATCH·관리API 재조회·LAN Origin SDK 설정API HTTP200 PASS. 사용자 데이터/Rules/인증/앱코드 변경 없음. [후속](20261111-rider15-app-integration/20261129-thermal-display.md#lan-인증-후속): 기존5000 서버 그대로 http://192.168.219.107:5000/?ridefps=30&fps=1 새로고침 후 로그인 재시도. 배포 불필요.

11-29 발열1·2·3 기본 구현/검증은 [기록](20261111-rider15-app-integration/20261129-thermal-display.md). 모바일30fps·비가시중지·재그리기억제·화면LOD, quick1786/0·peer25·WebGL검증. 후속은 위시작/종료회귀기록우선. 운영미배포·기존two-view변경보존.

11-29 자리배정 릴리스 [기록](20261111-rider15-app-integration/20261129-rider-seat-release.md).

11-28~27 완료·검증·미확인 원문은 [11-29 보존 기록](20261129-handoff-background.md), 그 이전은 [11-27 보존 기록](20261127-handoff-background.md).

## 다음 한 걸음

1. 지형OFF 1~6단계 배포(11-26)·[3D View 보고서](20261119-camera-terrain-follow/20261126-3d-view-report.md). 남은 것: 실폰(7단계)·Mapbox 토큰 주소 제한.
2. 중계 보드/장애 복구와 반응형·적응형 정책은 후속. Guest 감사는 매일 유지로 확정, 상시 Firestore 백업 유지.
3. 인터벌·이정표 실폰/실센서 확인, 반복 렌더링 스택 확보. 거리 안내·센서/RPM·관전 UID 수정은 로컬 커밋·미배포.

## Chief 결정 대기

- PR #22·지역 칩·Trail 탭 반짝임 Chief 폰 확인(11-06 일부 확인). 위치 저장 임계값 효과는 측정 5로 확인됨(분당 5.0·6.4).
- 그 밖: 2026-10-29 Chief 「한꺼번에 하자」: 간편 인터벌 01 감리·커밋 후 그때까지의 커밋 전부를 한 번에 푸시·Hosting 배포한다(배포 전 대상·범위 설명 후 실행, 적용 검증).

## 잊지 말 것

- **유럽 RTDB Rules는 별도 배포**: `firebase.json`이 아직 기본 인스턴스만 안다. `database.rules.json`을 바꾸면 유럽에도 임시 설정(`{"database":[{"instance":"boxcycle-dc2df-eu-rtdb","rules":"database.rules.json"}]}`)으로 배포한다 — 2차에서 firebase.json 다중 인스턴스로 바꿀 때까지.
- 순위 센서 조건 임시 완화는 **출시 전 서버 상수 true 복구** 필요([묶음](20261029-leaderboard-sensor-test/README.md), 체크리스트 §6).
- Firestore 백업이 꺼져 있다(2026-10-08 기준). 운영 데이터 삭제·이동은 Chief 승인 + 사전 스냅샷.

## 지킬 것

- **Chief 최종 접속 기준(11-29): PC·스마트폰 모두 http://192.168.219.107:5000 하나.** 사용자 안내에localhost/127.0.0.1혼용금지. 격리자동시험 내부루프백은 별개·운영접속금지. AGENTS.md/CLAUDE.md/상세작업규칙에같은지침반영.
- **UI 임의 변경 금지·주행 전체 흐름 검증**: 시작준비(paused전달)≠실제pause. 시작3·2·1→running→기존카메라선택→pause(FPS0)→resume→종료(idle/결과)까지 확인. 완료/실패/미실행 구분. Chief확인: pause시FPS0, 센서없는폰발열미체감. 다수동시주행튐원인/독립기기·센서비교는미확정.
- 타인의 변경 보존: `git restore`·`checkout -- .`·`clean`·`stash`·worktree·일괄 되돌리기 금지. 비추적 `.out/`·`cdbox.bat`은 손대지 않는다(`.out/` 안 폴더를 지울 땐 링크부터 끊는다 — 실제 node_modules 로 이어져 있다).
- imgman 서버(3000·3001) 종료 금지.
- 파일은 링크 대신 `Start-Process "<절대경로>"`. 사용자 명령: 모든 경로 절대경로·한 줄 독립 실행(11-22).
- 보고에 수행 agent 명시.
- 실행자 호출·게이트 명령·배포·환경 사실: [수퍼바이저 교대 플레이북](../reference/operations/261023-RTW-수퍼바이저-교대-플레이북.md) §3~§7. 화면 고정 항목: [Chief 지정 디자인 고정](../reference/product/261024-RTW-Chief-지정-디자인-고정.md).
- 옛 구역(10-24~25 묶음3~5 완료 기록, 배포 방법 복제본 절차, 포트 PID 기록)은 archive에 있다.

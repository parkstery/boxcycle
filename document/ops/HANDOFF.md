# HANDOFF — 지금 상태 한 장

| 항목 | 값 |
|---|---|
| 담당 | **Codex**(12-01 인수) |
| 갱신 | 12-19 Claude · 주행 미션. |
| 브랜치 | `main2` · 지형 기본1배 |
| 운영 웹 확인 | 12-12 읽기 조회 · index-CTqNsRpW.js · HTML SHA 3e1585bd, 로컬 빌드 일치. |

## 진행 중

12-19 Claude 주행 달력 052cf6c8 배포(고정111). 12-20 고스트 구현 완료·미커밋(시안 1Azu7o4s, 고정113): rides 문서 ghostKey·ghostTrack(50 m마다 초)·색인(userId·ghostKey·endedAt)+ghostTrack 색인 제외, 같은 키 바로 지난 주행, 설정 「고스트」. 검증 quick1906·e2e ride-ghost·ride-entry:57·pacer-solo·elevation-panel·new-road 통과, compact-controls 5건 기존 실패 추정. 다음: 커밋·푸시·indexes+Hosting 배포 승인.
12-19 Claude 주행 미션 bef3e226 푸시·Firestore Rules·Hosting 배포(운영 index-BUXD5U2X.js 일치, 시안 YWARtg8w, 고정112): userPrivate.rideMissions·calorie 쓰기 merge. 검증 quick1900·Rules 22/22·e2e ride-mission·ride-calendar·new-road·calorie-profile-sync·ride-entry:57·ui-redesign-batch3 통과. 미확인: 폰·회원 계정 버튼 줄.

앱 1차 진단(Codex, 12-12) · [결과/다음](20261212-app-health/03-review.md). 주행·적립 확인, 백업·연령/표지·시험 공백.
파일: 진단 묶음·인계·색인. 다음: 복구 정책→연령/표지→회귀시험·실폰. 코드/배포 변경 없음.

12-18 Claude 배포 완료(88ffe121, Hosting, 운영 번들 index-DVx94PIW.js 확인): 인터벌 반복 칩·완주 연출(고정109) + 새 도로 연출·숫자 결과 카드(고정110) + 두 연출 소리(12-18: 「효과음」 켰을 때만, 반복 소리는 IntervalCompleteCelebration 이 냄 — 12-19 배포 index-LMC4-f_n.js). 연출 상태는 NewRoadCelebrationStage(App 재렌더 시 activity 레이어 재계산 방지). 검증: quick1886·실앱 24 PASS·ride-entry 본 흐름 PASS(나머지 6건 기존 실패), ride-summary-compact 미완(9분 초과).
12-19 재미 구조(문서만): [아이디어 모음](../reference/product/261219-Spinatlas-재미-구조-아이디어.md) · Chief 결정 B→A→C·C1 개정(고른 미션 허용)·연속 7일 중 5일·성격 자동추천+변경·체급 가안 확정. 기능·순서 미확정.
12-18 푸시 게이트: 10-17 임시 부산물 8개+짝 3개 만료 30일 초과 → 코드 미사용 확인 후 삭제. 이전 배포 918f75d6(12-17, 다음 주행 카드 마커 오른쪽 등).

페이서 트레이너·라이벌·도전 **취소(12-11 Chief, 단조로움)** — 코드 되돌림 완료, 원래 2명 모드. [README](20261211-pacer-rival-challenge/README.md) · 라이더 윤곽선 **기본 켜짐**(12-11 Chief, 키 `rtw.riderToon.v2`) a58fa0c7 푸시·Hosting 배포.

주행 잠금 해제(Claude) · 창 닫기·새로고침 시 sendBeacon release. E2E5·fn319·quick1871 PASS. [기록](20261211-ride-lease-exit-release.md). 6300cd19 푸시·배포 완료(12-11 Functions activeRide → Hosting).

메뉴복구 [결과](20261210-menu-route-recovery.md) dda3cc58 커밋·미배포.

Chief 12-06 [확정 사항 반영](20261203-rider-social/12-design-reassessment.md) · Guest 관전 허용. 증빙4건 집계·상한 결정 대기. 기존 미커밋 코드 보존.

다인 비용 1단계(Codex): 밀집 Trail RTDB 16명 제한 77940777 운영 반영. 하향 20인 −18.3%·50인 −67.3%, 단위3·replay25·실앱 밀집 전체 주행1·빌드 통과. 기존 idle 추가 3프레임 실패, 실폰 전. [기록](20261119-firestore-read-audit/10-multi-rider-relay-design.md).

11-30 P200 [이식 검증](20261111-rider15-app-integration/20261130-rider15-p200-reintegration-result.md) MiniMax구현·Codex감리: SHA3·계약7·quick1826 통과. f8634a52·49ad1931 푸시·배포. 남음: 운영 엄지척 오른손목·실폰 통풍구.

11-30 밀집표시(5명+4열) 14 감리PASS(Claude, MiniMax구현): [15감리](20261111-rider15-app-integration/15-dense-newborn-review.md). 전용36/0·실앱E2E1 PASS. 남음: 6명 실앱·실폰 미확인, MapView 경로길이 재계산, ride-entry 정착render 간헐. 커밋/배포없음.

표고터치: [기록](20261111-rider15-app-integration/20261129-elevation-touch.md). 표고탭 숨긴 레일 터치 차단. map264/0·build·lint PASS. 실폰·배포 전.

12-03 완료 내역 [보존 기록](20261203-handoff-background.md) · 12-19 이전분 [보존 기록](20261219-handoff-background.md).

**11-29 원문**: [12-02 보존 기록](20261202-handoff-background.md).

11-28~27 원문 [11-29 보존 기록](20261129-handoff-background.md), 이전 [11-27 보존 기록](20261127-handoff-background.md).

## 다음 한 걸음

0. 라이더 소통: [검증 기록](20261203-rider-social/12-design-reassessment.md). Guest·실폰, 큐의 실제 마감·다인 비용 확인. 증빙 보류.
1. 지형OFF 1~6단계 배포(11-26)·[3D View 보고서](20261119-camera-terrain-follow/20261126-3d-view-report.md). 남은 것: 실폰(7단계)·Mapbox 토큰 주소 제한.
2. 중계 보드/장애 복구·반응형 정책 후속. Guest 감사 매일 유지. 상시 백업 방침이나 12-12 실제 예약 없음 확인.
3. 인터벌·이정표 실폰/실센서 확인, 반복 렌더링 스택 확보. 거리 안내·센서/RPM·관전 UID 수정은 로컬 커밋·미배포.
4. 12-02 비용 재검토(Codex). Scheduler 운영 8개, 31일 약 ₩672 유지 권장. 11월 PT Monitoring RTDB 송신 219MB·Firestore read 52.1만/write 7.1만. 기존 1,000명 모형 서울 단가·라이더 시간·전송 구조 정정. 후속 우선순위는 1·3·10명 RTDB 송신량과 Trail별 동행 라이더 시간 계측. 운영 쓰기·배포 없음.

## Chief 결정 대기

- PR #22·지역 칩·Trail 탭 반짝임 Chief 폰 확인(11-06 일부 확인). 위치 저장 임계값 효과는 측정 5로 확인됨(분당 5.0·6.4).
- 그 밖: 2026-10-29 Chief 「한꺼번에 하자」: 간편 인터벌 01 감리·커밋 후 그때까지의 커밋 전부를 한 번에 푸시·Hosting 배포한다(배포 전 대상·범위 설명 후 실행, 적용 검증).

## 잊지 말 것

- **유럽 RTDB Rules는 별도 배포**: `firebase.json`이 아직 기본 인스턴스만 안다. `database.rules.json`을 바꾸면 유럽에도 임시 설정(`{"database":[{"instance":"boxcycle-dc2df-eu-rtdb","rules":"database.rules.json"}]}`)으로 배포한다 — 2차에서 firebase.json 다중 인스턴스로 바꿀 때까지.
- 순위 센서 조건 임시 완화는 **출시 전 서버 상수 true 복구** 필요([묶음](20261029-leaderboard-sensor-test/README.md), 체크리스트 §6).
- Firestore 예약 백업 없음·PITR/삭제보호 OFF(12-12 조회). 운영 삭제·이동은 Chief 승인 + 사전 스냅샷.

## 지킬 것

- 짧은 시험: 퍼블릭 **입문경로5**(0.28km). [목록·이름](20261119-public-route-candidates/README.md).
- **단일 접속 기준(12-11 이더넷 IP 확인): PC·스마트폰 모두 http://192.168.219.108:5000 하나.** 격리자동시험만 내부 루프백 사용·운영접속금지.
- **UI 임의 변경 금지·주행 전체 흐름 검증**: 시작준비(paused전달)≠실제pause. 시작3·2·1→running→기존카메라선택→pause(FPS0)→resume→종료(idle/결과)까지 확인. 완료/실패/미실행 구분. Chief확인: pause시FPS0, 센서없는폰발열미체감. 다수동시주행튐원인/독립기기·센서비교는미확정.
- 타인 변경 보존. restore·checkout -- .·clean·stash·worktree·일괄 복원 금지. 비추적 .out/·cdbox.bat 보존(.out/ 삭제 시 node_modules 링크 먼저 해제).
- imgman 서버(3000·3001) 종료 금지.
- 파일은 링크 대신 `Start-Process "<절대경로>"`. 사용자 명령은 절대경로·한 줄 독립 실행.
- 보고에 수행 agent 명시.
- 실행자·게이트·배포·환경: [수퍼바이저 교대 플레이북](../reference/operations/261023-RTW-수퍼바이저-교대-플레이북.md) §3~§7. 화면 고정 항목: [Chief 지정 디자인 고정](../reference/product/261024-RTW-Chief-지정-디자인-고정.md).

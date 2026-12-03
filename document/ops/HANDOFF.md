# HANDOFF — 지금 상태 한 장

| 항목 | 값 |
|---|---|
| 담당 | **Codex**(12-01 인수) |
| 갱신 | 12-03 Codex. |
| 브랜치 | `main2` · 지형 기본1배 |
| 마지막 배포 | 12-03 ce9b9930 · index-Agl5pK5z.js · SHA 9A0BBD3990C0. |

## 진행 중

소통 Step 0 완료(Codex) · [묶음](20261203-rider-social/README.md).
다음 Chief §14 결정, Step 1 대기.

Trail(Codex): 공통 목록 Hosting 배포·SHA 대조. quick1864·UI2·구독 PASS, idle 실패.

지도: 펄스 합류 배포, E2E1·quick1866 PASS.

주간 순위 7e5dfa1c 배포. 순위8·주행1·빌드 PASS, 툴바12 실패.

3단계(Codex): 공개 Trail 40명·만석 시 같은 코스 직접 선택 구현. 38+6→2 승인, 좌석 재사용, E2E4·Functions307 PASS.
운영 배포·대조 완료(Codex): 함수 5개·Hosting·Firestore·양쪽 RTDB Rules, 전환 시 리스 0.

다인 비용 2단계 관전 42069fe3 운영 반영. 작업 큐 204 확인, 운영 과금 미계측.
라이더(Codex): 밀집 Trail Firestore 전체→16+요약. 단위14·replay25·빌드·실앱1 통과. RTDB 단절 시 개별 원본 유지 확인. `c64b909a` 운영 반영.

다인 비용 1단계(Codex): 밀집 Trail RTDB 16명 제한 77940777 운영 반영. 하향 20인 −18.3%·50인 −67.3%, 단위3·replay25·실앱 밀집 전체 주행1·빌드 통과. 기존 idle 추가 3프레임 실패, 실폰 전. [기록](20261119-firestore-read-audit/10-multi-rider-relay-design.md).

RTDB 데모(Codex·MiniMax): 10·20·50명→타인4명 구독 하향 −59·80·92%. [설계·재현](20261119-firestore-read-audit/10-multi-rider-relay-design.md).


비용분석(MiniMax Code): 11월 ₩394 완전 재현(6job→8job·184 count·무료 93 초과분 91). 스케줄 8종 필수성 판정. [문서](../reference/operations/261202-Firebase-비용-분석-Cloud-Scheduler와-스케줄-필수성.md). 코드·배포 없음.

배포(Codex): 871eb292·e0e7e36f·d9b2ae1f push, Functions 3개·Hosting 완료. SHA 일치·미인증 401.

접속 지연: 인증 대기, 미계측.
FINISH E안 배포(Codex). quick1853·빌드·운영 SHA 일치. Chief 실검 전.

검증: quick1855·서버307·동행 재생·격리 주행 전체 흐름/이름 수정 통과. 격리 RTDB 쓰기 거부 경고. 실폰 전.

MiniMax: 기계 작업만, Codex 감리.

계정 잠금(Codex) · 217a551c push·운영 배포.
E2E2·quick1843·함수307 PASS. 실기기 전.

동행 튐: 시계차 1.734초 보정 운영 반영. [실기록 2쌍과 누적 조사](../archive/261005-RTW-동행-위치-동기화와-반복진동-해결-결과보고.md).

퍼블릭 이름·닉네임 운영 반영. 입문 확대 6건 timeout 이력.

12-01 Fighting 1945bfb1(Codex) · Chief 절반 확인 · 5km 복원.
고개 돌리기·파이팅 main2 배포 · quick1843·E2E PASS.
P200 11클립 적용표 · 두 실기기 확인 전.
[교체·자세·동작](20261111-rider15-app-integration/261130-rider15-교체-자세-동작-정리.md).

11-30 ▶ 잠금(Codex): 탭 즉시~running 비활성·펄스 정지. 계약22·시험15·빌드·실앱 E2E1 통과. 실폰 미확인·배포.

11-30 P200 [이식 검증](20261111-rider15-app-integration/20261130-rider15-p200-reintegration-result.md) — MiniMax구현·Codex감리. SHA3일치, 계약7/0.
f8634a52·49ad1931 main2 푸시·Hosting 배포 완료(Codex). quick1826/0.
남음: 운영 왼손 엄지척 중 오른손목·실폰 통풍구 육안 확인.

11-30 접속 read: MiniMax 실측+중복제거 구현PASS, 접속봉우리 효과작음(에뮬레이터 빈 컬렉션). [09감리](20261119-firestore-read-audit/09-entry-read-review.md).
TTL백필(접속당 최대500) 제거 완료(Claude직접, quick1826/0·build·실앱E2E PASS). 공개목록 스냅샷 1문서(Functions·Rules·앱) 구현·검증 완료(fn307/0·emu8/8·quick1826/0·E2E). 배포 완료(29058922, 스냅샷 48행 생성). 다음: Chief 실기기 퍼블릭 목록·이름 확인, 콘솔 봉우리 비교. 밀집표시 091a7e19 배포. 게스트84→19요청(최근10·주행중 스냅샷), 완주 앱약20·하이라이트32→2(27c365ee 배포, 에뮬레이터 실측). 도로망 사용자별 묶음은 장래 검토(09 기록). 기존결함 ride-entry 5종 FAIL(오늘 이전부터) 별도 조사.

11-30 밀집표시(5명+4열) 14 감리PASS(Claude, MiniMax구현): [15감리](20261111-rider15-app-integration/15-dense-newborn-review.md). 전용36/0·실앱E2E1 PASS. 남음: 6명 실앱·실폰 미확인, MapView 경로길이 재계산, ride-entry 정착render 간헐. 커밋/배포없음.

표고터치: [기록](20261111-rider15-app-integration/20261129-elevation-touch.md). 표고탭 숨긴 레일 터치 차단. map264/0·build·lint PASS. 실폰·배포 전.

**11-29 원문**: [12-02 보존 기록](20261202-handoff-background.md).

11-28~27 원문 [11-29 보존 기록](20261129-handoff-background.md), 이전 [11-27 보존 기록](20261127-handoff-background.md).

## 다음 한 걸음

1. 지형OFF 1~6단계 배포(11-26)·[3D View 보고서](20261119-camera-terrain-follow/20261126-3d-view-report.md). 남은 것: 실폰(7단계)·Mapbox 토큰 주소 제한.
2. 중계 보드/장애 복구와 반응형·적응형 정책은 후속. Guest 감사는 매일 유지로 확정, 상시 Firestore 백업 유지.
3. 인터벌·이정표 실폰/실센서 확인, 반복 렌더링 스택 확보. 거리 안내·센서/RPM·관전 UID 수정은 로컬 커밋·미배포.
4. 12-02 비용 재검토(Codex). Scheduler 운영 8개, 31일 약 ₩672 유지 권장. 11월 PT Monitoring RTDB 송신 219MB·Firestore read 52.1만/write 7.1만. 기존 1,000명 모형 서울 단가·라이더 시간·전송 구조 정정. 후속 우선순위는 1·3·10명 RTDB 송신량과 Trail별 동행 라이더 시간 계측. 운영 쓰기·배포 없음.

## Chief 결정 대기

- PR #22·지역 칩·Trail 탭 반짝임 Chief 폰 확인(11-06 일부 확인). 위치 저장 임계값 효과는 측정 5로 확인됨(분당 5.0·6.4).
- 그 밖: 2026-10-29 Chief 「한꺼번에 하자」: 간편 인터벌 01 감리·커밋 후 그때까지의 커밋 전부를 한 번에 푸시·Hosting 배포한다(배포 전 대상·범위 설명 후 실행, 적용 검증).

## 잊지 말 것

- **유럽 RTDB Rules는 별도 배포**: `firebase.json`이 아직 기본 인스턴스만 안다. `database.rules.json`을 바꾸면 유럽에도 임시 설정(`{"database":[{"instance":"boxcycle-dc2df-eu-rtdb","rules":"database.rules.json"}]}`)으로 배포한다 — 2차에서 firebase.json 다중 인스턴스로 바꿀 때까지.
- 순위 센서 조건 임시 완화는 **출시 전 서버 상수 true 복구** 필요([묶음](20261029-leaderboard-sensor-test/README.md), 체크리스트 §6).
- Firestore 백업이 꺼져 있다(2026-10-08 기준). 운영 데이터 삭제·이동은 Chief 승인 + 사전 스냅샷.

## 지킬 것

- 짧은 시험: 퍼블릭 **입문경로5**(0.28km). [목록·이름](20261119-public-route-candidates/README.md).
- **Chief 최종 접속 기준(11-29): PC·스마트폰 모두 http://192.168.219.107:5000 하나.** 격리자동시험만 내부 루프백 사용·운영접속금지.
- **UI 임의 변경 금지·주행 전체 흐름 검증**: 시작준비(paused전달)≠실제pause. 시작3·2·1→running→기존카메라선택→pause(FPS0)→resume→종료(idle/결과)까지 확인. 완료/실패/미실행 구분. Chief확인: pause시FPS0, 센서없는폰발열미체감. 다수동시주행튐원인/독립기기·센서비교는미확정.
- 타인 변경 보존. restore·checkout -- .·clean·stash·worktree·일괄 복원 금지. 비추적 .out/·cdbox.bat 보존(.out/ 삭제 시 node_modules 링크 먼저 해제).
- imgman 서버(3000·3001) 종료 금지.
- 파일은 링크 대신 `Start-Process "<절대경로>"`. 사용자 명령은 절대경로·한 줄 독립 실행.
- 보고에 수행 agent 명시.
- 실행자·게이트·배포·환경: [수퍼바이저 교대 플레이북](../reference/operations/261023-RTW-수퍼바이저-교대-플레이북.md) §3~§7. 화면 고정 항목: [Chief 지정 디자인 고정](../reference/product/261024-RTW-Chief-지정-디자인-고정.md).

2026-12-03 **라이더 소통 계획 v3·Ontology / Claude Code**: v2 저장소 대조(문서 위치·담당·우선순위·배포·Trail 초대 대상·푸시/i18n 부재) 반영, Ontology 관전자·Trail 구독·§2.7 소통 등재. 코드 변경 없음, Chief 승인 대기. [묶음](20261203-rider-social/README.md).

2026-11-29 **자원정책 첫 구현 / Codex**: 비주행 표시취소·UI좌표200ms·중복조회차단·도로망 동일data/paint 생략·동일중심 상태유지. quick1799/0·build·실앱E2E1 PASS(결과정착후render0/지도이동재개). UI/센서/저장보존·후속미커밋/미배포. [검증·실패이력](20261111-rider15-app-integration/20261129-device-resource-strategy.md#실행-결과--11-29-codex).

2026-11-29 **커밋·디바이스 자원 전략 / Codex**: Chief 버튼복구확인 후 기존 보완1cb21912커밋(precommit lint오류0경고16). [통합전략 제안](20261111-rider15-app-integration/20261129-device-resource-strategy.md): 비주행0렌더·상태별 실행 정책→주행CPU/GPU/HUD→센서/통신/메모리·실폰 측정. 추가 제품 구현·푸시·배포 없음. 기존 타인 변경 보존.

2026-11-29 **LAN 종료 복구·공용 인계 지침 / Codex**: LAN HTTP UUID 미제공 대응·종료 예외 뒤 재시도 보완. 실제 시작/카메라/pause/resume/수동종료 E2E1 PASS, quick1793/0·build PASS·관련lint 오류0경고6. PC·폰 LAN 단일주소·임의UI변경금지·주행 흐름 회귀를 공용3문서 동일 반영. 실폰 재확인 대기·미커밋/미배포, [수정·검증·인계](20261111-rider15-app-integration/20261129-end-record-and-shared-guidance.md).

2026-11-29 **시작/카메라 회귀 복구 / Codex**: 시작staging의paused오판으로시작차단→실제일시정지만중단. 시작3·2·1/running·기존카메라메뉴/3번선택·pause/resume E2E1 PASS, quick1790/0·selector22·타입/build PASS. 기존UI해시동일·미커밋/미배포, [복구·증거](20261111-rider15-app-integration/20261129-start-staging-regression.md).

2026-11-29 **6명 관측·일시정지 표시 중단 / Codex**: PC16GB5명+폰1명 관측·원본 보존. pause 표시루프/동행source 보류·resume 최신적용, quick1789/0·WebGL0tick/0render·타입/build PASS. 로컬 미커밋·미배포, [결과·확인순서](20261111-rider15-app-integration/20261129-six-rider-and-pause.md).

2026-11-29 **스마트폰 표시 부하 절감 / Codex**: 모바일30fps·비가시루프중지·정지재그리기억제·동행화면LOD. quick1786/0·peer25·실제WebGL·build/lint PASS. 로컬 미커밋·미배포, [실행·검증·한계](20261111-rider15-app-integration/20261129-thermal-display.md).

2026-11-28 **카메라2 출발·엄지척 / Codex**: 로컬직접시험준비, 코드미커밋/Hosting미배포·Rules기본/유럽반영. [실행·확인순서](20261111-rider15-app-integration/20261128-camera2-and-thumbs-test.md). Chief가주행시험수행.

2026-11-27 **라이더 동작·출발3초 / Codex**: 911ca9fb까지 푸시·Hosting 완료, quick1729/0·전용출발E2E1/1·운영JS해시일치. 전체진입E2E미통과 이력은 릴리스 참조. 엄지척은 제안만 작성. [현재 인계](HANDOFF.md).

2026-11-22 **저비용 미커밋 정리 / Codex**: 완료 상태·절대경로 지침·기존 조사/도구 보존을 우선 처리. 지도 성능 3소스·2시험과 반응형/중계 구조의 새 구현은 후속이다. [현재 인계](HANDOFF.md). 아래 일자별 기록은 당시 범위를 보존한다.

2026-11-20 [Guest 읽기·운영 측정 후속](20261119-firestore-read-audit/05-guest-and-measurement.md): 5a5b3170 단일 함수 배포·운영 대조. web1584/0·서버307/0. 11-22 Chief가 매일 전수 감사 유지로 확정.

2026-11-19 [Firestore read 조사·2차 구현](20261119-firestore-read-audit/03-road-incremental-sync.md): 초기 로컬 검증 후 `112131aa` 커밋·대상 함수/Hosting 배포 완료. 실제FS411→재방문0·증분2+확인1은 에뮬레이터 수치. Guest 전수스캔·다인 비용은 남음.

2026-11-19 [퍼블릭 코스 추천·새 세션 인계](20261119-public-route-candidates/README.md): 8개국12후보·1차6개. 안내거리/설계목표 구분, 실제 경로·등록 미실행. Codex 문서 기록.

2026-11-19 [QC2·3 지형 추적](20261119-camera-terrain-follow/README.md): Codex 로컬 구현·검증. 최소 지상고·시야·anchor 보정, quick1156/0·실제WebGL800×360 확인. 건물 보류·Hosting4c1f2ef0 반영.

2026-11-19 [3D 부담 비교 도구](20261119-mobile-3d-investigation/implementation.md): Codex 로컬 검증. perflab 전환/버퍼 이력·riders OFF·mapcut 전환 보존·DPR1.5. Hosting4c1f2ef0 배포 완료, 흰화면 조사 보류.

2026-11-18 [주행 화면 표고 표시](20261102-ride-screen-layout/20261118-elevation-release.md): DEPLOYED `e0d2acfe`·Hosting(Codex). 무배경·미수신 축약/수동 재시도·공통 시종점 마커·하단 현재 표고. 원본 게이트/quick1563/0·커밋 사본 UI22/22·운영 번들 일치. 타 작업 미커밋 제외.

2026-11-10 [Spinatlas 전체 개발·서비스 진단](20261110-spinatlas-product-audit/README.md): Fable 지시서. 제품 가치·사용자 여정·시스템·운영·출시 검증·AI 개발 방식을 먼저 진단하고 근거 기반 로드맵을 제출한다. 진단 단계는 읽기 전용이며 Chief 선택 후 항목별 리팩터링. DeepSeek 코드 건강 초안은 별도 보존.

2026-11-04 [라이더 v2 상체 분절·디테일 재배분](20261104-rider-v2-upper-body/README.md): PLANNING·AWAITING_CHIEF. 헬멧 15.9%+손가락 6.3%가 판독 불가 영역 → 회수해 얼굴·어깨로 재배분, 상체 8본 스킨(안 C) 권장. 목표 tri 29,604→24,000·콜 14→11·자산 ≤210KB, 무릎 IK 불변. 코드·자산 변경 없음. **포즈 시안 추가**: [POSE-PREVIEW.md](20261104-rider-v2-upper-body/POSE-PREVIEW.md) — 만세·파이팅 가능(추가 본 0, 주먹 morph 1), 엄지 척은 엄지 본 2개 필요 + 360p에서 5px로 비가독(포토 모드 전용).

2026-11-03 [운영 비용 짜내기](20261103-cost-squeeze/README.md): AUDITED·결정 대기. 제곱형 비용 원천 L6 순위 rides 전체 훑기·L1 livePresence 전체 구독·L2 첫 화면 CG 구독(1만 명 추정 월 수천 달러). L2는 화면 영향 없음. Supervisor Claude Code.

2026-11-03 [전세계 지역 데이터 구조](20261103-global-geo-data/README.md): IN_PROGRESS. G1·G0.5(P1 1차·P2·P5)·G2·G3·G4 서버 배포(004e4261). 서비스·DB 하나+지역 표시(대륙·국가·ISO3166-2·quadkey), 거리순위=대표국가·정복/개척=도로위치, 도시 보류. 남은 것: 목록 지역 필터 화면, G5, 유럽 RTDB 2차. Supervisor Claude Code.

2026-10-29 [왼쪽 메뉴 정비](20261029-left-menu/03-audit-claude.md): COMMITTED·미푸시·미배포. Cursor 구현, Claude Code가 Codex에서 감리 인수. 인터벌 「사용」 알약 스위치+직접조절 시 프리셋 숨김(Chief A안). 묶음별 커밋 4b4f5427(지도아이콘100)·2264047e(미니맵접기102)·f2b1b882(메뉴). 관련UI 실패 9건은 HEAD 기존 실패.

2026-11-22 [일반 주행+인터벌 경로 거리 부족 안내](20261029-interval-route-hint/README.md): `baf65e9f` 커밋·미배포. 25km/h·0.1km 올림·고정48 흰창/확인1버튼, 시작 경고도 같은 기준. 실제 App 흐름·실폰 확인은 남음.

2026-11-20 [간편 인터벌 주행](20261029-quick-interval-ride/README.md): 01·01-B는 `9ff9b78f`로 배포. 목표거리=시간×25km/h×1.3·자동출발 없음. 간편 프로그램 완료 시 종료·실제 종료 지점까지 저장, 일반 주행은 자유 주행 유지. 이정표는 `542d04cb` 배포. 실폰·실센서는 남음.

2026-10-29 **트래픽저감1단계 DEPLOYED / Codex직접**: Chief새명시승인후78f0dd19+7483402a+78e30476정상훅origin/main2푸시·격리Hosting배포완료. 전체1449PASS/0FAIL·운영index+JS/CSS5개HTTP200/bytes/SHA256일치(index-BZ3jLtJM.js). [08릴리스](20261029-peer-cost-quality/08-traffic-release.md). 동일5Hz·정밀도·보간·D600보존, 로컬RTDB요청JSON−47.1%/upTCP−24.7%/down−21.7%·동일decoded상태(Rules/정지완주/재연결복구PASS). 운영청구절감률미측정·FS읽기/Functions불변·큰수신공백미해결. 구현설계검증푸시배포모두Codex직접/위임없음. 타UI dirty보존·Rules/Functions미배포. 다음Firestore위치fanout역할분리와운영원가귀속. 실행 C:\20.HDev\boxcycle\apps\web → node --test scripts/peer-sync/motion-delta-writer.test.mjs; https://boxcycle-dc2df.web.app 다음접속새로고침(지금육안테스트요구없음)。

2026-10-29 **트래픽저감1단계 구현완료/미배포·푸시자동승인차단**: Codex직접설계구현검증(위임없음),제품78f0dd19/계측보고7483402a로컬커밋. 동일5Hz·decoded상태·정밀도·D600보존delta update,동시/초기full·재연결/삭제복구. 실제demoRTDB Rules부정검사/표본40개상태동일/정지완주/재연결PASS. 요청JSON−47.1%/로컬상향TCP−24.7%/하향−21.7%(운영청구아님·FS읽기불변). 로컬전체게이트최종1449PASS/0FAIL(최초옛계측1+권한watchdog3실패후계약보정/권한재실행). 격리build PASS index-BZ3jLtJM.js대기,기존운영8101ead2유지. [07보고](20261029-peer-cost-quality/07-traffic-reduction-implementation.md). 자동검토사유=이번새코드의사설origin/main2푸시명시승인부족,우회없음. 다음Chief새저감커밋푸시+Hosting배포명시승인후정상push→준비config배포→운영hash대조. 실행 C:\20.HDev\boxcycle\apps\web → node --test scripts/peer-sync/motion-delta-writer.test.mjs (주소불필요)。

2026-10-29 **동행 표본시각 수정 DEPLOYED·트래픽검토완료**: 제품8101ead2/보고187ddf9c 정상훅origin/main2푸시·Hosting배포완료. 타UI dirty제외한git archive제품빌드, 전체1443PASS/0FAIL·spacing/selector20·격리capture3/build PASS. 운영index+JS/CSS5개HTTP200·SHA256/bytes일치(index-mDtgkiO9.js). [배포검증](20261029-peer-cost-quality/06-release-verification.md)·[품질보존검토](20261029-peer-cost-quality/05-quality-preserving-traffic-review.md). 합성6→1.2cm/실화면미확정·큰수신공백미해결. 동일5Hz변경필드update·FS위치fanout분리후보, 최적화미구현/절감률미확정. 첫pushnpm경로실패후정상PATH재실행PASS·훅우회없음. Functions/Rules불변·타작업보존. 실행 C:\20.HDev\boxcycle\apps\web → node --test scripts/peer-sync/motion-capture-timeline.test.mjs; 다음접속 https://boxcycle-dc2df.web.app 새로고침(지금육안테스트요구없음)。

2026-10-29 **동행 표본시각 수정 릴리스 승인·진행**: 제품8101ead2·거리/실제적분시각짝수정, 합성6→1.2cm(현장미확정), 75시험/spacing/빌드PASS. [해결보고](20261029-peer-cost-quality/04-solution-and-local-fix.md)·[품질보존 트래픽검토](20261029-peer-cost-quality/05-quality-preserving-traffic-review.md). 큰공백미해결·4초예측실험정지오차로미채택. Chief커밋푸시Hosting배포승인, 다른UI dirty제외한커밋소스로격리빌드중. RTDB200ms/FS4s/Rules/Functions불변, 최적화는검토만. 실행 C:\20.HDev\boxcycle\apps\web → node --test scripts/peer-sync/motion-capture-timeline.test.mjs; 운영배포후 https://boxcycle-dc2df.web.app 새로고침(현재배포완료아님)。

2026-10-29 **Chief휴식중·송신표본시각 결함 로컬수정/미배포**: 주행rAF원본거리에늦은송신시각을붙이는결함재현(40ms×5km/h=5.56cm). 원본거리·속도·적분시각함께읽어기존tSrv에반영(virtualRideSession/peerSyncDistanceSamplers/liveLocationSnapshot3파일). 수정전2FAIL→후3PASS, 동속실제함수재생6.0→1.2cm합성·그래프눈검수. peer75/spacing11+전환7+residual10/tsc/build/eslint/dep/tidyPASS. wire/200ms/FS4s/D600/외삽1.2불변. 큰공백미해결:격리4초예측+낡은FS차단은정속1.5cm지만공백중정지4.829m오차라제품미채택. 04-solution-and-local-fix.md·증거보존. Chief추가육안테스트/질문요구없음·실화면개선미확정·커밋푸시배포없음·타작업보존. 다음큰공백원인계측/장애표시복구정책별도결정. 실행 C:\20.HDev\boxcycle\apps\web → node --test scripts/peer-sync/motion-capture-timeline.test.mjs → node scripts/peer-sync/residual-peer-jitter-harness.mjs --scenario low5captureAge (주소불필요/기존5031유지)。

2026-10-29 **동행 비용·표시 품질 재검토 / 조사완료·구조제안 미채택**: [분석](20261029-peer-cost-quality/01-analysis.md). RTDB5Hz+FS4s 중복경로·Written호출·Rules읽기후보확인. spacing11/전환7/residual7·common-display PASS이나 stall 포함 residual 1.185/2.068/10.957m 판정제외한계 확인. 첨부1814원 전체의 동행귀속 미확정. 권고=경로별원가계측→전구간품질게이트→FS상시위치복제분리·RTDB위치유지→근처구독제한. 장애표시/폴백·구조는 Chief결정대상, 제품/Rules/배포/커밋푸시없음. 실행 C:\20.HDev\boxcycle\apps\web → npm run test:peer-spacing; npm run test:peer-common-display. 오프라인주소불필요, 실운영/실폰/새패킷·청구조회 미실행·기존dirty보존。

2026-10-29 [미니맵 접기·펼치기 단독 도안](20261023-ui-redesign/102-result-minimap-fold-icons.md): LOCAL_VERIFIED·미배포. 접힘지도만/펼침캐럿만·중앙정렬, RouteDock/28px/위치/aria/독립토글보존. 기존2시험·가로16상태·build/lint PASS·캡처눈검수. 고정29후속53/결정로그/상태보드갱신. 기존5031/dirty/증거보존·커밋푸시배포없음·실폰/실Firebase미실행. 확인 C:\20.HDev\boxcycle\apps\web → npm run dev:localhost -- --port 5031(기존재사용) → http://localhost:5031/ 새로고침·주행·미니맵접기펼치기.

2026-10-29 [지도 스타일 버튼 아이콘](20261023-ui-redesign/100-result-map-style-icons.md): LOCAL_VERIFIED·미배포. 위성/야외 글자→인공위성/접힌지도SVG20px·현재스타일표시, 토글/aria/카메라잠금 보존. Ego12상태·headless12상태·기존화면1·타입/lint/build PASS. Ego캡처timeout→headless캡처눈검수, space12종료·기존5031재사용. 고정52/결정로그/상태보드갱신·기존dirty보존·커밋푸시배포없음. 실폰/실Firebase미실행. 확인 C:\20.HDev\boxcycle\apps\web → npm run dev:localhost -- --port 5031(기존재사용) → http://localhost:5031/ 새로고침·오른쪽위아이콘클릭.

2026-10-29 **순위 서버 함수 재배포 후속 확인**: Chief 질문에 최신 release-audit 최종결과·배포로그 재대조, getLeaderboard+Hosting 배포PASS 확인. 앞선 문서갱신 후 별도릴리스가 완료되어 현황판/상태보드의 배포미확정을 완료로 정정. 순위 조회 시 조건불일치 캐시 무효화·기존 rides 재집계, 새 기록은 최대5분 캐시 반영. 수동 서버 재시작/기록 마이그레이션 불필요. 운영 회원 순위 통합은 미검증. 문서검사·diff검사 PASS, 제품시험 미실행(문서만).

2026-10-29 [현황판·상태보드·결정로그 정합 점검](../260928-RTW-현황판.md): 문서 갱신 완료. 최근10-23~29 코드/ops/Chief 고정 대조, 현황판 재작성·상태보드26행/신규5행·누락 결정9행 반영. 전체 기능 재감사·제품 변경·커밋푸시배포 없음. 최신릴리스36d0e0ed 커밋 확인, 푸시/Hosting/getLeaderboard 완료 근거 미확정은 별도 남김.

2026-10-29 [경로 생성 상단·하단 재배치](20261029-route-header-layout/README.md): LOCAL_VERIFIED·미배포. 제목/모드한행·삭제하단·지점66px·목표거리14px, 화면40PASS 후 영향분4PASS·buildPASS.

2026-10-29 [주행 기록·체험 속도 실제 창 축소](20261029-account-sensor-compact/README.md): LOCAL_VERIFIED·미배포, 계정520×250·체험420×211, UI25/빌드PASS.

2026-10-29 [순위 센서 조건 임시 완화](20261029-leaderboard-sensor-test/README.md): LOCAL_VERIFIED·미배포, 서버171/순위8/SSR4 PASS. 출시전 서버상수 true복구, 체크리스트§6.

2026-10-29 **주행결과 주소 상단행·일반텍스트 / 로컬검증완료·미배포**: Chief 기존색유지·첨부주소버튼모양/저장행이동지적. RideSummarySheet 입력편집보존·테두리/배경/라운드제거·항상버튼윗행·aria/title추가. 빈상태행제거/게스트안내간격보정으로444×194유지. [결과](20261029-summary-address/README.md). Playwright최종8PASS(신규6화면×짧고긴이름/편집저장), tsc/eslint/build/diffPASS. 최초게스트3FAIL46px→보정2px→최종0. 기존증거보존·커밋푸시배포없음·실폰/실Firebase미실행. 계정시안은520×251유지·기존#FFFFFF/#EEF3FC/#2457D6고정(계정제품미구현). 고정50추가. 확인 C:\20.HDev\boxcycle\apps\web → npm run dev:localhost -- --port 5031(기존재사용) → http://localhost:5031/ 새로고침·주행종료 또는 /scripts/ui-800x360/preview.html?state=summary.

2026-10-29 **前경로창 검증기록 커밋 / 계정창 축소 시안 대기**: Chief 커밋지시로 이전제품1fda2af0확인·독립검증기록/캡처c743b4b9커밋완료(푸시·배포없음). 첨부계정창925×405급→시안520×251.33px(면적약35%)·왼쪽164요약/오른쪽내용·기간/도로망/누적/마지막주행인라인/플랜/하단기능유지. [시안묶음](20261029-account-compact/README.md). 시안QA736/520/320너비3건overflow0/버튼가로잘림0·최근기록열닫기PASS(최초import경로실패→수정후PASS). 계정제품코드변경없음·Chief시안확인다음. inline C:\Users\kdrea\.codex\visualizations\2026\10\28\01a1833b-fe9f-7270-978e-b5b41d12fb04\compact-account-dialog.html, 리포mockups사본. 서버필요없이대화시안열기·마지막주행눌러확인.

2026-10-29 **경로 생성 창 축소 / Codex 재개 독립검증 PASS**: Cursor 구현완료 exit0·기존 Claude03검증/1fda2af0커밋 보존. Codex tsc·selector20·핵심Playwright8건(42초)·dep/tidy/diff PASS, 4가로228폭/50·46·30버튼/기능/실제MapView경계·새캡처 눈검수. [결과](20261029-route-popup-compact/04-review-codex.md). 첫wrapper검색명령 실패→직접실행 통과; Ego기존공간없음은Playwright전환. 실폰·실Firebase·emulator요구1건 미실행. 이세션 커밋푸시배포실행없음·5031유지. 확인 C:\20.HDev\boxcycle\apps\web → npm run dev:localhost -- --port 5031(기존서버재사용) → http://localhost:5031/ 새로고침·지도길게누름·아이콘탭/거리칩확인.

2026-10-28 **접힌 RouteDock LED 3배 / LOCAL_VERIFIED·미배포**: Cursor CSS2줄로지름8→24px, Codex독립4가로×idle/riding8상태24×24실측·내부7px보존·탭PASS, sensor-dock9PASS. [결과·감리](20261028-sensor-dock/07-result-led-size.md). 기존5031유지·커밋푸시배포없음. 확인 C:\20.HDev\boxcycle\apps\web → 서버없으면 npm run dev:localhost -- --port 5031 → http://localhost:5031/ 새로고침·접힌LED탭.

2026-10-28 **접힌 LED 24px / Cursor구현·Codex감리대기·미배포**: [결과](20261028-sensor-dock/07-result-led-size.md). `.route-dock__led` 8→24px 두 줄. 5031 HTTP200. 전수시험미실행.

2026-10-28 **센서 RouteDock 통합 / LOCAL_VERIFIED·미배포**: [최종감리](20261028-sensor-dock/03-review.md). Cursor구현·보완종료/Codex지시감리. 접힘·무경로흰/녹점멸LED→펼침기존접기캐럿+센서알약, 중앙센서제거·키보드포커스유지. 독립화면20·단위20·selector19·tsc/lint/build/dep/diffPASS. tidy기존188>186FAIL·Cursor1차계정/카메라간격FAIL범위밖·전체quick/실폰실센서미실행. baseline3179누락0/기존PNG변경0·기존dirty보존·커밋푸시배포없음·5031유지. 확인 C:\20.HDev\boxcycle\apps\web → 기존없으면 npm run dev:localhost -- --port 5031 → http://localhost:5031/ 새로고침·LED→센서설정. 초기30분예상초과(지연·감리보완). 다음Chief실폰/실센서확인·배포별도지시。

2026-10-28 [계정 버튼 오른쪽 위 정렬](20261028-edge-alignment/01-result.md): LOCAL_VERIFIED·미배포. 계정 화면/상태15·긴수치2·입력2·관련회귀5·build PASS. Chief 구현확인한 왼쪽 패널 유지, 재개 후 MapHud.css만 변경. 커밋푸시배포없음·5031재사용.

2026-10-28 [주행 거리·반달·설정·카메라](20261028-compact-controls/08-review-final.md): APPROVED/LOCAL_VERIFIED. Cursor구현·보완/Codex독립감리완료. UI90·카메라102·selector19·타입/lint/build/depPASS, tidy기존188FAIL·quick미실행. 증거11장全복구·2181보존. Chief실폰확인대기·커밋푸시배포없음.

2026-10-28 [주행 UI·인터벌·응원 구현](20261028-ui-moments/README.md): IN_PROGRESS. Codex 계획·감리/Cursor 구현·시험, v2 승인·기존 dirty 보존·미배포.

2026-10-28 [주행 UI·인터벌·응원 배포 완료](20261028-ui-moments/10-deployment.md): DEPLOYED. Hosting only·계기판20px 한행/인터벌검정25% 포함. 최신화면54 PASS·build/selector19/dep PASS. 운영 index200·로컬 바이트일치·연결JS/CSS5개 SHA256일치·제품소스544지문불변. JS index-BxrSOZ9X.js / CSS index-CHSjW9rI.css. 커밋푸시없음·기존서버유지. 기존증거10장 원본미복구/정련기존188>186/전체quick과거4실패후개별PASS는 아래인계유효. 확인 https://boxcycle-dc2df.web.app 새로고침→인터벌켜기→주행. 사용자중단기준8% 유지.

2026-10-28 [인터벌 반투명 검정 배경](20261028-ui-moments/09-result-interval-background.md): Chief 후속 지시로 검정25% 불투명도·글자 선명도 유지·안쪽6×8px/모서리8px. 관련6 PASS·고정31 갱신, 기존5031·미배포. 기존 증거10장 원본 미복구는 이전 인계 유효.

2026-10-28 [계기판 한 행 후속](20261028-ui-moments/08-result-single-row-hud.md): 왼쪽20px·6개 한 행·숫자18px·간격8px. 관련 화면5 PASS(4크기+긴수치), 기존5031·미배포. 작은 화면50% 강제제한 대체.

2026-10-28 [주행 UI·인터벌·응원 최종 감리](20261028-ui-moments/03-review.md): 제품 로컬 검증 완료·미배포. 화면54/빌드/타입/관련lint/selector19/의존 PASS. quick1430 PASS·4 FAIL→실패항목 개별 재검 PASS; 전체0FAIL 아님. 정련 exports188>186은 착수 baseline도188로 기존 문제. 검증 중 기존 PNG11장 덮어쓰기→1복구·10원본 미복구, 보존사고 미해결. 실제 제품 컴포넌트 캡처 evidence/final-screen, 지도·수치는 fixture. 실폰/실센서/음향청취 미실행. Cursor 모두 종료·기존5031 유지·커밋푸시배포 없음.

2026-10-28 [거리·방향 첫 진입 펄스5회](20261028-distance-entry-pulse/README.md): LOCAL_VERIFIED/미배포. 여기에서계속초기진입누락교정·일반거리탭같이적용. 단위146·UI4·selector19·빌드/의존PASS.

2026-10-28 [첫 지도 마지막 주행 종료점 우선](20261028-entry-last-ride/README.md): LOCAL_VERIFIED/미배포. 기록로딩후실제종료좌표우선·위치권한무관,없으면기존선택. 회귀36·셀렉터19·빌드/의존PASS.

2026-10-28 [종료 후 이어 가기 고도1,000m](20261028-terrain-fallback/02-result-end-overview.md): LOCAL_VERIFIED/미배포. 중심·정북·평면 유지, 화면높이/위도별1,000m줌 적용. 단위/effect11·실제Mapbox WebGL1·빌드/의존PASS.

2026-10-28 [지형 자동평면·종료2D](20261028-terrain-fallback/README.md): LOCAL_VERIFIED/미배포. 4Hz DEM/카메라 충돌감시·안정복귀·수동OFF존중, 종료지형/건물OFF·정북/pitch0. 단위·합성WebGL·UI개별PASS,연속브라우저묶음deadline실패는결과에분리기록.

2026-10-27 [맵 뷰 메뉴 통합](20261027-map-menu/README.md): LOCAL_VERIFIED/미배포. 계정 내 도로망·카메라6 아래3D로 통합, 고급·맵 뷰 제거. UI26·지도156·DOM1 최종PASS.

2026-10-24 10:14 KST [카드 삭제·인라인 유지 배포 완료](20261023-ui-redesign/27-result-inline-history-finalize.md): 3c3ba02c 푸시·Hosting 완료, index-BDb2hU8r.js 등 운영5자산 SHA256 일치. 단위1354/화면24/실앱8 PASS. 묶음3 지시28 Cursor 구현 중, 결과29·로컬 비교 대기.
2026-10-24 10:09 KST [인라인 유지·카드 삭제 마감](20261023-ui-redesign/27-result-inline-history-finalize.md): Chief 인라인 확정, panel 연결 제거·고정10 등록. 단위1354/화면24/실앱8/정련·구조 PASS, 커밋·푸시·승인된 호스팅 배포 단계. 다음 묶음3 지시28.
2026-10-24 08:4x KST [호스팅 배포·지시 24 착수](HANDOFF.md): 16ab066c 호스팅 배포(운영 번들 index-DmTMAA6G.js 일치). openclaw gateway 종료, firebase.route-list-qa.json 삭제(Chief). [지시 24](20261023-ui-redesign/24-task-entry-card-history.md) 카드 삭제·주행 기록 연결 Cursor 실행 중 — 끝나면 감리→커밋·푸시·배포(B 는 inline). [Codex 프롬프트](20261023-ui-redesign/23-first-prompt-codex-20261024.md) 갱신.
2026-10-24 07:55 KST [Chief 지정 조작부 되돌리기](20261023-ui-redesign/22-result-chief-revert-controls.md): PASS. 녹색 원형 시작·아이콘 일시정지 복원, 주행 중 지도 조작 유지, 순위 칩 원형 아이콘, 잠금 시험 「Chief 고정」. [고정 목록](../reference/product/261024-RTW-Chief-지정-디자인-고정.md) 신설·AGENTS/CLAUDE/플레이북 연결. 화면23·단위1354·실앱 ride-entry 7/7(재실행)·batch2-live PASS. 묶음1·2와 함께 커밋.
2026-10-23 22:35 KST [Supervisor 인계](20261023-ui-redesign/13-handoff-next-supervisor.md): 묶음1/2 LOCAL_VERIFIED·Chief화면확인대기, 미커밋/미배포. 서버/보존파일/검증증거/후속순서 정리, [첫 프롬프트](20261023-ui-redesign/14-first-prompt-next-supervisor.md) 작성.
2026-10-23 [MENU·경로 목록 묶음1](20261023-ui-redesign/05-review-batch1.md): LOCAL_VERIFIED/Chief화면확인대기. Cursor구현·Codex감리, DeepSeek/GLM 공통무료한도 후 미완 인수. [시안비교](20261023-ui-redesign/comparison-batch1.html),단위1353/서버169/실앱8 PASS,화면17 PASS·기존실패1.5020/미배포.
2026-10-23 [수퍼바이저 교대 체계](HANDOFF.md): 채택. Chief — Claude Code·Codex 가 토큰 한도에 따라 수퍼바이저 교대. 시작·끝은 [HANDOFF.md](HANDOFF.md), 절차는 [교대 플레이북](../reference/operations/261023-RTW-수퍼바이저-교대-플레이북.md). 디자인 캔버스는 리포 [mockups](20261023-ui-redesign/mockups/)가 원본.
2026-10-23 [전체 화면 디자인 변경](20261023-ui-redesign/README.md): IN_PROGRESS. 시안 16장 Chief 승인, 3장 배포·2장 부분. 묶음 1(MENU·경로 목록)부터. 결정 대기 2건.
2026-10-23 [순위 칩·순위판·결과 순위 줄](20261023-leaderboard/05-result-glance.md): DEPLOYED. 5ab00ad6. Cursor 구현·Claude 감리(수정 2). 상위20·위아래3 함수 배포. tsc/단위1353/서버169/e2e:ride 7/7 PASS.
2026-10-23 [맵 뷰 다이어트](20261023-mapview-diet/03-result.md): DEPLOYED. 649045b0. Spinatlas Dark·스타일칩·시점·줌·장소이름 제거. Cursor 구현·Claude 감리(의존방향·export 교정).
2026-10-23 [리더보드 1단계·계정 패널](20261023-leaderboard/01-plan.md): DEPLOYED. getLeaderboard(센서 주행·세계·주/달/전체)·리더보드 시트·계정 패널 재설계·km 소문자·디자인 규칙.
2026-10-23 [관리자 지표](20261023-admin-dashboard/01-plan.md): DEPLOYED·Chief 확인. getAdminDashboard·관리 시트.

2026-10-22 [코드 정련](20261022-code-tidy/README.md): APPROVED. 안쓰는 export 446→186·반복 549→18줄·CSS −1,345줄·큰파일 3개 축소, pre-push 「코드 정련 래칫」 게이트 추가(생존 4/4). tsc/lint/단위1341/e2e7 PASS. 배포.

2026-10-22 [적용수단·한행·두줄30](20261020-ui-800x360/04-review-30.md): DEPLOYED(main2 0ec14853·Hosting·운영 번들 문구 확인). 자동탐색 적용수단 파랑·두모드 수단/재생/삭제 한행·offered 두줄·팝업폭 고정. 브라우저17/거리146/selector19/타입/build/lint PASS. 기존5002·커밋/푸시/배포없음·Chief확인대기.

2026-10-22 [다섯위치·미디어버튼29](20261020-ui-800x360/04-review-29.md): LOCAL_VERIFIED/커밋푸시완료. main2 c7ee09ba. 출발/W1/W2/W3/도착 복원·하단왼쪽재생·우하단독립원형버튼. 브라우저14/거리145/selector19/타입/build/lint PASS. 배포없음·기존5002·실제폰Chief확인대기.

2026-10-22 [거리·방향 즉시출발28](20261020-ui-800x360/04-review-28.md): DEPLOYED. main2 a55fb50a·Hosting·운영4파일SHA일치. 출발미지정 긴누름 즉시지정/임시마커·출발버튼제거/요청안내반영. 단위1340·거리145·브라우저4·타입/build/lint PASS. 실제폰Chief확인대기.

2026-10-22 [연속 방향 재탐색25](20261020-ui-800x360/04-review-25.md): LOCAL_VERIFIED/Chief 재확인 대기. direction 긴 누름이 일반 위치선택으로 빠지는 회귀 교정. 실제API adapter/잔액·일반모션·연속생성 검증, 거리144/브라우저3/타입/lint/build PASS. 실제 신고 누름길이 미확정·5002 유지, 커밋·배포 없음.

2026-10-22 [거리 자동생성·재시작24](20261020-ui-800x360/04-review-24.md): LOCAL_VERIFIED. 23 방향보관대기→방향 클릭 자동생성, 삭제 후 거리 탭에서 기존 출발 버튼 재사용. 실제hook profile/늦은응답 교정·거리144/브라우저14종 분할/타입/lint/build PASS. 기존5002 유지, 검수5000만 종료. 커밋·배포 없음.

2026-10-22 [거리·방향 유도23](20261020-ui-800x360/04-review-23.md): LOCAL_VERIFIED. 거리 확정 원2펄스·거리+방향 후 기존 수단 표시/순차2사이클·수단 클릭 탐색. 거리144/브라우저13종 분할/타입/lint/build PASS. localhost5000 새로고침·실제폰 확인 대기, 커밋·배포 없음.

2026-10-22 [방사 화살표·중단 인계22](20261020-ui-800x360/04-review-22.md): LOCAL_VERIFIED. 사용량 한도 중단 후12화살표 최종검수·스타일 차분전환 복원 교정. 거리143/실제MapView3/타입/lint/build PASS. 실제폰 확인 대기·커밋/배포 없음.

2026-10-22 [지도 길게누르기·UI 릴리스18](20261020-ui-800x360/05-release-18.md): DEPLOYED. main2 e7fd5acf·Hosting·운영4파일 일치. 일반 위치선택500ms·메뉴/이동/확대 차단·계기판/주소 포함. 단위1335 PASS. 개발서버 종료·3000 유지. 실제폰 확인 대기.

2026-10-22 [계기판 외곽선13](20261020-ui-800x360/04-review-13.md): LOCAL_VERIFIED/Chief 외관 확인 대기. 박스 배경 제거·글리프 키라인·하늘색/초록. 3폭/3상태 시험 PASS·캡처 확인, 배포 없음. localhost5002.

2026-10-21 [운영 새로고침·재배포12](20261020-ui-800x360/04-review-12.md): DEPLOYED. Chief 새로고침미실행설명으로조사종료·추가UI수정0. 문서63630d67 main2병합/푸시·기존UI재배포/운영4파일일치. 이미열린운영화면새로고침필요. https://boxcycle-dc2df.web.app

2026-10-21 [경로 팝업 압축11](20261020-ui-800x360/04-review-11.md): DEPLOYED/Chief 실제폰검수대기. main2 cbe552b1·Hosting·운영4파일일치. 수단 즉시생성/삭제 하단/탭 제목오른쪽21px·드래그충돌교정. 단위1323/UI22/경로142 PASS. https://boxcycle-dc2df.web.app

2026-10-21 [경로·주행 UI09~10](20261020-ui-800x360/04-review-10.md): DEPLOYED/Chief 실제폰검수대기. main2 2c982ccc·Hosting·운영4파일일치. 경로두탭/주소전용170×54/우하단34px센서·주행바. 단위1323/UI20/실지도2 PASS. https://boxcycle-dc2df.web.app

2026-10-21 [Mapbox 툴 제거08](20261020-ui-800x360/04-review-08.md): DEPLOYED. main2 4aae5ed9·Hosting·운영4파일일치·800×360 버튼DOM0 PASS. 지구본/나침반제거, 하단지표/저작권유지. 단위1321PASS. https://boxcycle-dc2df.web.app

2026-10-21 [지도 중심 UI 릴리스07](20261020-ui-800x360/05-release-07.md): DEPLOYED/Chief실기기검수대기. main2 ae646df9·Hosting성공·운영4파일일치. 주소단일면24px/두행85px/5행157px·비노출에지·상단계기. web1319/브라우저14+최종실지도1 PASS. https://boxcycle-dc2df.web.app

2026-10-20 [UI 이전 우선 릴리스](20261020-pre-ui-release/04-review-01.md): DEPLOYED. 코드5f012a52·검수문서8706ae91 원격main2반영. Hosting/Rules/함수4성공,web1319/서버132/Rules1/운영bundle3바이트일치PASS. 새UI제외.

2026-10-20 [미니맵 좌상단 캐럿](20261020-minimap-dock-swap/04-review-03.md): LOCAL_VERIFIED/Chief화면확인대기. 24px/‹접기·›펼치기/캐럿·RouteDock위치고정,터치·키보드/폰가로3종·타입·lint PASS. localhost5000,배포없음.

2026-10-20 [신규 도로 릴리스](20261020-new-road-display/02-task-02-release.md): IN_PROGRESS. Chief커밋·푸시·병합·배포승인. 날짜형식/긴선분/새기록삭제경로보완, Functions132·Rules실제에뮬레이터PASS. 분리소스빌드·main2병합·선택배포진행.

2026-10-20 [신규 도로 표시 복구](20261020-new-road-display/04-review-01.md): LOCAL_VERIFIED/Chief 실제계정확인대기. 종료시빈서버값덮어쓰기·positive미반영·최근범위이동누락교정, 기존취득일+trace복원. Node94/React시트1(2폭)/build/lint오류0·기존40경고/diff PASS. localhost5000강력새로고침, 배포·커밋·푸시없음.

2026-10-19 [Guest·위치·Ready Ride 배포26](20261019-guest-lifecycle/04-review-26-release.md): DEPLOYED/Chief사용확인대기. main2 d22c0492원격반영·Functions12/Rules/Hosting성공. web1295/서버127/독립32 PASS,운영인트로·API204/401·Google4/문서2227보존. 매일03:15KST Guest정리활성. https://boxcycle-dc2df.web.app

2026-10-19 [위치 선택 디자인25](20261019-guest-lifecycle/04-review-25.md): LOCAL_VERIFIED/Chief디자인확인대기. 내위치·기본위치/아이콘/파랑·아웃라인/220×162카드·44px버튼. 단위26/DOM1/selector19/lint/build·12상태PASS. 주소추적중지·redirect초안제거. localhost5004확인,배포없음.

2026-10-19 [Ready Ride 복구23](20261019-guest-lifecycle/04-review-23.md): LOCAL_VERIFIED. demo5004자동경로API누락·최초거리선택만하던UI·잔액미확인0경합교정. 실제SDK/Mapbox2/3/5/10km4 PASS(16.8s),잔액1/selector19/lint/build/diff PASS. 5004강력새로고침후확인. Cursor CLI ENOMEM→Codex직접. 운영변경·배포없음.

2026-10-19 [Guest localhost5000 실패22](20261019-guest-lifecycle/04-review-22-localhost5000.md): 원인확인. 운영Firebase를사용하는5000이 미배포guestActivityHttp(OPTIONS404)를호출. 시험주소127.0.0.1:5004에서 실제SDK최초진입/새로고침동일UID1 PASS·selector19 PASS. 우회변경·운영배포없음.

2026-10-19 [Guest 재개·환경복구21](20261019-guest-lifecycle/04-review-21-resume.md): LOCAL_VERIFIED/TEST_READY 유지. 기존채팅 최종완료 확인·회귀29 PASS·diff exit0, demo localhost5004 복구/GET200·Auth/Firestore/RTDB 확인. 제품변경·운영재삭제·배포·커밋/푸시없음. Chief직접확인·운영범위검수/배포 잔여.

2026-10-19 [Guest 수명·고아 정리](20261019-guest-lifecycle/README.md): IN_PROGRESS. 수행 Cursor(web06)·GLM-5.3(서버/Rules07) 병렬, Codex감리05. 운영Google4+Guest1/개인1978·공용192보존·고아FS17/RTDB2정리완료. core7·로그아웃2 PASS, 실제Rules7 PASS/고아발견1 FAIL, hook 만료안내경합 재작업. 배포없음.

2026-10-18 [위치18](20261017-entry-location/04-review-18.md): Chief 두버튼UI복원, 별도위치사용제거. 단위·DOM36/실앱button2·한국도착/selector19/타입/lint PASS, 커밋·배포없음.

2026-10-18 [위치17](20261017-entry-location/04-review-17.md): localhost차단복구회귀+초기카메라취소교정, 로컬PASS/Chief확인대기. 단위35/브라우저/selector19/lint/build, 배포없음.

2026-10-18 [위치16](20261017-entry-location/04-review-16.md): 운영 신고 조사, 실패후 재시도복구 로컬PASS·운영반영대기. 개인기기실패원인미확정, 단위33/브라우저1/selector19/lint/build PASS. 커밋·배포없음.

2026-10-18 [위치 선택15b](20261017-entry-location/04-review-15b.md): 요청한 두 줄 버튼·중복 제거·파란 테두리 반영, 로컬 APPROVED/Chief 확인 대기. 배포 없음.

2026-10-15 진행79: 콜로세움 약간 오른쪽 프레이밍, 카메라 서쪽으로 0.0017도 이동/zoom15 유지. 지시 document/ops/20261013-face-redesign2/02-task-79.md.

2026-10-15 최신78: 실제 첫 지도 로마콜로세움주변zoom15·명시지역우선 6a1d5e6 커밋·APPROVED/Chief화면확인대기. 검수 document/ops/20261013-face-redesign2/04-review-78.md. 공개정사영상도로구도·실Mapbox엔진5경우/marker0/geo0/자유이동·회귀6·타입/lint/selector18/build PASS. 서울실데이터유지,실타일/실기기미검증,push/배포없음.

2026-10-15 최신77: 인증대기를연결실패로오표시하던UI버그교정 f20450a 커밋·APPROVED/Chief확인대기. 검수 document/ops/20261013-face-redesign2/04-review-77.md. 수정전busy/error없음실패재현, 수정후실App fixture8전환·React렌더4·selector18·타입/lint/build·수집105 PASS. 실제OAuth/실주행미검증,push/배포없음.

2026-10-15 최신: 교정76 콜로세움 수직 위성영상 dbab829 커밋·APPROVED/Chief확인대기.74지도위치방식·75조감도영상대체. 검수 document/ops/20261013-face-redesign2/04-review-76.md. 공개원본직접확인·브라우저5크기fixture/CTA/실패시서울차단·타입/lint/selector17/build PASS.5014,온라인영상,push/배포없음.

2026-10-15 교정75 진행: Chief 요구는 실제 콜로세움 지역 사진 배경. 74 지도카메라 방식은 요구 오해로 대체. 로컬 사진 고정·직접 캡처 검수, 지시 document/ops/20261013-face-redesign2/02-task-75.md.

2026-10-15 최신: 인트로74 로마 콜로세움 위성 배경 d4d7ec0 커밋·APPROVED/Chief확인대기. 검수 document/ops/20261013-face-redesign2/04-review-74.md. 5폭Mapbox투영·실앱위성/CTA/로그아웃·타입/lint/selector17/build PASS. 실지도외관·실기기미검증,5014유지,push/배포없음.

2026-10-15 최신: 지도 배경 앱 인트로72·E2E진입보정73 1f5f14d 커밋·APPROVED/Chief확인대기. 검수: document/ops/20261013-face-redesign2/04-review-73.md. 6화면·실앱9·helper10·selector17·수집105·타입/lint/build PASS. 로컬main2/5014, 실지도·실기기미검증, push/배포없음.

# ops — 에이전트 작업 창구

2026-10-20 [800×360 UI 개선](20261020-ui-800x360/README.md): IN_PROGRESS. Chief 기준크기·순차구현 승인. GLM-5.3-Flash 계기판/주행제어 → Cursor 진입/목록/설정/빈상태, Codex 감리. 기존 dirty 보존, 배포 없음.

2026-10-18 [인트로 후속03](20261018-intro-blend/04-review-03.md): APPROVED/Chief확인대기. LongCat HTTP500후 Chief승인 Cursor패치·Codex감리. 좌상단브랜드·곡선로고1회회전·인증전2버튼/인증후HUD,3화면/상태전환/build/lint/selector19 PASS. 기존106파일보존·배포없음.

2026-10-18 [인트로 두 레퍼런스 결합](20261018-intro-blend/README.md): APPROVED/Chief 디자인 확인 대기. LongCat초안·Codex마감, 실제지도6크기/키보드콜백3/selector19/build/lint PASS. 기존81파일보존, [최종감리02](20261018-intro-blend/04-review-02.md), 로컬5000·배포없음.

2026-10-18 [기존 lint16 정리](20261018-lint16/README.md): APPROVED. LongCat 시험4파일 수정·Codex [감리01](20261018-lint16/04-review-01.md). 전체lint 오류0/기존경고40·시험17·build PASS, 기존72파일 해시 보존. 커밋·push·배포 없음.

2026-10-18 [Spinatlas 브랜드·A안 인트로](20261018-spinatlas-brand/README.md): APPROVED/Chief 화면 확인 대기. OpenCode LongCat 구현·재작업, Codex [최종감리02](20261018-spinatlas-brand/04-review-02.md). build·변경소스lint·selector19·4뷰포트/콜백 PASS, 전체lint 기존16오류. 로컬5000, 배포 없음.

2026-10-17 현재위치2초비행 [검수14](20261017-entry-location/04-review-14.md) 로컬PASS,실측2008.9ms. Chief체감대기·배포없음.

2026-10-17 현재위치1초비행 [검수13](20261017-entry-location/04-review-13.md) 로컬 PASS. 초기로마 유지·실제Mapbox1006.8ms 상승/이동/하강·회귀36/selector19/build PASS. Chief체감 대기, 배포 없음.

2026-10-17 초기 콜로세움 [검수12](20261017-entry-location/04-review-12.md) 로컬 PASS. 인트로부터 기본 지역zoom15, 지구본 연출 제거. 회귀33/Edge카메라/selector19/lint오류0/build PASS. Chief 화면 확인 대기·배포 없음.

2026-10-17 직접 위치 허용 [검수11](20261017-entry-location/04-review-11.md) 로컬 PASS. 중간 확인 제거, 최초 클릭→브라우저 허용→지도 이동. 회귀32/실제Edge·Mapbox카메라/selector19/lint/build PASS. Chief 화면 확인 대기, 배포 없음.

2026-10-17 실제 위치 공유 동의: [지시10](20261017-entry-location/02-task-10.md) IN_PROGRESS. Chief가 설정 안내 alert를 거부해 지시09 승인 철회. GLM-5.3이 공유 동의·native 허용/차단 복구·현재 위치 결과 연결 구현, Codex 검수. 배포 없음.

2026-10-17 현재 위치 버튼 보조문구·클릭 안내: [검수09](20261017-entry-location/04-review-09.md) APPROVED / Chief 화면 확인 대기. GLM-5.3 구현·Codex 검수, 시험22/selector19/lint/build PASS, 배포 없음.

2026-10-17 위치 차단 두 선택지: [검수08](20261017-entry-location/04-review-08.md) APPROVED / Chief 화면 확인 대기. GLM-5.3 구현·Codex 검수, 회귀29/selector19/lint/build PASS. 차단 해제 후 재시도 지원, 로컬 반영·배포 없음.

2026-10-17 첫 진입 위치 승인 후 미이동: [검수07](20261017-entry-location/04-review-07.md) 로컬 회귀 교정 PASS. 지연 승인·카메라27/selector18/lint/build PASS, Chief 실기기 확인·운영 반영 대기. 커밋·푸시·배포 없음.

2026-10-17 첫 진입 인증·위치 호스팅 배포: main2 5cb0679, https://boxcycle-dc2df.web.app. 권한별·폰 검수는 아직.

2026-10-17 [첫 진입 인증·위치 통합](20261017-entry-location/README.md): IN_PROGRESS. Chief 승인, 인트로 게스트/로그인→지구본→위치 권한별 현재 위치/콜로세움. 이전 2초 자동 전환 대체. Cursor 구현·Codex 검수, 배포 없음.

2026-10-17 [인트로 자동 전환](20261017-intro-auto-transition/README.md): SUPERSEDED. 최신 [첫 진입 인증·위치 통합](20261017-entry-location/README.md)으로 대체. 2초 타이머는 채택하지 않고 당시 구현·검증 기록만 보존한다.

2026-10-17 [인트로 배경 선요청](20261017-intro-preload/README.md): APPROVED/Chief 확인 대기. Cursor 구현·Supervisor 검수: 빌드·원본/빌드 URL 대조·브라우저 선요청/총1건 재사용·문서검사 통과. 기본 Cursor/한국어 지침 반영. 배포 없음.

2026-10-15 최신창:41 Chief통과,결과42/43 [감리43](20261013-face-redesign2/04-review-43.md) APPROVED/Chief확인대기。CSS余白/테두리/단위대비·보조수치wrap,지도없는browser1/page1순차8상태PASS,face-redesign2/5013유지。

2026-10-15 최신창:40 Chief통과,센서41 [감리41](20261013-face-redesign2/04-review-41.md) APPROVED/Chief확인대기。체험선택표시/강조/余白정리,単一browser/page順次검수,face-redesign2/5013유지。

2026-10-15 최신창: 콤팩트캐럿40 [감리40](20261013-face-redesign2/04-review-40.md) APPROVED/Chief확인대기.왼쪽정렬·44→24px·여백0,CSS4선만·DOM48/실제15 PASS,face-redesign2/5013유지。

2026-10-14 최신창: 이중캐럿/위아래동반패널38/39 [최종감리39](20261013-face-redesign2/04-review-39.md) APPROVED/Chief확인대기.텍스트모드button제거·위치위/거리아래펼침/접기·값보존.48DOM+실제15·141테스트 PASS,face-redesign2/5013유지.

2026-10-14 최신창: 위치/거리모드別화면34~37 [최종감리37](20261013-face-redesign2/04-review-37.md) APPROVED/Chief확인대기. 두중간토글제거·거리›진입/‹위치선택복귀·공통삭제.32DOM+실제15상태·141테스트 PASS,face-redesign2/5013유지. 이전33디자인미채택.

2026-10-14 최신창: 경로 탐색 모드별접기30~33 [최종감리33](20261013-face-redesign2/04-review-33.md) APPROVED/Chief확인대기. 두패널한행토글44px·값보존·펼침후배치·내부스크롤해소. face-redesign2/5013유지.

2026-10-14 최신창: 경로생성 [감리29](20261013-face-redesign2/04-review-29.md) APPROVED·Chief확인대기.입문28 Chief통과,face-redesign2/5013유지.

2026-10-14 최신창: 입문행간추가축소 [감리28](20261013-face-redesign2/04-review-28.md) APPROVED·Chief확인대기. face-redesign2/5013유지.

2026-10-14 최신창: 입문 [감리27](20261013-face-redesign2/04-review-27.md) APPROVED·Chief확인대기.두목록26 Chief통과,face-redesign2/5013유지.

2026-10-14 최신: face-redesign2 두목록추가밀도 [감리26](20261013-face-redesign2/04-review-26.md) APPROVED·Chief확인대기.5013유지.

2026-10-14 최신창: 내경로/퍼블릭줄간격·행밀도 [감리25](20261013-face-redesign2/04-review-25.md) APPROVED·Chief확인대기. face-redesign2/5013유지.

2026-10-14 최신창: 내경로22 Chief통과,퍼블릭23/24 [감리24](20261013-face-redesign2/04-review-24.md) APPROVED·Chief확인대기. face-redesign2/5013유지.

2026-10-14 최신창: 계정20 Chief통과,내경로21/22 [감리22](20261013-face-redesign2/04-review-22.md) APPROVED·Chief확인대기。face-redesign2/5013유지。

2026-10-14 최신창: face-redesign2 계정compact2컬럼 [감리20](20261013-face-redesign2/04-review-20.md) APPROVED·Chief확인대기. 5013유지,계정19단열대체.

2026-10-14 최신창: 메뉴18 Chief승인, 계정19 [감리19](20261013-face-redesign2/04-review-19.md) APPROVED·Chief확인대기. face-redesign2/5013 유지, 다음창피드백후.

2026-10-14 메뉴 한 창 완료: face-redesign2 [감리18](20261013-face-redesign2/04-review-18.md) APPROVED, Chief 확인 대기. Muse 구현·Supervisor 독립 검수, 5013 실행 중. 다음 창은 피드백 후.

2026-10-14: face-redesign2 [UI 균형 수정안17](20261013-face-redesign2/17-proposal-ui-balance.md) 추가. Chief 검토 후보, 구현 전. 기존 묶음에 이어 기록한다.

| 항목 | 내용 |
|------|------|
| 문서 유형 | **메타** — `ops/` 묶음 색인. 폴더마다 한 줄 |
| 독자 | **chief** · AI |
| 최초 작성 | 2026-09-28 |
| 상태 | **SoT** — 묶음을 열거나 닫을 때 이 표를 함께 고친다 |
| 연결 문서 | [현황판](../260928-RTW-현황판.md) · [문서 지침 §8.4](../260509-BOXCYCLE-문서-생성-및-수정-지침.md) |

> `ops/` 는 Supervisor(Codex) ↔ Developer(Cursor AI·CLI 기본)의 공식 파일 기반 업무 창구다. OpenCode는 Chief가 명시 요청할 때만 GLM-5.3으로 사용하며 불가 시 Cursor로 돌아온다. 기존 릴레이 기록도 보존한다.
> chief 는 [전체 상태판](PROGRESS.md)과 아래 묶음 표로 현재 상황을 확인한다. 폴더 안의 지시서·보고서는 에이전트용이다.

## 역할과 handoff

1. **Chief**: 요구와 제품 방향을 전달하고 중요한 결정·최종 완료를 승인한다. AI 사이의 파일을 복사해 전달하지 않는다.
2. **Supervisor (Codex)**: 요구를 분석해 범위, 완료 조건, 검증 방법, 승인 필요 여부를 지시에 적고 상태를 `READY_FOR_DEVELOPMENT`로 둔다.
3. **Developer (기본 Cursor AI·CLI / 명시 요청 시에만 OpenCode GLM-5.3)**: 지정된 지시 파일을 읽고 그 범위만 수행한다. 실제 변경 파일, 실행한 검증과 결과, 실패·미완·범위 밖 발견을 별도 결과 파일에 적는다. 승인 대상이 발견되면 구현을 멈추고 `BLOCKED`로 보고한다.
4. **Supervisor**: 결과 문서뿐 아니라 Git diff와 검증 근거를 확인한다. 합격이면 `APPROVED`, 부족하면 이유와 완료 조건을 별도 재지시 파일에 기록해 `REWORK_REQUIRED`로 둔다. 완료 보고는 Chief에게 직접 한다.

이 역할은 **새 작업의 기본값**이다. 기존 Claude 묶음의 파일명·도메인 규율·증거는 해당 기록을 읽을 때 그대로 유효하다. 종료된 묶음에 남은 자동 대기 명령은 재가동을 뜻하지 않는다.

## 새 작업 묶음

`YYYYMMDD-주제/`를 만들고 `README.md`에 목적, 현재 상태, 최신 지시·결과·검수 링크와 다음 행동을 적는다. 규모에 맞춰 `00-brief.md`, `01-plan.md`, `02-task-01.md`, `03-result-01.md`, `04-review-01.md` 등을 **필요한 만큼만** 만든다. 기존 묶음의 이름은 바꾸지 않는다. 작업 지시는 담당자, 허용·금지 범위, 완료 조건, 검증 명령, 보고 경로, Chief 승인 조건을 명시한다. 지시와 결과와 검수는 서로 다른 파일로 남기고, 재작업은 다음 번호의 파일로 이어 이전 기록을 덮어쓰지 않는다. 일반 작업은 묶음의 최종 결과만 남긴다. 별도 완료 보고서가 필요한 작업은 [문서 지침 §8](../260509-BOXCYCLE-문서-생성-및-수정-지침.md)에 따라 `document/archive/reports/`에 한 편 작성한다. 작업 지시에 [02-rules §8](20261017-dev-byproducts/02-rules.md) 문장을 넣는다.

## 상태와 승인

`PLANNING` → `READY_FOR_DEVELOPMENT` → `IN_PROGRESS` → `DEVELOPMENT_DONE` → `UNDER_REVIEW` → `APPROVED` → `CLOSED`가 보통 흐름이다. 결정 대기는 `AWAITING_CHIEF`, 재작업은 `REWORK_REQUIRED`, 진행 불가는 `BLOCKED`를 쓴다. 모든 단계를 기계적으로 거칠 필요는 없다. [PROGRESS.md](PROGRESS.md)는 현재 작업·담당·단계·Chief 승인 여부·마지막 검수·막힘·다음 일을 보여주는 상태판이며, 상세 이력은 작업 폴더에 둔다.

Supervisor는 아키텍처, 도메인 경계, 데이터 모델, Firestore·RTDB·Firebase Rules, 외부 API, 의미 있는 비용, Public Trail 동기화 구조, 기존 공용 인터페이스, 대규모 이동, 기존 기능 의미, 요구 해석 또는 작업 범위의 큰 변경을 **구현 전에** Chief에게 올린다. 일반 작업의 사소한 판단은 Supervisor가 처리한다.

## 실행·Git

2026-10-17 Chief 변경: 기본 실행은 Cursor이다. 아래 과거 Muse·교대 표현보다 이 지시가 우선하며, 새 지시당 기본 Cursor 실행 한 번을 사용한다. OpenCode는 명시 요청 시에만 GLM-5.3으로 사용한다.

새 지시 한 건마다 기본 Cursor 실행 한 번으로 제한한다. 모델·교대·모바일 검수는 [협업·감리 계약](../reference/operations/261009-RTW-개발에이전트-협업-감리.md)을 따른다. `agent -p --workspace C:\20.HDev\boxcycle "document/ops/<묶음>/<지시파일>을 읽고 지시된 범위만 수행한 뒤 결과 파일을 작성하라"` 형태로 실행하고 종료 코드와 출력을 확인한다. 실제 옵션은 로컬 `agent --help`에서 확인한다. 무한 대기 릴레이는 기본 실행 방식이 아니다. Git 브랜치·커밋·푸시는 [개발 워크플로](../reference/operations/260719-개발-워크플로-브랜치-커밋-게이트.md)와 해당 작업 지시의 제한을 따른다. 다른 작업의 변경은 섞지 않는다.

## 규칙 (요약)

1. 새 묶음은 `YYYYMMDD-주제/` 로 열고 폴더 `README.md` 에 「지금 할 일」을 둔다. 이 표에 한 줄 추가.
2. 종료가 확정되면 현재 표와 PROGRESS에서 빼고 [종료 색인](../archive/README.md)에 결과와 위치를 남긴다. APPROVED는 CLOSED와 다르다. 종료 시 [02-rules §6](20261017-dev-byproducts/02-rules.md) 정리.
3. 종료된 폴더는 **코드·스킬·명령이 그 경로를 가리키지 않을 때만** `archive/ops/` 로 옮긴다. 가리키면 제자리에 둔다.

## 진행·대기 묶음 (2026-11-14 정리 기록)

| 폴더 | 상태 | 무엇 | 결과·입구 | 이동 |
|---|---|---|---|---|
| [20261018-intro-blend](20261018-intro-blend/README.md) | **APPROVED** · Chief 확인 대기 | 좌상단브랜드·곡선로고·인증후컨트롤 | [검수03](20261018-intro-blend/04-review-03.md) | 기존감리02보존·배포없음 |
| [20261018-spinatlas-brand](20261018-spinatlas-brand/README.md) | **APPROVED** · Chief 화면 확인 대기 | Spinatlas 표시·A안 인트로, LongCat 구현·Codex 감리 | [최종감리02](20261018-spinatlas-brand/04-review-02.md) | 로컬5000·배포 없음 |
| [20261013-face-redesign2](20261013-face-redesign2/README.md) | **AWAITING_CHIEF** · 검수58 통과 | 디자인수정 완료·병합83079c3·quick1066 PASS | [검수65](20261013-face-redesign2/04-review-65.md) | 실기기/실인증/실주행 검증 별도 |
| [20261009-mobile-design-collaboration](20261009-mobile-design-collaboration/README.md) | **DESIGN_ACCEPTED** · 코드 작성 금지 | 스마트폰 우선 디자인·Muse / Cursor 협업 체계, 코드 작성 금지 | [디자인 초안](20261009-mobile-design-collaboration/17-design-preparation-sensor.md) · [인계 검수](20261009-mobile-design-collaboration/04-review-01.md) | — |
| [20261006-account-deletion](20261006-account-deletion/README.md) | **APPROVED** · functions 배포 대기(Chief) | 계정 탈퇴 기능 | [계획](20261006-account-deletion/01-plan.md) · [검수 15](20261006-account-deletion/04-review-15.md) | — |
| [20261006-camera1-presets](20261006-camera1-presets/README.md) | **DEVELOPMENT_DONE** · Cursor · 검수 대기 | 카메라 1번 경로전체/500m/20m · 위성 기본 | [지시 11](20261006-camera1-presets/02-task-11.md) · [결과 11](20261006-camera1-presets/03-result-11.md) | — |
| [20261006-hud-clock-map-controls](20261006-hud-clock-map-controls/README.md) | **APPROVED** · 커밋 완료 (잔여: 카드↔시계) | 시계 HUD 우하단·맵 상시 + Mapbox 제자리·카드 비킴(06-4) | [지시 06-4](20261006-hud-clock-map-controls/02-task-06d.md) · [결과 06d](20261006-hud-clock-map-controls/03-result-06d.md) | — |
| [20261006-saved-route-integrity](20261006-saved-route-integrity/README.md) | 03 **APPROVED**(배포 대기) · 04 A PASS · 05(B 재작업) **DEVELOPMENT_DONE** · 미커밋 | 퍼블릭 신청 지문 오거절·「내 경로로 저장」 미완주 기록·이어달리기 대상 교체 | [지시 03](20261006-saved-route-integrity/02-task-03.md) · [지시 04](20261006-saved-route-integrity/02-task-04.md) | — |
| [20261006-route-modal-public-badge](20261006-route-modal-public-badge/README.md) | **APPROVED**(지시 01·02) · 미커밋, Chief 실기 확인·커밋 승인 대기 | 경로 선택 창 — Public 배지·등록자 우측·공개 시 창 전환 | [검수 01](20261006-route-modal-public-badge/04-review-01.md) · [검수 02](20261006-route-modal-public-badge/04-review-02.md) | — |
| [20261006-calories-resume](20261006-calories-resume/README.md) | **APPROVED** · origin/main2 반영 완료 · Chief 사용 확인 대기 | 칼로리 계산 변경·단일 재개 대상 유지 | [18 검수](20261006-calories-resume/18-review-supervisor.md) · [24 push 완료](20261006-calories-resume/24-result-remote-push.md) | 사용 확인·종료 대기 |
| [20261006-saved-route-readability](20261006-saved-route-readability/README.md) | **APPROVED** · origin/main2 반영 완료 · Chief 사용 확인 대기 | Edge 내 경로 글자 가독성 | [03 검수](20261006-saved-route-readability/03-review.md) | 사용 확인·종료 대기 |
| [20261005-ride-map-controls](20261005-ride-map-controls/README.md) | **APPROVED** · 맵 제어·고도 검수 완료 · origin/main2 반영 완료 · Chief 사용 확인 대기 | 카메라 아래 맵 제어·축척 왼쪽 고도 | [09 고도 검수](20261005-ride-map-controls/09-review-camera-altitude.md) | Chief 사용 확인·종료 대기 |
| [20261005-product-value-name-calories](20261005-product-value-name-calories/README.md) | **AWAITING_CHIEF** · 조사·검토 완료, 제품 변경 아님 | 제품 동기·새 이름·칼로리 근거 조사와 제안 | [02 조사·제안](20261005-product-value-name-calories/02-result-and-proposal.md) | 제품 변경 미실시 |
| [20261005-document-system](20261005-document-system/README.md) | **APPROVED** · Supervisor 검수 PASS, Chief 최종 종료 승인 전 | 문서 체계 정리·상태보드 입구 유지 | [03 검수](20261005-document-system/03-review-document-system.md) | Chief 종료 승인 전 |
| [20261003-focus-read-spike](20261003-focus-read-spike/README.md) | **APPROVED** — main2 fast-forward 통합 완료(로컬) · push·배포 미실시 | 앱 foreground 복귀만으로 발생하는 Firestore read spike 조사·저감 | [21 최종 승인](20261003-focus-read-spike/21-review-final-approval.md) · [23 통합 결과](20261003-focus-read-spike/23-result-merge-main2.md) | — |
| [20261002-public-trail-traffic-followup](20261002-public-trail-traffic-followup/README.md) | **AWAITING_CHIEF** — TASK-02R 검수 APPROVED, 배포 후 운영 1/2명 입력 대기 | Public Trail 트래픽 후속 — phase-aligned 측정 준비 | [08 재작업](20261002-public-trail-traffic-followup/08-result-phase-aligned-measurement-rework.md) · [09 검수 PASS](20261002-public-trail-traffic-followup/09-review-phase-aligned-measurement-rework.md) | — |
| [sync-relay](sync-relay/INSTRUCTION.md) | **PLANNING**(기존 대기) · S4-4 재개 보류 | 동행 위치 동기화. 활성 지시 없음 | 후속 계획: [동행 지연과 경쟁 판정](20260927-peer-competition/260927-RTW-동행-지연과-경쟁-판정.md) | 불가 — `apps/web/scripts/peer-sync`·e2e·`/싱크지시` 가 경로 사용 |
| [20260923-minimap](20260923-minimap/HANDOFF.md) | **PLANNING**(기존 대기) · 보류01·02 | 미니맵·HUD 재배치. 지시04까지 병합 후 중단 | 보류01(배경에 실제 지도) 완료 2026-10-07. 남은 일: 보류02 | 가능(종료 시) |
| [20260927-peer-competition](20260927-peer-competition/README.md) | **PLANNING**(기존 미착수) | 경쟁 판정 분리·느낌 보정의 기존 미착수 계획 | [계획](20260927-peer-competition/260927-RTW-동행-지연과-경쟁-판정.md) | 재개 시 새 지시 |

2026-11-14 정리 기록: 검수 완료·종료 결과 10건을 이 표에서 분리하고 [완료 기록 색인](../archive/README.md)에 남겼다. `APPROVED` 는 `CLOSED` 와 다르므로 CLOSED 로 단정하지 않는다. 당시 남은 19건은 Chief 확인·배포·검수·계획 단계였으며, 최신 활성 상태는 HANDOFF를 따른다. 종료 작업과 옛 relay 이력은 [완료 기록 색인](../archive/README.md)에 있다. 코드·시험·스킬이 경로를 사용하는 종료 묶음은 제자리에 보존하지만 현재 작업으로 표시하지 않는다.



# 11-29 HANDOFF 이전 작업 보존

**11-28 추월 툭툭·각도요동·두화면 간격 어긋남(Claude Code, 미커밋)**: (1) 툭툭/요동=옆이격 「최대감속」 제어가 20/30ms 섞인 PC 프레임에서 진입·진출부 방향꺾임 26회 뒤집힘(실앱 기록 ±7.3°) → 임계감쇠 스프링(ω6, 가속≤1.5, 1/60s 소단계), 불규칙프레임 회귀시험(배포본 FAIL 확인). 앞뒤 speedCv 0.01~0.03 정상. (2) 간격 어긋남: 제품 하네스 repeatPass AFTER 0m·BEFORE(나=지금/동행=과거) 1.6~2m 유지 재현 → 서버시계 「불확실」이 다음 offset 표본까지 무기한 유지되는 결함 수정(3초 자동 해제)+FPS패널(?fps=1)에 「동행 표시 지연·서버시계」 줄. Chief 현장: 툭툭 해소·진입/진출 좌우 흔들림 남음 → (3) 목표차선이 순간 속도차로 정해져 1초마다 ±0.4~0.75m/s 출렁임에 좌우전환 3~8회 재현 → 판단속도 평활(τ1.5s)·진입경사 확대·한 추월 안 목표 단조(나란해지기 전 바깥만/지난 뒤 안쪽만)·진행추월 2m 이력(확실히 느려지면 즉시 놓음) → 전환 1회. 회귀시험 추가(수정 빼면 5회 FAIL 확인). quick 1766/0·tsc·lint·tidy 통과. 간격 어긋남 가설 미확정.

**11-28 엄지척 흐름 변경·hi 복원(Claude Code, 커밋·푸시·Hosting 배포 완료)**: 추월당하는(느린) 쪽만 👍(빠른 상대가 3m뒤~앞10m), 추월자는 [👍][👋] 응답(reply는 재응답 없음). hi=LookHi_Left/Right 복원(P194: V3.0_master 절차 바이트 재현 후 keep에 추가, 동작파일 917→1,224KB, rider.glb 불변). 리그 hi는 몸통 포함·골반/다리 불변.
검증: nearby 17·Rules에뮬 2·리그 hi 2·rider15-rig 14 PASS, quick 1758/0, tsc·lint·dep·tidy·build·peer replay 통과, 에뮬 2인 실앱 전체흐름+양화면 손인사 캡처 확인. 11-28 Chief 승인으로 database.rules.json(kind·reply) 기본·유럽 RTDB 배포, 운영 규칙 재조회로 반영 확인. 이어 Chief 지시: 방향은 실제 비켜간 쪽(옆이격 offset→overtakeThumbsRuntime.lateralSideOfPeer, 모르면 기본 왼쪽/반대쪽). 두화면 방향 반대 일치 시험·에뮬 2인 RTDB side(left 👍 / right 👋) 확인, quick 1759/0. 이어 Chief 11-28: (1) 손목·팔꿈치 기형=앱이 뼈만 적용·rider.glb에 팔 보정모프 없음 → 동작파일 도착 시 그 모델로 리그 교체(swapRig, LOD2 유지)+제스처 모프 적용(개수 일치시만), 모델 수정 불필요. (2) 추월 툭툭=옆이격 등속 켜짐/꺼짐으로 프레임당 방향 5~7° 꺾임 → 옆 가속도 1.5m/s² 제한, 7↔5km/h 꺾임≤1.2°/frame 시험. quick 1762/0. Chief 커밋·푸시·배포 지시: 508a7e8b(다른 세션, 손목 위치·크기 트랙)·e33fa0fe(코드·Rules)·4dbfbca5(문서) main2 푸시(원격 SHA 일치, pre-push 첫 시도 실패·재시도 통과, 원인 미확인), deploy:hosting 완료, 운영 index JS·rider-gestures SHA 로컬 일치. 다음: 운영 새로고침 후 실폰·2인 확인.

**11-28 추월겹침·엄지척누락(Codex)**: Chief 두화면실제제보. root원인: 전원중심선·fresh2초와최대발신12초불일치. 엄지척이력/저상대속회귀와표시전용옆이격분담수정중.
파일: overtakeThumbs/Registry/UI freshness, MapView/App/새riderPassingMotion·회귀. 사용자실주행직접, 브라우저시험금지. 기존27파일보존·커밋/배포없음.
11-28 06:55 Claude Code 인수 검산(Codex 06:37 이후 정지): 추월3·저속재생6·옆이격9·출발선1·엄지1·계약7·지형4 PASS, peer replay 전체 통과, tsc -b·변경lint0·의존방향 통과·vite build 성공, quick 1749/0. 남은 것: Chief 두화면 실주행 확인→커밋·푸시·Hosting(승인 필요).
11-28 Chief 실주행: 옆비켜가기 OK(비켜갈 때 동행 툭툭 튐은 후속), 엄지척 단추 안 뜸 → Chief 결정으로 추월 판정을 근접 진입으로 교체(Claude Code): lib/ride/nearbyThumbs.ts(10m 진입 0.5초→8초 표시, 12m 밖 10초=떠남, 동일상대 30초, 최근접1명), 옛 overtakeThumbs.ts·추월시험2개 삭제, nearby-thumbs.test.ts 11/11(사보타주 확인). quick 1751/0·tsc·lint·dep·tidy·build 통과. 임시 진단장치는 모두 제거. 2인 e2e는 주행시작 단계에서 막힘(카운트다운 후 헬퍼 미갱신 추정, 미조사). 다음: Chief 두화면 확인→커밋·푸시·Hosting 승인. [저속수정](20261111-rider15-app-integration/20261128-overtake-button-low-speed-fix.md)

**11-28 카메라2 출발·엄지척 테스트준비(Codex)**: staging정지·카메라2/모델/체크출발선ready후3초. 준비/주행동일곡선으로출발점프방지·20초준비실패처리. 추월버튼8초·실제팔동작/상대알림·RTDB수신자전용전송구현.
검증: 추월3·리그1·출발선1·계약22·peer replay19·권한/실제송수신1 PASS. quick1733/1 후지도fixture보완248/0. 기존경고16. Chief직접주행지시로실앱재검중단(직전3숫자누락시험실패). [실행명령/테스트포인트](20261111-rider15-app-integration/20261128-camera2-and-thumbs-test.md). 미커밋·Hosting미배포, 새Rules기본/유럽배포완료. 최종빌드·정련·의존방향·변경lint PASS, Chief테스트가능.

**11-27 바퀴·커브·출발3초 배포(Codex)**: main2 911ca9fb까지 푸시·Hosting 완료. 바퀴 속도·테이퍼 반폭13.5m/반경6.37m·전신 롤 속도/가속도 제한·3→2→1 후running 반영. 서버/Rules 변경 없음.
검증: quick1729/0·진입계약22·타이머2·전용실앱1/1(800×360)·빌드/lint오류0. 운영HTML/JS2종200·로컬SHA일치. 최초전체진입2/8·6실패 후 전용만재검. [릴리스/실패경위](20261111-rider15-app-integration/20261127-rider-motion-release.md). 다음: 운영 새로고침·출발/커브 실폰 확인(안쪽편차3.58m).

**11-27 엄지척 제안(Codex)**: 추월 동행 이름+👍 잠시 표시→1탭→상대쪽 제스처/상대알림 권장. 좌우클립각2.708초 존재, 현주행리그와이벤트전송은미구현. [제안](20261111-rider15-app-integration/20261127-overtake-thumbs-up-proposal.md). 통신/Rules/비용 설계는후속결정.

**11-27 rider15 Hosting(Codex)**: main2 eee3d1e4 푸시·배포 완료, quick 1719/0. 운영 JS·GLB 3종 HTTP 200 및 빌드 해시 일치.
Hoods ±0.2°·몸통 원본 궤적 복원. 전용18/18·기존64/64. 다음: 실폰. [동작 계획](20261111-rider15-app-integration/20261127-rider15-posture-and-motion-plan.md).

**11-27 rider15 V3.0(Codex)**: Chief DEV 화면 정상 확인·기본 rider15 전환 지시. 후보 `20261127-160608-8767e93a`·rider14 롤백 보존. 전용16/16·기존64/64·quick1717/0·빌드/lint 통과.
다음: 실폰·30명 프레임 시간 비교, 주행 조건별 자세·상체 모션은별도 작업. [보고서](20261111-rider15-app-integration/20261127-v3-integration-progress.md).

**11-27 푸시·Hosting(Codex)**: fa7af6b3 원격·Hosting 배포 완료. 게이트 1715/0, HTTP 200·운영 JS와 로컬 동일·세계 지도 문구 확인.
첫 게이트 브라우저 3건 시간초과 → 개별3/3, 전체 재실행 통과. 다음: 실폰·실주행 확인.

이전 작업 상태·검증·미확인 사항은 [11-27 보존 기록](20261127-handoff-background.md)에 원문 보존.


## 인계 당시 11-29 기록

**11-29 자리 배정 구현(Codex, 최종 검사 중)**: UID 4자리·표시거리 변화 판단·1초 판단/4초 유지·완만 복귀, 기존 스프링/진단/엄지척/마커 계약 보존. 파일: riderPassingMotion.ts·FpsPanel.tsx(열 메타데이터)·기존13개 UID fixture·30명 재생/사보타주.
다음 명령: apps/web에서 tsc·변경 eslint·test:quick·peer 5종·루트 tidy/dep. 전용34/34(기존13+엄지18+신규3), 일반/4m 밀집 30명 통과·사보타주6종 검출. 새 변경 후 tsc/lint/quick/tidy 재검. 기존 two-view-order-metrics.json 변경 보존, 커밋/푸시/배포 금지.

**11-29 추월 자리배정 재설계(Claude Code)**: 11-28 묶음 674f8514 푸시·Hosting 배포(운영 JS 해시 일치; bash npm 래퍼 고장→PATH 앞 nodejs로 push). Chief 결정: ①실측→②「추월 이벤트」 대신 「자리 배정」(ID 기본자리·겹칠 때만 옆자리·최소 유지·표시위치 기반·두화면 일치), 추월 후 천천히 원래 자리. 지금 ①: 임시 진단(riderPassingMotion recordPassingFrame + FpsPanel 「추월기록 저장」, 미커밋·확인 후 제거) → Chief 2인 추월 후 Downloads\passlog-*.json 분석. **실측 원인**: Registry.getOvertakeEvidence 가 rAF 프레임시각(timeOrigin+now)과 수신 Date.now를 섞어 `age>=0` 판정 → 5Hz 수신마다 한 프레임 「낡음」(907중 109) → 옆이격 목표가 현재위치로 바뀌어 급제동, 0.3초마다 몸방향 1.5° 톱니(양 화면). 수정(미커밋): 음수 나이 허용 + 잠깐 낡으면 가던 목표 유지. 실기록 재생 고정(fixtures/passlog-20261129-overtake.json): 0.3°↑ 뒤집힘 75→2, 프레임당 2.53→1.17°. 사보타주 2종 FAIL 확인, quick 1768/0·peer 5종·tsc·lint 통과. 11-29 Chief 현장 확인 「좌우 요동 없어짐」 → 로컬 커밋(푸시·배포 안 함, 진단 기록장치는 2단계 실측용으로 유지·2단계 끝나면 제거). 다음: **Codex 세션**에서 2단계 자리배정(30명).


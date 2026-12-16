# ops — 에이전트 작업 창구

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
| [20261212-app-health](20261212-app-health/README.md) | 1차 진단 완료 · Codex | 빌드·주행·적립 확인, 백업·연령·표지/시험 공백 | [결과](20261212-app-health/02-result.md) · [검수](20261212-app-health/03-review.md) | 실폰·잔여 검증 전, 코드/배포 변경 없음 |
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


## 최근 기록 (2026-11-27 이후, 최신이 위)

새 기록은 이 절 맨 위에 한 줄(문단)로 추가한다. 이 파일은 20KB 이내로 유지하고, 넘으면 오래된 기록을 [로그 보존본](20261203-ops-readme-log-archive.md)으로 옮긴다.

2026-12-03 **라이더 소통 계획 v3·Ontology / Claude Code**: v2 저장소 대조(문서 위치·담당·우선순위·배포·Trail 초대 대상·푸시/i18n 부재) 반영, Ontology 관전자·Trail 구독·§2.7 소통 등재. 코드 변경 없음, Chief 승인 대기. [묶음](20261203-rider-social/README.md).

2026-11-29 **자원정책 첫 구현 / Codex**: 비주행 표시취소·UI좌표200ms·중복조회차단·도로망 동일data/paint 생략·동일중심 상태유지. quick1799/0·build·실앱E2E1 PASS(결과정착후render0/지도이동재개). UI/센서/저장보존·후속미커밋/미배포. [검증·실패이력](20261111-rider15-app-integration/20261129-device-resource-strategy.md#실행-결과--11-29-codex).

2026-11-29 **커밋·디바이스 자원 전략 / Codex**: Chief 버튼복구확인 후 기존 보완1cb21912커밋(precommit lint오류0경고16). [통합전략 제안](20261111-rider15-app-integration/20261129-device-resource-strategy.md): 비주행0렌더·상태별 실행 정책→주행CPU/GPU/HUD→센서/통신/메모리·실폰 측정. 추가 제품 구현·푸시·배포 없음. 기존 타인 변경 보존.

2026-11-29 **LAN 종료 복구·공용 인계 지침 / Codex**: LAN HTTP UUID 미제공 대응·종료 예외 뒤 재시도 보완. 실제 시작/카메라/pause/resume/수동종료 E2E1 PASS, quick1793/0·build PASS·관련lint 오류0경고6. PC·폰 LAN 단일주소·임의UI변경금지·주행 흐름 회귀를 공용3문서 동일 반영. 실폰 재확인 대기·미커밋/미배포, [수정·검증·인계](20261111-rider15-app-integration/20261129-end-record-and-shared-guidance.md).

2026-11-29 **시작/카메라 회귀 복구 / Codex**: 시작staging의paused오판으로시작차단→실제일시정지만중단. 시작3·2·1/running·기존카메라메뉴/3번선택·pause/resume E2E1 PASS, quick1790/0·selector22·타입/build PASS. 기존UI해시동일·미커밋/미배포, [복구·증거](20261111-rider15-app-integration/20261129-start-staging-regression.md).

2026-11-29 **6명 관측·일시정지 표시 중단 / Codex**: PC16GB5명+폰1명 관측·원본 보존. pause 표시루프/동행source 보류·resume 최신적용, quick1789/0·WebGL0tick/0render·타입/build PASS. 로컬 미커밋·미배포, [결과·확인순서](20261111-rider15-app-integration/20261129-six-rider-and-pause.md).

2026-11-29 **스마트폰 표시 부하 절감 / Codex**: 모바일30fps·비가시루프중지·정지재그리기억제·동행화면LOD. quick1786/0·peer25·실제WebGL·build/lint PASS. 로컬 미커밋·미배포, [실행·검증·한계](20261111-rider15-app-integration/20261129-thermal-display.md).

2026-11-28 **카메라2 출발·엄지척 / Codex**: 로컬직접시험준비, 코드미커밋/Hosting미배포·Rules기본/유럽반영. [실행·확인순서](20261111-rider15-app-integration/20261128-camera2-and-thumbs-test.md). Chief가주행시험수행.

2026-11-27 **라이더 동작·출발3초 / Codex**: 911ca9fb까지 푸시·Hosting 완료, quick1729/0·전용출발E2E1/1·운영JS해시일치. 전체진입E2E미통과 이력은 릴리스 참조. 엄지척은 제안만 작성. [현재 인계](HANDOFF.md).

이전 기록(2026-09-28 ~ 2026-11-22): [로그 보존본](20261203-ops-readme-log-archive.md)

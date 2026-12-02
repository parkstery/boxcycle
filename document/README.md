# RTW 문서 입구

| 항목 | 내용 |
|---|---|
| 문서 유형 | 메타 — 현재 기준·작업·기록의 색인 |
| 최초 작성 | 2026-05-23 |
| 독자 | chief · AI |
| 상태 | SoT — 2026-10-05 수명별 체계 정리 |
| 연결 문서 | [문서 운영 지침](260509-BOXCYCLE-문서-생성-및-수정-지침.md#8-문서-운영--수명별-체계-2026-10-05) |

**목표와 기능별 진도는 [상태보드](260707-RTW-기능-인벤토리-상태보드.md)에서 확인한다.** Chief가 계속 직접 활용하는 핵심 문서다. 다음 목표·결정 대기 요약은 [현황판](260928-RTW-현황판.md), 에이전트 실행 상황은 [ops 상태판](ops/PROGRESS.md)이다.

## 자주 보는 문서

| 확인할 것 | 문서 | 유지 방식 |
|---|---|---|
| 목표·전 기능 진도·다음 액션 | [상태보드](260707-RTW-기능-인벤토리-상태보드.md) | 기존 파일·한눈 지도·기능표 유지. 코드 대조 후 상태 갱신 |
| 구현된 기능의 위계·구현 파일 위치 | [구현 기능 인벤토리](261201-RTW-구현-기능-인벤토리-폴더-파일매핑-minimax.md) | 2026-12-01 소스 대조. 대·중·소분류 + 구현 폴더/파일 경로. 목표·진도는 상태보드와 구분 |
| 지금 위치·다음 목표·Chief 결정 대기 | [현황판](260928-RTW-현황판.md) | 짧은 요약, 상세는 상태보드·정본 링크 |
| 왜 그렇게 결정했나 | [결정 로그](260707-RTW-결정-로그.md) | 결정 한 줄, 최신이 위 |
| 에이전트 진행·대기·막힘 | [ops 상태판](ops/PROGRESS.md) · [작업 입구](ops/README.md) | 종료 작업은 목록에서 제외 |
| 출시 전 복원할 값 | [출시 전 확인사항](출시%20전%20확인사항.md) | 반복 점검하는 현재 목록 |
| AI 대화의 Spinatlas 장기 맥락 | [장기 맥락 메모](reference/operations/261110-Spinatlas-장기-맥락-메모.md) | 정본·최신 인계를 대신하지 않는 요약 |
| 문서 생성·종료·이동 절차 | [문서 지침](260509-BOXCYCLE-문서-생성-및-수정-지침.md) | 수명과 보관 위치의 단일 기준 |

## Obsidian 에서 볼 때

이 `document/` 폴더가 문서 정본이다(1,616개 .md). Obsidian 볼트로 쓰는 방법은 둘이다.

- **권장 — 볼트에 바로가기**: `mklink /J "C:\20.HDev\spinatlas-vault\document" "C:\20.HDev\boxcycle\document"` 후 Obsidian 에서 `C:\20.HDev\spinatlas-vault` 열기. 사본이 없고 Obsidian 의 편집이 곧 저장소 저장이다.
- **간단 — 문서 폴더를 볼트로 열기**: Obsidian → 다른 볼트 열기 → `C:\20.HDev\boxcycle\document`. 볼트 이름은 "document" 로 뜬다. `C:\20.HDev\boxcycle\document\.obsidian` 은 `.gitignore` 에 있다.
- 주의: `README.md` 가 95개라 `[[README]]` 식 위키링크는 겹친다 → 경로를 같이 쓸 것. 링크 1건(`출시%20전%20확인사항.md`)은 공백 인코딩이라 Obsidian 에서 안 열린다.

## 현재 기준과 검토 중인 문서

`reference/`는 주제별 탐색 공간이다. **위치만으로 채택된 기준이 되지는 않는다.** 검토 중인 경제 설계와 부록은 아래 상태를 확인한다. 상태보드의 구현 기호와 문서의 채택 상태도 서로 다르다.

### 제품·용어·정책 — reference/product

| 문서 | 역할 | 문서 상태 |
|---|---|---|
| [마스터 비전](reference/product/260511-RTW-마스터-비전-및-종합계획.md) | 정체성·제품 원칙·로드맵 | SoT |
| [Ontology](reference/product/260714-RTW-Ontology.md) | 개념·용어·금지어 | 채택·SoT |
| [Trail·Trailhead 상세](reference/product/260517-제품-용어-Trailhead-Trail.md) | 도메인 동작·매핑. 용어 정의는 Ontology | 채택·범위 축소 |
| [tier·진입 정책](reference/product/260519-사용자-tier-및-진입-정책.md) | identity·tier·진입의 기준. Guest 30일 수명. 구현 진도는 상태보드 | SoT·부분 구현 |
| [tier quota](reference/product/260519-tier-quota-정책.md) | 생성·저장 한도 | 채택(1차)·tier 정책 부록 |
| [tier subscription](reference/product/260519-tier-subscription-정책.md) | Stripe 구독 | 채택(1차)·tier 정책 부록 |
| [Route Token 경제](reference/product/260518-Route-Token-경제-설계.md) | 경제 루프·소비처·저장 한도와의 관계 | 검토 중·미결 있음, 한시 무제한 |
| [퍼블릭 경로 자동등록](reference/product/260717-퍼블릭-경로-자동등록-정책.md) | 등록·자동 심사 조건 | SoT |
| [UI 공간밀도 원칙](reference/product/260924-RTW-UI-공간밀도-원칙.md) | 화면 공간 규칙 D1~D7 | SoT |
| [Chief 지정 디자인 고정 목록](reference/product/261024-RTW-Chief-지정-디자인-고정.md) | Chief 가 직접 정한 화면 — 수퍼바이저·실행자가 바꾸지 않는 항목 | SoT |
| [주행 스토리 원칙](reference/product/261007-RTW-주행-스토리-원칙.md) | 주행 기록을 사람의 말로 건네는 규칙 N1~N10·순간별 문장 | 채택·SoT |

### 현재 설계 — reference/architecture

| 문서 | 역할 | 문서 상태 |
|---|---|---|
| [Conquest 설계](reference/architecture/260703-Conquest-정복-레이어-설계.md) | Ride = Claim 메커닉·데이터·단계별 구상 | SoT·미구현 단계 구분 |
| [World Activity Presence](reference/architecture/260523-World-Activity-Presence-설계.md) | 월드 맵 activity·presence 경계 | SoT |
| [lib 도메인 경계](reference/architecture/260925-RTW-lib-도메인-경계와-의존-방향.md) | 모듈 책임·허용 의존 | SoT |

### 반복 절차·개발 운영 — reference/operations

| 문서 | 역할 | 문서 상태 |
|---|---|---|
| [Firebase 비용 체크리스트](reference/operations/260523-Firebase-비용-운영-체크리스트.md) | 반복 비용 관측·대응 절차 | 검토됨·운영 문서 |
| [Cloud Scheduler 비용 분석·스케줄 필수성](reference/operations/261202-Firebase-비용-분석-Cloud-Scheduler와-스케줄-필수성.md) | 11월 ₩394 재현·스케줄 8종 필수성·100/1,000명 비용 모형 | 검토됨·기록 |
| [수퍼바이저 교대 플레이북](reference/operations/261023-RTW-수퍼바이저-교대-플레이북.md) | Claude Code·Codex 수퍼바이저 교대·인수인계·감리 명령·배포·환경 함정 | 채택 |
| [에이전트 상세 작업 규칙](reference/operations/261027-RTW-에이전트-상세-작업-규칙.md) | 작업 종류별 운영·문서 규칙과 문서 경로 | 채택 |
| [개발 에이전트 협업·감리](reference/operations/261009-RTW-개발에이전트-협업-감리.md) | 실행자 교대·모바일 검수·파일 인계 계약 | 채택 |
| [개발 워크플로](reference/operations/260719-개발-워크플로-브랜치-커밋-게이트.md) | 브랜치·커밋·검증 게이트 | SoT |
| [Skill·Harness 아키텍처](reference/operations/260722-Skill-Harness-아키텍처.md) | 규율·도구·실행코드 3계층 | SoT |
| [구조 게이트 운용](reference/operations/260926-RTW-구조-게이트-운용-지침.md) | 구조 도구·게이트 규율 | SoT |
| [MiniMax M Plan 개발 워커](reference/operations/261114-RTW-MiniMax-MPlan-개발워커.md) | 과거 MiniMax 워커 운영 기록(실행 지침 아님) | 폐기(11-22) |

## 작업과 기록

- [rider15 교체와 주행 자세·동작 반영 기록](ops/20261111-rider15-app-integration/261130-rider15-교체-자세-동작-정리.md) — P200 교체, 자동 자세, 제스처, 운영 배포와 실기기 확인 범위.

- [Trail 추월 툭툭거림·방향 요동 해결 보고](ops/20261111-rider15-app-integration/20261129-overtake-jitter-resolution-report.md): 원인·해결 과정·현장 확인·커밋/배포 상태(11-29 Codex).

[UI 이전 수정 우선 릴리스](ops/20261020-pre-ui-release/README.md) — 2026-10-20 Chief 승인, 새800×360 UI와 분리.

| 수명 | 위치 | 입구 |
|---|---|---|
| 진행·대기 계획, 지시·결과·검수 | `ops/YYYYMMDD-주제/` | [진행·대기 작업](ops/README.md) |
| 미착수 경쟁 판정 계획 | `ops/20260927-peer-competition/` | [계획 입구](ops/20260927-peer-competition/README.md), 현재 구현 기준과 구분 |
| 종료 묶음·최종 보고·대체된 기준 | `archive/` | [완료 기록 색인](archive/README.md). 경로 의존으로 제자리 보관한 종료 묶음도 여기서 찾는다 |

새 보고서는 `archive/reports/`, 대체 정본은 `archive/superseded/`, 종료 묶음은 `archive/ops/`에 보관한다. 기존 archive 최상위 기록은 경로를 유지한다. 매 작업마다 별도 보고서를 추가하지 않고, 일반 작업은 묶음의 최종 결과로 충분하다.

## 정책 시드 — 경로 유지

| 파일 | 용도 |
|---|---|
| [config-tierQuotas.seed.json](config-tierQuotas.seed.json) | tier 한도 시드 |
| [config-subscription.seed.json](config-subscription.seed.json) | 구독 시드 |
| [config-routeTokenEconomy.seed.json](config-routeTokenEconomy.seed.json) | Route Token 시드 |

시드는 문서 본문이 아닌 운영 입력이다. 폴더 미관을 이유로 이동하지 않는다.

## 정리 검증

`node scripts/check-document-system.mjs`는 현재 문서 링크·reference 색인 누락·종료 작업의 PROGRESS 잔류를 확인한다. `--all`은 과거 기록까지 검사하며 기존 오류도 실패로 보고한다. anchor·동적 경로·코드블록 예시는 검사 대상이 아니다.

[2026-10-05 정리 결과](archive/reports/261005-RTW-문서체계-정리-완료보고.md) · [실제 이동 목록·검수](ops/20261005-document-system/README.md)

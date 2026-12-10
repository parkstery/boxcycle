# 12-10 미커밋 변경 정리

수행: Codex 직접. 기준: `main2` HEAD `f248a7c6`, 로컬 origin/main2와 동일(원격 fetch 미실행).
정리 시작 시 수정 20개·미추적 5개·스테이징 0개. 기존 커밋을 되돌리거나 새 커밋·푸시하지 않았다.

## 판정

| 묶음 | 파일(저장소 기준 경로) | 처리·근거 |
|---|---|---|
| 확정 정책·승인 기록 | `document/260707-RTW-결정-로그.md`, `document/reference/product/260519-사용자-tier-및-진입-정책.md`, `document/ops/20261203-rider-social/12-design-reassessment.md` | 보존·정책 문서 커밋 대상. 가입 만16세/메시징 만19세와 이전 Step1 승인 기록. 구현·배포 완료로 취급하지 않는다. |
| 공통 개발 규칙 | `AGENTS.md`, `CLAUDE.md`, `document/reference/operations/261027-RTW-에이전트-상세-작업-규칙.md` | 보존·규칙 커밋 대상. 상태 질문 시 인수 생략, 최신 LAN 주소, UI 보존·브라우저 출력 절약. CLAUDE에 빠진 UI 지침을 동기화했다. |
| 스킬 정리 | `.agents/skills/{peer-sync,ride-verify,rider-cycle-fit,rider-preview}/SKILL.md`, `.claude/skills/{peer-sync,ride-verify,rider-cycle-fit,rider-preview}/SKILL.md` (8개) | 보존·규칙 커밋 대상. 설명 축약 및 Claude 중복 본문을 공통 .agents 문서 참조로 전환. 공통 본문은 남아 있다. |
| 검색 범위 | `.ignore` | 보존·도구 커밋 대상. tmp/.out 및 로그 제외로 검색 잡음 감소. gitignore나 제품 실행에는 영향 없음. 필요한 로그는 직접 읽을 수 있다. |
| 인수 점검 | `scripts/handoff-check.mjs`, `document/reference/operations/261023-RTW-수퍼바이저-교대-플레이북.md` | 보존하되 점검 도구 검증 후 커밋. 8KiB 제한과 기본 출력 축약·verbose 추가는 지침과 일치. 현재 sandbox에서 자식 git EPERM 발생: 경고와 함께 변경0개를 출력하므로 성공 판정으로 사용하지 않는다. 직접 git status로 보완했다. |
| 시험 출력 | `apps/web/scripts/test-quick.mjs`, `apps/web/scripts/e2e/run-with-functions-emulator.mjs`, `apps/web/scripts/test-log.mjs` | 3개를 함께 보존·도구 검증 후 커밋. 실패 원문을 파일에 저장하고 요약 출력, UI/debug는 기존 출력 유지. 앱 채팅 기능 변경이 아니며 HEAD에 같은 수정이 들어간 상태도 아니다. 2개만 커밋하면 신규 import 파일이 빠진다. |
| 운영 기록 이동 | `document/ops/README.md`, `document/ops/20261203-ops-readme-log-archive.md`, `document/ops/HANDOFF.md`, `document/ops/20261203-handoff-background.md` | 함께 보존·문서 커밋 대상. README 삭제 비어 있지 않은 136줄 중 보존본 누락9줄 복구. HANDOFF의 이전 배포 내역은 background로 이동. 최신 상태·미확인 시험도 유지한다. |
| 로컬 설정 | `paseo.json` | 커밋 제외·로컬 보존. 내용은 빈 객체 `{}`로 공용 설정 가치나 제품 기능 의존 근거가 없다. 필요 없는 설정이라고 단정해 삭제하지 않는다. |

결론: 기존25개 중24개는 보존 대상(일부 도구는 검증 후 커밋), 1개는 로컬 보존·커밋 제외. 기능 코드를 버릴 근거는 없다. 폐기할 추적 변경은 확인되지 않았다. 새로 작성한 이 정리표도 운영 문서 커밋 대상이다.

## 검증과 후속

- PASS: 시험 도구3개와 handoff-check의 `node --check` 구문 검사.
- PASS: README 이동 기록 대조 후 누락9개 복구. Git diff 공백 검사와 HANDOFF 크기는 종료 시 확인한다.
- 미완료: 시험 로그 도구의 실제 quick/E2E 실행 회귀, sandbox 밖 handoff-check 동작 검증. 구문 검사만으로 도구 검증 완료를 보고하지 않는다.
- 이번 작업에서는 앱 기능을 바꾸지 않아 주행 E2E·빌드·배포는 실행하지 않는다.
- 커밋 시 권장 분리: ① 정책·승인 기록 ② 공통 규칙·스킬·검색 ③ 운영 문서 이동·정리표 ④ 검증을 마친 도구 변경. `git add .`로 로컬 설정과 미검증 도구를 섞지 않는다.
- 다음 제품 작업: 가입16세/메시징19세 연령 게이트. 연령 확인 수단·기존 회원·Guest 관전과의 관계를 먼저 정리한다.

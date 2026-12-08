# 라이더 소통 (Social) — 작업 묶음

| 항목 | 값 |
|---|---|
| 상태 | **채팅 서버·Firestore Rules/색인 운영 반영 · Chief 동시 주행 채팅 확인 · Public Trail 증빙 보류** |
| 작성 | 2026-12-03, 수행 agent: **Claude Code(Opus 5.5) 직접** |
| 현재 기준 | [12-05 확정 사항 및 구현 명세](12-design-reassessment.md) · 라이더 관계와 실시간 임시 채팅 |
| 용어 | [Ontology](../../reference/product/260714-RTW-Ontology.md) §2.3 관전자·Trail 구독, §2.7 라이더 소통 |

## 이전 작업 기록

| 파일 | 내용 |
|---|---|
| [11-rider-social-overview.md](11-rider-social-overview.md) | 이전 R1 사용자 흐름·목록 기준·단계 |
| [01-plan-v3.md](01-plan-v3.md) | 구현 계획서 v3 (v2 + 저장소 대조 반영) |
| [02-task-step0-audit.md](02-task-step0-audit.md) | Codex 작업지시서 — Step 0 감사 |
| [03-result-step0-audit.md](03-result-step0-audit.md) | Step 0 감사 결과, 문제별 수정안 및 비용 추정 |
| [04-result-step1-foundation.md](04-result-step1-foundation.md) | Step 1 도메인·Firestore 권한과 검증 명령 |
| [05-result-step2-connections.md](05-result-step2-connections.md) | Step 2 서버 증빙·연결·차단·신고와 검증 명령 |
| [06-result-step3-invites-kudos.md](06-result-step3-invites-kudos.md) | Step 3 Trail 초대·응원·공통 합류와 검증 명령 |
| [07-result-step4-inbox.md](07-result-step4-inbox.md) | Step 4 알림함·수신 설정·읽음 처리와 검증 명령 |
| [08-step5-design.md](08-step5-design.md) · [개정 시안](08-step5-preview.html) | 현재 왼쪽 메뉴·소통 설정·계정 옆 말풍선과 소통 창 |
| [09-result-step5-launcher.md](09-result-step5-launcher.md) | 앱에 연결한 플로팅 창, 서버 동의 조건과 테스트 방법 |
| [10-result-step6-integration.md](10-result-step6-integration.md) | OFF 조회·전송, 주행 회귀, 서버 차단 검증과 발견 사항 |

v2 원본은 저장소 밖 `C:\Users\kdrea\Downloads\261203-SpinAtlas-메시징-구현계획서-v2.md`이다.

## 이전 Chief 결정 (12-03)

- 확정: 계획 v3 승인, 담당 Codex, 초대 문구=정해진 문구, 응원(Kudos) 표기, 차단 A안(소통만 차단·동행 표시 유지), 연결 자격(같은 Trail 5분 이상 겹침·최근 30일·검색 없음)
- 확정: R1 알림=앱 안 알림함만, 소통 문자열만 한 모듈에 모음

## 다음 한 걸음

[구현 명세](12-design-reassessment.md)의 실제 Guest·스마트폰 확인, 운영 큐의 실제 마감과 다인 방 비용 확인이 남아 있다. Public Trail 공개 이력·후보·연결 요청 연동은 Chief 지시로 보류한다.

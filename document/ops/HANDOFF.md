# HANDOFF — 지금 상태 한 장

| 항목 | 값 |
|---|---|
| 담당 | **Codex** |
| 갱신 | 11-29 Codex · Chief 현장 확인 후 자리 배정 커밋/푸시/Hosting 완료. |
| 브랜치 | `main2` · 지형 기본1배 |
| 마지막 배포 | 11-29 Hosting 코드 `0e56f947` · `77f21592` 포함, 운영 HTML/JS SHA 일치. |

## 진행 중

**11-29 자리배정 릴리스 완료(Codex)**: Chief 「툭툭이 보이지 않는다. 커밋 푸시 배포해」 확인/승인. 코드0e56f947·증거6e2615ad 및 기존77f21592 main2 푸시·Hosting 배포 완료. UID4자리·1초판단/4초유지·0.35m/s복귀, 긴프레임 횡가속도 예산(실기록 재생1.604→1.100°). 임시 passlog 코드/버튼 제거, 고정fixture·회귀·분석 도구 보존/등록. [릴리스/검증 명령](20261111-rider15-app-integration/20261129-rider-seat-release.md) · [현장 분석](20261111-rider15-app-integration/20261129-three-rider-field-check.md).
검증: 전용35·사보타주7·tsc/lint/build PASS, pre-push quick1772/0(72.5초)·동행간격/진입22/정련/의존/DB접근/도구등록 PASS(훅우회없음). 첫 push는 시스템시각02→09시/DOM5개시간초과 취소로 차단, 동일 훅 재실행 PASS. 운영 https://boxcycle-dc2df.web.app HTML·JS/CSS8개 HTTP200/로컬SHA 일치. 5000 HTTP200·3000/3001 종료 안 함. 기존 two-view 지표 변경 보존/커밋 제외.
다음: 운영 새로고침 후 일반 사용. 5명이상 완전나란함의4자리 용량초과는 폭 유지, 확장 미적용. 서버/Rules/DB 변경 없음.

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

- 타인의 변경 보존: `git restore`·`checkout -- .`·`clean`·`stash`·worktree·일괄 되돌리기 금지. 비추적 `.out/`·`cdbox.bat`은 손대지 않는다(`.out/` 안 폴더를 지울 땐 링크부터 끊는다 — 실제 node_modules 로 이어져 있다).
- imgman 서버(3000·3001) 종료 금지.
- 파일은 링크 대신 `Start-Process "<절대경로>"`. 사용자 명령: 모든 경로 절대경로·한 줄 독립 실행(11-22).
- 보고에 수행 agent 명시.
- 실행자 호출·게이트 명령·배포·환경 사실: [수퍼바이저 교대 플레이북](../reference/operations/261023-RTW-수퍼바이저-교대-플레이북.md) §3~§7. 화면 고정 항목: [Chief 지정 디자인 고정](../reference/product/261024-RTW-Chief-지정-디자인-고정.md).
- 옛 구역(10-24~25 묶음3~5 완료 기록, 배포 방법 복제본 절차, 포트 PID 기록)은 archive에 있다.

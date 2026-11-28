# HANDOFF — 지금 상태 한 장

| 항목 | 값 |
|---|---|
| 담당 | **Codex** |
| 갱신 | 11-29 Codex · 자리 배정 구현/재생 검증 완료, 현장 확인 대기. |
| 브랜치 | `main2` · 지형 기본1배 |
| 마지막 배포 | 11-28 Hosting `674f8514`(앞선 묶음 포함) · `77f21592` 로컬 커밋/미배포. |

## 진행 중

**11-29 자리배정 릴리스(Codex, 승인됨)**: Chief 「툭툭이 보이지 않는다. 커밋 푸시 배포해」. 임시 passlog 코드/버튼 제거 후 기존77f21592와 자리배정·긴프레임 보완 묶음 커밋·main2 푸시·Hosting 배포. 파일: riderPassingMotion.ts·FpsPanel.tsx·시험/fixture/작업 문서.
다음 명령: 제거 후 tsc/lint/quick/build → 명시 파일 git add/commit → Git Bash PATH 복구 후 push(게이트 유지) → 루트 npm run deploy:hosting → 운영 index/JS 해시 확인. 기존 two-view 지표 변경 제외·5000/3000/3001 유지.

**11-29 현장 확인 완료(Codex)**: Chief 「툭툭이 보이지 않는다」·커밋/푸시/배포 승인. UID4자리·1초 판단/4초 유지·0.35m/s 복귀와 긴 프레임 각도 예산(실기록 재생1.604→1.100°). 임시 기록 함수/저장 버튼 제거, fixture·회귀·분석 도구 보존. [설계](20261111-rider15-app-integration/20261129-rider-seat-assignment.md) · [현장 분석](20261111-rider15-app-integration/20261129-three-rider-field-check.md) · [릴리스](20261111-rider15-app-integration/20261129-rider-seat-release.md).
검사: 앞선전용35·quick1772·사보타주7·peer5·tidy/dep PASS. 기록제거후 tsc/lint/build PASS. quick 병렬1차 DOM2개90초취소→단독2/2 PASS, pre-push에서 전체 재검. dev-tools 누락2개 등록 후 PASS. 기존 two-view 변경 제외·5000/3000/3001 유지. 5명 완전 나란함의4자리 용량 초과는 폭 유지, 확장 미적용.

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

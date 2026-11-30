# 5명 이상 밀집 표시와 6인 튐 조사 지시

- 2026-11-29 · Supervisor Codex / 구현 MiniMax Code(managed login).
- Chief는 4개 가로 자리 유지+표시용 앞뒤 엇갈림을 승인했고, 기존 6인 현장의 튐이 자리 부족에서 비롯됐을 가능성도 조사하라고 지시했다. 이번 명시 지시는 MiniMax 제외의 과거 지침보다 우선한다. 전역 모델·권한 설정 변경 금지.
- 진행: 로컬 수정/검증만. 커밋·푸시·배포·운영 데이터 쓰기 금지.

## 소유 범위

MiniMax는 구현과 회귀시험을 맡는다. 이 저장소에는 다른 작업의 미커밋 변경이 있다. 타인의 변경을 되돌리거나 덮지 말고 현행 변경에 맞춰 구현한다. 소유: riderPassingMotion.ts, 필요하면 같은 riderPrototype 도메인의 새 밀집 모듈, 최소 MapView 연결, 전용 rider-preserve 시험/진단/fixture, 필요 신규 모듈·도구 등록. 결과는 이 폴더의 08-dense-formation-result.md에 쓴다. HANDOFF·README·기존 보고서는 Supervisor가 갱신하므로 수정하지 않는다.

## 먼저 재현하고 기록

1. 현행 코드에서 5/6/8/12명 완전 동률·근접·합류/이탈·속도출렁임, 일정30fps/20-30ms/60-250ms 프레임을 재생한다. 최근 seat replay는 30명이지만 4m 간격이어서 같은 위치의 6명 포화는 검증하지 않았다.
2. 기존 입력(raw distance)은 저장해 두고 UID별 목표변경/옆위치/횡속도/몸방향 변화/겹침을 계측. 자리 부족은 확정 가능하나 현장 원인으로 단정하지 않는다. 빈자리가 없을 때 기존자리를 유지하는 것이 반복왕복까지 만드는지 분리한다.
3. 개선 후 통과할 실제 회귀시험을 먼저 작성하여 baseline에서 assertion FAIL을 실행·기록한다. 기존 시험 기준을 완화/삭제하지 않는다.

## 확정 설계와 보존 계약

- 4열 [-2,-1,0,+1]m 유지, 포화 그룹은 두 번째 이후 줄을 앞뒤 약2.5m로 엇갈리게 한다. 5/6/8/12명을 우선 검증하고 상수/최대보정량 명시. 전원 표시, 무작위 자리/그룹중심 재정렬/자기만특혜 금지.
- 독립 밀집 표시 레이어를 권장. 근접·같은방향 그룹을 raw 공통표시 거리로 판단한다(예: 5명 이상이 앞뒤1.5~2.5m 구간에 밀집). 연쇄 근접을 무제한 그룹으로 합치지 말고 최대 범위 정의. 기존 비밀집 추월은 그대로 보존.
- 그룹 진입·이탈 히스테리시스(자리 최소4초와 지속적 해제) 적용. UID별 슬롯 유지, 추가 인원은 빈슬롯, 이탈시 매번 남은전원압축 금지. 같은 UID집합/같은거리이력은 입력순서·self역할과 무관하게 같은 배치. 초기그룹은 UID순으로 결정.
- 앞뒤보정은 DISPLAY ONLY. 원본 dist/progress/Registry/네트워크/주행기록/순위/추월사건판정 불변. publishOvertakeDisplayFrame은 보정전 거리 유지. 실제 손 방향은 최종 옆위치와 맞춘다.
- 출력 pose에 longitudinalOffsetM을 추가할 수 있다. 단순 경도/위도 덧셈 금지. 경로가 있으면 보정된 경로거리를 curve sample하고 접선도 구해 커브에서 도로를 따른다. route 시작/끝 clamp로 겹치면 반대방향 여유를 사용/명시적 안전정책. route 없는 unit harness는 진행방향 투영으로 대체 가능.
- 앞뒤보정 최대속도/가속도·재진입 조건 정의. 기존라이더가 그룹에 들어갈 때 순간이동 금지; 최초 생성만 목표위치 초기화 허용. 정지 중 이미 있던 모델이 자동으로 미끄러지지 않도록 한다. 움직이기 시작하면 연속적 보정, 안정 후 모든쌍 옆0.85m 또는 앞뒤2m 이상 분리.
- 옆/앞뒤 보정이 모두 실제 화면 속도·몸방향과 일치. 기존 스프링·1.1도프레임예산·정지보호 보존, 무조건 각도값만 clamp하여 경로와 분리하지 않는다.
- 이름표는 최종모델 위치. self도 동일규칙이며 카메라가 보정전self만 쫓아 모델을 놓치지 않도록 한다. live refs/센서/퍼블리시 raw 상태를 바꾸지 말고 렌더 전용 self 위치를 camera tick에 전달. 이전프레임 pose를 쓰면 오차상한/진입첫프레임 검증. 카메라선택/버튼/GLB/로드구성 변경금지.
- 변경이 더 큰 아키텍처를 요구하면 구현 전 결과파일로 보고하고 중단. 합리적인 내부 수치·함수분리는 위 범위에서 자율 판단.

## 검증과 결과

- 전용: 기존 passing-motion/seat-replay/server-clock 시험 유지, 새 dense 시험. 두화면의 모든UID 최종3D위치/이름표/heading 비교, raw입력불변, 6→5→6 합류/이탈/잠깐stale/중간멤버탈퇴/완전정지/재출발/커브/경로시종점 검사. 30fps와4~9fps 모두, 후자는 현장 실제재현이 아닌 합성저FPS로 표기.
- before/after는 파일 증거로 보존(개인 UID 새로 수집금지). 의도적 핵심 로직 제거 또는 baseline에서 신규시험 실패로 시험 감도 확인. source 임시치환은 동시수정사고가 있으므로 baseline 복사/주입을 우선하고 원본변경 방식은 금지.
- TypeScript/변경eslint/quick/build 실행. 시간이 길면 관련시험부터 하고 결과에 남은검증 명시. npm은 apps/web 작업폴더. Windows --import에는 file:///C:/20.HDev/boxcycle/apps/web/scripts/s42/register-vite-env.mjs 사용.
- 기존 서버/port5000·imgman3000/3001 종료금지. 운영앱에서 재현 주행/DB쓰기 금지. 에뮬레이터 실앱 검증은 Supervisor가 별도로 수행.
- 테스트를 통과하도록 기대값만 바꾸지 않는다. 모르는 현장원인은 모른다고 기록한다.
- 결과는 한국어: 실제 모델/수정파일/기준값/원인분리/실패재현/검증명령·통과·실패·미실행/남은문제.

전용 실행 예:

```powershell
Set-Location "C:\20.HDev\boxcycle\apps\web"; node --experimental-strip-types --import "file:///C:/20.HDev/boxcycle/apps/web/scripts/s42/register-vite-env.mjs" --test "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-passing-motion.test.ts" "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-seat-replay.test.ts"
```

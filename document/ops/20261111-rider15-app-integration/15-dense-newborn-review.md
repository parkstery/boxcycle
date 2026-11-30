# 15 — 14(신규 UID 미확정 속도) 감리 결과

2026-11-30 · Supervisor **Claude Code(Opus 5.5)** — Codex 토큰 소진으로 감리 인계. 구현은 MiniMax Code(MiniMax-M3.1-Flash)가 14 지시로 수행(08 §8.4·§9).

## 판정: PASS (실기기·6명 실앱 화면은 미확인)

| 항목 | 결과 |
|---|---|
| 코드 | `riderDenseFormation.ts` spread 판정이 `!isNew` 기존 멤버만 비교, known 0/1명이면 거부 안 함 — 14 지시와 일치. 패킷 속도 미사용 |
| 전용 4파일 재실행 | tests 36 / pass 36 / fail 0 |
| `tsc -b --noEmit` | 종료 0 |
| 독립 재현(전원 짝) | 14와 같은 조건(u00..u04, raw 100+i·0.1+5t, 30fps 300프레임 → f300 u05 합류). f300~f599 같은 열(옆 차 <0.85m) 모든 짝의 최소 앞뒤 간격 **2.500m**(f300 u00–u04). f300 u05 = 옆 −1·앞뒤 −3.0(u01 −1·−0.1과 2.9m). legacy 자리 출력 없음 |
| 실앱 E2E(에뮬레이터 격리, 라이더 1명) | `dense-supervisor-ride` PASS 1.3분: 3·2·1→running→카메라 UI→pause(FPS「정지」)→resume(FPS>0)→종료→결과·정착 |
| 기존 `ride-entry -g 카운트다운` | 1회차 FAIL(종료 후 정착 render `resting` 3, 기대 0, geojson tile 로드 이벤트) → 2회차 PASS. 간헐 |

MiniMax 감리18은 신규 UID와 맨 앞 u00 간격만 본다. 같은 열 이웃 짝 검사는 이번 독립 재현으로 보완했고 시험 자체는 아직 그대로다.

## 감리 중 수정 (Supervisor, 시험 파일만)

`apps/web/e2e/dense-supervisor-ride.spec.ts`: `?fps=1`로 연 FPS 패널이 800×360에서 진입 「기본 위치」 버튼을 덮어 2회 연속 클릭 시간초과. 시험에서만 `.fps-panel { pointer-events:none }` 주입(패널 표시·값 읽기 유지, 앱 UI 불변).

## 남은 것

1. 6명 밀집을 실앱 화면에서 본 시험 없음(E2E는 1명). 실폰 미확인.
2. `MapView.tsx` 프레임 루프가 매 프레임 `lineStringLengthMeters(route)` 재계산 — 경로가 바뀔 때만 계산하면 되는 불필요 연산(다음 수정 후보).
3. `ride-entry` 정착 후 render 3회 간헐 실패 — 이번 변경과의 관련 미확정.
4. 커밋·푸시·배포 없음.

## 재실행 명령

```powershell
Set-Location "C:\20.HDev\boxcycle\apps\web"; node "C:\20.HDev\boxcycle\apps\web\scripts\e2e\run-with-deadline.mjs" --limit-sec 600 -- node "C:\20.HDev\boxcycle\apps\web\scripts\e2e\run-with-functions-emulator.mjs" "npx playwright test dense-supervisor-ride --workers=1 --retries=0"
```

`playwright`(npx 없이)는 이 PC에서 Python 판 playwright로 잡혀 `unknown command 'test'`가 난다 — `npx playwright`를 쓴다.

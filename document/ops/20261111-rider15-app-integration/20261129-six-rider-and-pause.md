# 6명 동시 주행 관측과 일시정지 표시 중단

- 일자: 2026-11-29 · 수행: 현장 시험 Chief, 코드 보완·자동 검증 Codex.
- 상태: 로컬 보완, 미커밋·미푸시·미배포. 기본 발열 절감은 [앞선 작업](20261129-thermal-display.md)을 따른다.

## Chief 관측

| 항목 | 내용과 한계 |
|---|---|
| 구성 | RAM16GB PC 한 대에서5명 + 스마트폰 한 대1명, 총6명 동시 주행 |
| 주행 중 | 개별 라이더가 간헐적으로 툭툭 튀었다. 캡처의 표시 FPS는 대체로4~9 수준. 각 브라우저가 같은 PC 자원을 공유했으므로 개별 단말 성능으로 해석하지 않는다 |
| 스마트폰 | 센서 없는 상태에서 체감 발열 없음. 객관적인 온도·전력 측정이나 센서 연결 전후 비교 결과는 아님 |
| 대기 지도 | FPS 패널이 「정지」로 표시됨. Chief는 효과가 있을 것으로 평가 |
| 일시정지 | 계속 FPS가 발생함. Chief가 일시정지 버튼을 눌렀을 때도 표시 중단하도록 지시 |
| 후속 | 각각의 독립 기기에서 동시 주행 확인, 스마트폰 센서 연결/미연결 비교. 순간 튐의 원인은 아직 확정하지 않음 |

사용자 원본 캡처: [두 화면](evidence/20261129-pause-followup/field-two-views.png) · [6명 시험](evidence/20261129-pause-followup/field-six-riders.png) · [대기 지도 정지](evidence/20261129-pause-followup/field-idle.png) · [Firestore 콘솔](evidence/20261129-pause-followup/field-firestore.png).

Firestore 캡처는 최근60분 읽기 약1.1만·쓰기 약1천·삭제9, 스냅샷 리스너 최대99·활성 연결 최대9를 보인다. 앱·콘솔·배경 작업 등을 분리한 계측이 아니므로 이를6명 주행의 순수 사용량이나 이번 최적화의 효과로 환산하지 않는다. 이번 후속에서 동기화 알고리즘/통신 정책/Rules는 변경하지 않았다.

## 원인과 보완

이전 구현은 본인이 멈춘 뒤에도 동행·페이서가 움직이면 매 프레임 지도 재그리기를 요청했다. `paused`를 표시 루프 중단 조건으로 넘기지 않았고, 새 동행/전역 위치·활동 데이터를 지도 소스에 전달하는 React 효과도 남아 있었다.

- `rideDisplayLoop.ts`: 호출 가능한 정리 함수에 `setPaused` 제어 추가. 처음부터paused이면 rAF를 예약하지 않는다. paused 중 탭/지도 영역이 다시 보이더라도 시작하지 않으며, 재개와 가시성이 모두 충족돼야 다시 시작한다.
- `MapView.tsx`: 실제 `liveRiderMotion.sessionStatus`를 구독해 표시 루프·진행 중 카메라 애니메이션을 멈춘다. 본인/동행/페이서 장면을 마지막 표시 상태로 유지한다. 동행/전역 위치/활동 source 갱신은 보류하고 resume 때 최신 snapshot을 적용한다. 센서 수신·저장·네트워크 처리는 유지한다.
- 재개 시 지난 시간을 애니메이션dt에 몰아 넣지 않고 최신 수신 데이터를 기준으로 표시를 재개한다. 움직이지 않는 동안 패널에 「정지」가 뜨도록 실제 렌더 요청을 줄이는 것이며 FPS 숫자만 바꾸지 않는다.
- 사용자 지도 조작·카메라 선택·타일/스타일 로드처럼 새 화면이 필요한 경우의 렌더는 허용한다. 일시정지 화면을 강제로 얼리는 SDK 내부 패치는 하지 않았다.

## 검증

- 전용9 PASS: 일시정지 취소/재개, 처음부터paused, 숨긴 동안 재개, 가시성 복귀로 일시정지 해제 금지, 실제 MapView 효과의 상태 구독, pause 중 새 동행 source 보류와 resume 최신 snapshot 적용.
- 제품 WebGL 하네스 PASS: 실행 중29.94fps → pause1.2초 표시0/지도0 → 지도 숨김/복귀 후에도0/0 → resume 표시29.27fps·지도30.24fps. [수치 원본](evidence/20261129-pause-followup/webgl-result.json).
- TypeScript PASS. 변경 파일 eslint 오류0·MapView 경고10. 도메인/도구 등록 PASS(기존 만료 경고12).
- 전체 빠른 회귀1,789 PASS / 0 FAIL(88.2초), build PASS(번들 크기 경고). 실폰 pause/센서 연결,6명 독립 기기 재시험은 미실행.

## 확인 순서와 명령

실행 폴더 `C:\20.HDev\boxcycle\apps\web`. 기존5000 서버를 유지한다.

1. `http://192.168.219.107:5000/?ridefps=30&fps=1` 새로고침 후 기존 방식으로 주행한다.
2. 본인은 일시정지하고 다른 라이더는 계속 움직이게 둔다. 지도 조작 없이 잠시 기다리면 FPS 패널이 「정지」인지 확인한다(최근1초 프레임이 없으면 정지로 바뀜).
3. 탭 전환 후 돌아와도 일시정지가 유지되는지 확인한다.
4. 재개하면 최신 동행 상태로 표시가 다시 갱신되는지 확인한다. 별도 기기 시험과 센서 발열 비교는 이후 진행한다.

자동 재현:

```powershell
node "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\ride-display-check.run.mjs"
npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:quick
npm --prefix "C:\20.HDev\boxcycle\apps\web" run build
```

# 일시정지 최적화의 시작 준비 회귀 복구

- 담당: Codex · 2026-11-29 · 로컬 수정, 미커밋·미푸시·미배포.
- Chief 지시: 이전 화면과 카메라 view 인터페이스 복구, 시작 버튼 불능 해결. 요청한 표시 부하 절감만 적용할 것.

## 원인

Codex의 pause 게이트가 `liveRiderMotion.sessionStatus === "paused"`만 보았다. 그러나 App은 실제 사용자 일시정지뿐 아니라 **시작 전 모델·카메라를 준비하는 `rideStartStaging`도 paused로 전달**한다. 이 상태에서 표시 루프가 멈추면 `syncRideStartLine`과 라이더 specs가 준비되지 않아 `waitForRideStartRender`가 기다리게 되고, 시작 버튼 뒤 카운트다운/running 진입이 막혔다.

앞선 단위·빈 배경 WebGL 시험은 실제 App의 staging 상태 전달 계약을 포함하지 않아 이 회귀를 놓쳤다. 전체 quick 통과만으로 시작 흐름이 검증됐다고 판단한 것이 잘못이었다. 사용자 [문제 화면](evidence/20261129-start-staging/reported-start-blocked.png)을 보존한다.

## 복구

- `rideDisplayLoop.ts`에 `shouldPauseRideDisplay(session, staging)`을 두어 `paused && !staging`일 때만 멈춘다.
- `MapView.tsx`의 최초 루프·상태 구독·동행/활동 source 게이트 모두 이 판정을 사용한다. staging 변화도 구독해 session이 계속paused여도 준비 진입/종료를 놓치지 않는다.
- 시작 준비·카운트다운·running은 기존대로 표시하고 실제 사용자 일시정지에서만 자동 표시를 멈춘다.
- 기존 화면 기준 확인: `App.tsx`, `CameraViewMenu.tsx/.css`, `RideControlBar.tsx/.css`의 작업 파일과 HEAD blob 해시5개 모두 동일. 이 파일들의 구성·스타일을 변경하거나 버튼을 제거하지 않았다. 시작 흐름을 복구하여 정상 주행/카메라 화면으로 진입하게 한다.
- 제품 카운트다운 시간·주행 시작/저장 정책·인증·Rules·자산은 수정하지 않았다.

## 검증

- 전용10 PASS: 실제 MapView 효과에 `session=paused, staging=true`를 주면 예약 유지·카메라 stop없음. 같은paused인 채 staging=false이면 중단, running이면 재개. 값이 같아도 staging 변화가 반영되는지 확인한다.
- 진입 셀렉터22 PASS. 전체quick1,790 PASS / 0 FAIL(115.9초). TypeScript/build PASS. 변경 파일eslint 오류0·MapView 기존경고10.
- 첫 격리 E2E는 실제 running·카메라2 UI까지 진입했지만, 클릭 응답 뒤의 polling이 카운트다운3을 놓쳐 FAIL했다(2·1은 관측, 최종DOM은 running). [실패 증거](evidence/20261129-start-staging/first-e2e-missed-countdown.md), 토큰 쿼리 마스킹.
- E2E는 클릭 전에 MutationObserver를 붙여 실제3→2→1·준비중 거리동일/일시정지버튼없음을 검증하도록 보완했다. 최종 **1 PASS(47.2초, 환경 준비/종료 포함80.1초)**. 기존 카메라 두 컬럼·2~6 다섯 선택지·3번 선택·일시정지/재개·3번 유지까지 통과했다. [주행 화면](evidence/20261129-start-staging/running-camera-ui.png) · [일시정지 화면](evidence/20261129-start-staging/paused-camera-ui.png)을 확인했다.

실행 폴더 `C:\20.HDev\boxcycle\apps\web`. 기존 사용자 서버5000과 별도의 격리 Firebase 에뮬레이터/Vite5002에서 실행한다. 사용자 서버·3000/3001은 종료하지 않는다.

이번에는 `ride-entry`의 카운트다운1건만 선택 실행했다. 진입 묶음 전체를 재현하는 기존 명령은 다음과 같다(전체 묶음을 이번에 재실행했다는 뜻은 아님).

```powershell
Set-Location "C:\20.HDev\boxcycle\apps\web"; npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:e2e:ride
```

사용자 확인은 기존 `http://192.168.219.107:5000/?ridefps=30&fps=1` 새로고침 → 경로 선택 → 시작 →3·2·1 → 주행 화면/카메라 선택 → 일시정지/재개 순서다. 이번 로컬 수정은 운영 Hosting에 배포하지 않았다.

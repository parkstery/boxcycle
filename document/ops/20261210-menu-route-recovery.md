# 12-10 메뉴 경로 출처 복구·표고 확인

수행: Codex 직접. Chief: 기존 내 경로·퍼블릭·입문 메뉴 복구 및 표고 그래프 미표시 조사.

## 원인과 수정

`App.tsx`가 stage riding/paused에서 `onOpenRouteSource`를 undefined로 전달해 MenuPanel의 세 버튼 전체가 렌더링되지 않았다. `git log -S`에서 해당 조건의 이력은 `039b2dfd`(경로 목록 핀을 세 버튼으로 전환)로 확인했다. 최근 미커밋 정리에서 생긴 삭제는 아니지만 현재 요구와 충돌하므로 숨김을 제거했다. 주행·일시정지에도 기존 위치·목록 콜백을 유지한다. MenuPanel 주석과 진입 계약 설명도 맞췄다.

`open-chat.spec.ts` 실제 앱 회귀에 800×360 running/paused의 경로3버튼 표시·화면 안 배치·각 목록 열기·출처 선택·닫기를 추가했다. 카운트다운3·2·1→running→메뉴→pause(FPS정지)→메뉴→resume→카메라3→pause→resume→종료/결과 확인까지 통과했다(1 passed, 2.1분).

## 표고 그래프

그래프 컴포넌트는 삭제되지 않았으며 MapView가 RouteElevationOverlay를 렌더링한다. 첨부 화면에도 하단 주황 표고선·현재49.9m가 보인다. 현행 정책은 데이터 수신 후 자동 펼침, 사용자가 접은 경우 접힘 유지, 미수신/오류는 축약 표시(디자인 고정82·83)다. 사용자에게 사라지는 구체 상태를 질의했다. 임의로 그래프 크기·위치·접힘 정책을 바꾸지 않았다.

실제 앱 회귀에 표고 그래프 표시 assertion을 추가한 재실행도 1 passed(2.2분)로 통과했다. running·paused 및 각 경로 목록을 열었다 닫은 후 그래프 표시를 확인했다. 사용자 환경의 별도 미표시 조건은 아직 확정하지 못했다.

## 검증

- PASS: `node "C:\20.HDev\boxcycle\apps\web\scripts\ride-verify\verify-selectors.mjs"` (22단계).
- PASS: `npm.cmd --prefix "C:\20.HDev\boxcycle\apps\web" run build` (tsc·Vite, 번들 크기 경고).
- PASS: `npm.cmd --prefix "C:\20.HDev\boxcycle\apps\web" run test:e2e -- open-chat.spec.ts --workers=1 --retries=0` (메뉴 복구판1건, 표고 assertion 추가판1건 각각 통과).
- PASS: `git diff --check` 공백 검사. HANDOFF 크기는 최종 갱신 후 별도 점검한다.
- 최초 sandbox 시험은 Java spawn 차단, 최초 sandbox 빌드는 Vite spawn EPERM으로 실패했다. 권한 승인 후 재실행했다.
- Chief 커밋 지시로 복구 코드·계약·E2E·이 기록 5파일만 커밋한다. 다른 미커밋 변경은 제외한다. 운영 배포·푸시 없음. 개발/실기기 주소: `http://192.168.219.106:5000`.

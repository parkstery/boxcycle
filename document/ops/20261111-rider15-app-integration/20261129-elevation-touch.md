# 표고 조작의 숨긴 레일 오작동 보완

- Codex · 11-29 Chief 제보: 스마트폰에서 표고 축소 탭이 숨긴 세계 지도 전체보기 버튼을 작동시킴.
- 원인 경로: window capture pointerdown에서 표고 버튼도 일반 조작으로 분류해 wake. 클릭이 끝나기 전에 레일이 다시 표시되고 터치 영역이 겹칠 수 있었다. 숨김 CSS에는 전환 중 pointer-events 차단도 없었다.
- `RideControlsAutoHide.tsx`: 표고 영역 조작은 레일을 깨우지 않고 원래 표고 버튼에 유지한다. 이미 레일이 보일 때에는 숨김 유예만 갱신한다. 지도 탭·나머지 버튼의 wake는 유지한다.
- `RideControlsAutoHide.css`: 숨김 속성이 있는 동안 레일과 모든 자손의 pointer-events를 차단한다. 배치·모양·카메라 선택지 변경 없음.
- 검증: 지도 관련264/0, build PASS(기존 청크 경고), 관련lint 오류/경고0. 실제 onDown 함수를 AST로 추출해 숨김/표시 상태 표고 조작과 다른 버튼 wake를 검증했다. 첫 시험은 Node strip-only가 지원하지 않는 테스트 클래스의 parameter property 문법으로 실행 전 FAIL, 명시적 필드/생성자로 고쳐 재실행 PASS.
- 실폰 터치·브라우저 좌표 hit-test는 이번 미실행이다. 회귀 단위시험을 실폰 확인으로 대신 보고하지 않는다. 미커밋·미푸시·미배포. 기존 변경과 two-view 타인 수정 보존.

작업 폴더 `C:\20.HDev\boxcycle`. 아래는 Codex가 실행한 재현용 명령이며 사용자 실행 요청이 아니다.

```powershell
npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:quick -- map
npm --prefix "C:\20.HDev\boxcycle\apps\web" run build
```

사용자 앱은 PC·폰 공통 `http://192.168.219.107:5000`. 최신 코드 적용 후 주행 조작이 숨겨진 상태에서 표고 접기/펼치기만 동작하고 세계 지도로 이동하지 않는 것이 확인 기준이다.

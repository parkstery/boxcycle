# 스마트폰 표시 부하 절감 1·2·3

- 담당: Codex · 2026-11-29 · LOCAL_VERIFIED, 미커밋·미푸시·미배포.
- Chief 지시: 현재 발열은 이미 실폰에서 확인. 불필요한 재그리기, 30fps, 보이지 않거나 작은 동행의 비용부터 줄인다.
- 착수 HEAD `ead7fd0d`, `main2`와 원격 추적 브랜치 앞/뒤0. 기존 `two-view-order-metrics.json` 수정 보존. 운영은 기존 `0e56f947`·`77f21592` 릴리스 상태.

## 구현

1. `rideDisplayLoop.ts`·`MapView.tsx`: coarse pointer(스마트폰) 표시 주기30fps, 그 외60fps. 카메라·본인·동행·페이서 표시를 같은 주기로 갱신한다. `?ridefps=30/60`으로 비교. 탭 숨김/지도 영역 비가시 때 rAF 취소, 복귀 때 표시 dt 초기화 후 최신 epoch 위치를 샘플링한다. Mapbox 자체의 사용자 조작·타일 로드·전환 애니메이션은 이 주기에 종속시키지 않는다.
2. `riderRepaint.ts`·`riderPreservedLayer.ts`: 동일 위치·위상·방향·키트·자세가 반복되면 감쇠 여유2.5초 후 repaint 요청 중단. 제스처는 완료 후 원래 자세로 돌아오는 마지막 프레임까지 유지. 첫 라이더의 `setSpecs`/`render` 중복 자세 계산 제거. `rideCameraFollow.ts`는 지형OFF에서 실제 카메라가 이미 목표와 같으면 `jumpTo` 반복 생략.
3. `riderScreenLod.ts`·`riderPreservedLayer.ts`: 동행/페이서의 보수적인 모델 경계를 실제 투영해 화면 밖이면 자세·키트·그리기 생략. 화면 크기24px 아래에서 기존 정적LOD2, 32px 이상에서 상세 복귀(중간은 이전 상태 유지). 근평면 교차/불명확한 투영은 상세 유지. 본인은 기존 줌 기준 유지. 위치·위상 상태와 이름표는 표시 모델 생략 여부로 제거하지 않는다.

동기화 정책·전송·저장·서버/Rules·GLB 자산·고정 디자인 수정 없음. 신규 모듈은 기존 도메인에 지정하고 비교 쿼리/하네스를 도구 등록부에 추가했다.

## 검증과 한계

| 검증 | 결과 |
|---|---|
| 전체 빠른 회귀 | 1,786 PASS / 0 FAIL, 99.1초. 에뮬레이터·하네스8파일은 기존 실행기 제외 기준 |
| 전용·관련 계약 | 첫27 PASS. 전체 회귀에는 신규30fps 자리배정 시험도 포함 |
| peer replay | 변경 전19, 변경 후30fps6시나리오 추가해25 PASS. 재연결 그래프 확인 |
| 동행 간격/전환/잔여 흔들림 게이트 | PASS, requiredFail=0. SSR 병렬 실행 HMR24678 점유 경고는 비치명적 |
| TypeScript·build | PASS. 번들 크기 경고 |
| 전체 lint | 오류0·경고36. 자동 수정하지 않음 |
| 도메인/도구 등록·diff | PASS(도구 기존 만료 경고12) |

실제 제품 Mapbox+라이더+표시 루프를 쓰는 독립 WebGL 하네스(800×360 지도, touch context, SwiftShader) 결과:

| 조건 | 관측 |
|---|---|
| 30fps 기본 | 표시30.24fps, 지도29.75fps |
| 60fps 비교 | 표시55.22fps, 지도54.73fps(소프트웨어 렌더 환경의 관측값) |
| 정지 수렴 후1초 | 표시 루프31회, 지도 렌더0회 |
| 지도 영역 숨김 | 표시0회·지도0회, 다시 보이면 재개 |
| 같은 줌 근거리/원거리 | 상세1명·정적1명 |
| 화면 밖 | 생략1명 |
| 브라우저 실행 오류 | 0 |

정지0렌더는 지형OFF·빈 배경 하네스 결과다. 실제 도로/나무/타일 로딩/움직이는 동행/제스처 등이 있으면 렌더는 필요하다. 지형ON 지상고 보정은 유지했다. 탭 숨김·60/90/120Hz 주기·예외 후 재예약은 주입 시계/이벤트 단위 시험으로 확인했다. 실제 스마트폰 온도·전력·장시간 주행감, 실센서·Firebase 진입 E2E는 이번 미실행. 발열 감소율은 미확정이다.

실패/보완: 첫 명령은 Windows `--import` 드라이브 경로 때문에 ESM 로더 단계에서 실패해 올바른 import로 재실행. 첫 관련quick1415/1은 새 `getCanvas()` 사용에 기존 mapcut 모크가 따라오지 못해 보완 후 전체1786/0. 최초 등록 게이트의 신규 파일/쿼리 누락은 등록 후 통과. Ego의5040 접속 실패는 HTTP 점검으로5000 전환, 캡처2회 timeout 후 headless 전환. 빈 지도도 SDK 토큰 인증이 필요해 기존 앱 토큰으로 실제 그리기를 검증했다.

증거: [수치](evidence/20261129-thermal-display/result.json) · [같은 줌 근거리/원거리](evidence/20261129-thermal-display/mixed.png) · [상세 동행](evidence/20261129-thermal-display/near.png) · [30fps 재연결 재생](evidence/20261129-thermal-display/peer-timeline.png).

## 실행·확인 순서

실행 폴더 `C:\20.HDev\boxcycle\apps\web`. 기존5000 개발 서버 사용. 서버가 없을 때만:

```powershell
Set-Location "C:\20.HDev\boxcycle\apps\web"; npm --prefix "C:\20.HDev\boxcycle\apps\web" run dev -- --port 5000 --strictPort
```

1. PC·같은 Wi-Fi 스마트폰 모두 `http://192.168.219.107:5000/?ridefps=30&fps=1` 하나로 접속한다(11-29 Chief 최종 지시 반영).
2. 기존 방식으로 주행해 카메라·페달·동행을 확인하고 일시정지/재개·탭 전환/복귀 확인.
3. `ridefps=60`으로 바꾸고 새로고침해 같은 조건에서 주행감/발열 비교. 운영 URL은 아직 이전 코드.
4. 후속 Chief가 버튼 복구를 확인하고 커밋을 지시했다. 최신 커밋 상태는 HANDOFF를 따른다. 푸시·배포는 이번 지시 범위에 없다.

자동 재현(첫 명령은 개발 서버 필요):

```powershell
node "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\ride-display-check.run.mjs"
npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:quick
npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:peer-spacing
npm --prefix "C:\20.HDev\boxcycle\apps\web" run build
npm --prefix "C:\20.HDev\boxcycle\apps\web" run lint
node "C:\20.HDev\boxcycle\scripts\check-dep-direction.mjs" --check
node "C:\20.HDev\boxcycle\scripts\check-dev-tools.mjs" --check
```

## LAN 인증 후속

2026-11-29 Codex: Chief가 위 LAN 주소의 `auth/unauthorized-domain` 화면을 제시하고 해제를 지시했다. 안내 전에 허용 여부를 확인하지 못한 부분을 보완했다. 실제 프로젝트 `boxcycle-dc2df`(번호410234803358)의 Auth 설정에 `192.168.219.107`이 없음을 확인하고 `authorizedDomains` 필드만 PATCH했다. 기존7개를 그대로 두고8개로 증가, 관리API 재조회로 정확한 합집합을 확인했다. 실제 앱 API 키와 `Origin/Referer: http://192.168.219.107:5000`으로 SDK 설정API를 조회해 HTTP200 및 해당 호스트 허용을 확인했다. 계정 데이터·Rules·인증 공급자·앱 소스 변경/배포 없음. Google 로그인 완료 자체는 사용자의 새로고침·재시도가 필요하다.

실행 폴더 `C:\20.HDev\boxcycle`. 작업 도구는 토큰을 출력/파일 저장하지 않으며 로컬 `tmp`에 보존했다. 복구용 도메인 목록만 `tmp/lan-auth-domain-before.json`, 변경 결과만 `tmp/lan-auth-domain-result.json`에 있다. 첫 관리API 조회 검사는 응답 이름이 프로젝트ID 대신 프로젝트번호여서 중단됐고, Resource Manager로 ID↔번호 일치를 확인한 뒤 수정·재실행했다.

읽기 전용 재검증:

```powershell
node "C:\20.HDev\boxcycle\tmp\lan-auth-domain-verify.mjs"
```

확인: 기존5000 서버를 그대로 두고 `http://192.168.219.107:5000/?ridefps=30&fps=1` 새로고침 → Google 로그인 또는 Guest 시작. LAN IP가 바뀌면 새 호스트는 별도 허용이 필요하다.

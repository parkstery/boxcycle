# 밀집 표시 마지막 연결 보완

2026-11-29 Supervisor Codex / 구현 MiniMax. Chief는이번작업MiniMax구현을명시했으므로11-22제외지침은이번범위예외. 전역설정변경금지. 기존이전MiniMax실행은Supervisor가중단했고파일보존. 당신은기존구현을완성하는구현담당이다. 타인의변경을되돌리지말것. 커밋/푸시/배포/운영데이터쓰기/서버종료금지. 07/09/10/11문서를모두다시탐색할필요없으며아래확정작업과현행3파일에집중.

## 현재 상태

- 기존추월회귀20개는Codex직접재검PASS. peer replay25개+그래프도PASS.
- 신규dense8개중7개는통과하고감리8곡선기대좌표만0.8mFAIL이었다. 원인:새정렬은raw_i+고정rowoffset이아니라행anchor공통거리다. 시험기대값이옛계약을본다. 기존실패를허용오차완화로감추지말것.
- 초기정지6명분리·패킷속도역할차이·6→4해제step0.04m확인. 기존4→6합류step옆1.999→0.011667m/앞뒤4.5→0.04m로Codex진단통과. 하지만이4→6조건을시험에고정해야한다.
- 새구현파일: apps/web/src/lib/riderPrototype/riderDenseFormation.ts, riderPassingMotion.ts, apps/web/src/components/map/MapView.tsx, apps/web/scripts/rider-preserve/rider-dense-formation.test.ts. 결과08-dense-formation-result.md는임시결과이며아직검증미완료표기가있다.

## 소유와 확정 작업 4개

1. **커브정본유지**: riderPassingMotion.ts의`DENSE_ROUTE_HALF_SPAN_M=4`를없애고같은파일이이미import하는`../rider/riderTurn`의`RIDER_CURVE_HALF_SPAN_M`(13.5)을공유. raw와앞뒤보정거리의위치/접선을항상같은곡선으로샘플. 신규표시때기존커브정책변경금지. 시험도13.5사용.
2. **카메라같은프레임**: MapView.tsx:617근처denseSelfDisplayRef,2800근처cameraTarget,2950근처denseApplied가핵심. 이전프레임전체lngLat를카메라에주면250ms·5m/s에서1.25m새지연. `denseSelfDisplayRef`를제거하고렌더프레임지역변수에현재raw위치/현재apply반환self위치를담아**모델보정완료후동일프레임**camera tick을한번호출. 모델없으면현재rawfallback. 기존카메라옵션/hold/session조건그대로. rawliveLngLatRef/거리/송신/추월판정불변. UI/CSS/카메라선택지불변. 지역변수매프레임초기화로stalepose방지. 카메라tick중복금지.
3. **신규시험정합/추가**: 곡선시험약145행,현재rawDistance12+i*.4. 기존anchor는최소raw거리(변수frontRaw이름은오해소지있지만현행동작). 첫줄4명이같은anchor거리,두번째줄은anchor-2.5. 기대좌표는이표시계약의독립기준으로구하고실제행거리간격도검사. 매프레임새rawspecs·live-self ID·UID별같은raw거리·최종bearing복사. 허용오차늘리지말것. 기존4명이10초달린후2명합류를추가하여기존UID옆/앞뒤step상한검사. route시작0/종점에서6명최종좌표간격도검사. 기존개수/기준삭제금지. unused `out` lint오류도수정.
4. **최종검증/결과**: 타입·변경eslint·전용(기존20+dense)·dep등록확인·quick/build를끝내고08결과를최신화. 자동도메인폴더매핑이면새등록불필요하나dep검사0확인필수. 새소스만수정하고document/HANDOFF/README/타인two-view파일은건드리지말것. 40명상한은기존임시정책이며초과미분리한계는보고에유지. Supervisor가실앱E2E를별도로수행하므로당신은운영브라우저시험금지.

## 복사 가능한 검증 명령

아래한줄씩실행. cwd가필수이면같은행의Set-Location을쓰며명령에서경로누락/백슬래시이스케이프에주의. 같은tsbuildinfo를쓰는build/tsc를병렬로돌리지마라.

```powershell
Set-Location "C:\20.HDev\boxcycle\apps\web"; node --experimental-strip-types --import "file:///C:/20.HDev/boxcycle/apps/web/scripts/s42/register-vite-env.mjs" --test "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-passing-motion.test.ts" "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-seat-replay.test.ts" "C:\20.HDev\boxcycle\apps\web\scripts\peer-sync\server-clock-uncertain.test.ts" "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-dense-formation.test.ts"
Set-Location "C:\20.HDev\boxcycle\apps\web"; npx tsc -b --noEmit "C:\20.HDev\boxcycle\apps\web\tsconfig.json"
Set-Location "C:\20.HDev\boxcycle\apps\web"; npx eslint "C:\20.HDev\boxcycle\apps\web\src\lib\riderPrototype\riderDenseFormation.ts" "C:\20.HDev\boxcycle\apps\web\src\lib\riderPrototype\riderPassingMotion.ts" "C:\20.HDev\boxcycle\apps\web\src\components\map\MapView.tsx" "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-dense-formation.test.ts"
node "C:\20.HDev\boxcycle\scripts\check-dep-direction.mjs" --check
npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:quick
npm --prefix "C:\20.HDev\boxcycle\apps\web" run build
```

모든 답변과 결과는 한국어로 작성한다. 구현과 검증을 완료하고 실패·미실행은 명시한다. 08결과에는 실제 모델명·파일·수치·각 실행 종료코드·40명 상한·실기기 미확인을 구분해 기록한다.

# 02 결과 — 라이더 만화 음영·윤곽선

수행: **Claude Code(Opus 5.5) 직접**(Chief 12-10 「수행해」 지시. 지시서의 수행자는 Codex였으나 Chief가 직접 맡김). 기준 `main2` `0fb54bc0`.
상태: **개발 스위치 뒤 구현·검증 완료. 기본값 변경·커밋·푸시·배포 안 함.**

## 12-11 Chief 결정과 반영

| 항목 | 결정 | 반영 |
|---|---|---|
| 윤곽선 인원 | 4명 | 기본값 4 확정 |
| 자동 품질 | 제안 수용 | 마지막 단계 「나무 1/4·창문 끔·동행 윤곽선 끔」 추가(본인 윤곽선 유지). 디자인 고정 95 문구 갱신. `?ridequality=4` 로 고정 비교 |
| 기본 전환 | 지금은 확정 안 함, 비교할 수 있게 선택 가능 → **12-11 Chief 「라이더 윤곽선을 기본 설정으로」: 기본 켜짐** | FPS 패널(`?fps=1`) 비교 스위치에 「라이더 만화 켬/끔」 버튼. 주행 중에도 바로 바뀜(모델 다시 열기), 선택은 이 기기에 저장 |
| 커밋 | 12-11 Chief 「커밋 푸시 배포해」 | 471601fc·b0a9afa8·cdf50232 푸시, Hosting 배포 |

## 스위치

- FPS 패널 「라이더 만화 켬/끔」 — 「지형 3D」 옆 빈자리. 제품 화면(주행 설정 등)은 바꾸지 않았다.
- `?ridertoon=1` / `?ridertoon=0` — 주소 값이 저장된 선택보다 앞선다. 둘 다 없으면 **켜짐**(12-11 기본 전환). 저장 키를 `rtw.riderToon.v2` 로 바꿔 기본 꺼짐 시절 기기에 남은 「끔」 선택은 버렸다.
- `?toonlines=N` — 측정용 윤곽선 인원(본인 포함). 기본 4. `0` 이면 음영만.
- 개발 접속 예: `http://192.168.219.108:5000/?ridertoon=1` (지시서의 .107은 옛 주소)

## 변경 파일

| 파일 | 내용 |
|---|---|
| `C:\20.HDev\boxcycle\apps\web\src\lib\riderPrototype\riderToon.ts` (신규) | 스위치, 3단 gradient(70·163·255), 재질 교체, 윤곽선 메시·재질, 윤곽선 대상 선택 |
| `C:\20.HDev\boxcycle\apps\web\src\lib\map\riderPreservedLayer.ts` | rider.glb·rider-gestures.glb·rider-lod2.glb 로드 직후(색 키트·리그 생성 전) 재질 교체, 리그 설치·`swapRig` 때 윤곽선 부착, 라이더별 윤곽선 표시, 디버그 상태에 `toon`·`renderStats.outlined` |
| `C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider15-toon.test.ts` (신규) | 단위·계약 5건 |
| `C:\20.HDev\boxcycle\apps\web\e2e\rider-toon.spec.ts` (신규) | 실앱 ON·OFF 전체 주행 흐름 + 동작 캡처 + 주행 중 FPS 패널 켬·끔 전환 |
| `C:\20.HDev\boxcycle\apps\web\src\components\perfLab\FpsPanel.tsx` (12-11) | 「라이더 만화」 비교 버튼 |
| `C:\20.HDev\boxcycle\apps\web\src\lib\map\rideQuality.ts`·`rideEnvironment.ts` (12-11) | 동행 윤곽선 끔 단계 |
| `C:\20.HDev\boxcycle\apps\web\scripts\map\ride-quality.test.ts` (12-11) | 단계 순서 시험 갱신 |
| `C:\20.HDev\boxcycle\document\reference\product\261024-RTW-Chief-지정-디자인-고정.md` (12-11) | 고정 95 문구 |

GLB·뼈·모프·클립·지도 스타일·조명 값은 바꾸지 않았다.

## 구현 요지

- **Step 1 재질**: 원래 재질(전부 `KHR_materials_unlit` 팔레트)의 이름·map·color·vertexColors·투명도·면을 옮긴 `MeshToonMaterial`. 같은 재질을 쓰던 메시는 같은 만화 재질을 공유. 법선이 없는 메시(rider15 전부)는 로드 후 `computeVertexNormals()`. 색 키트가 만들어지기 **전에** 바꾸므로 팔레트 키트(동행·페이서 색)와 LOD2 정점색 키트가 그대로 동작한다. 조명은 레이어의 기존 Ambient·Hemisphere·Key를 그대로 쓴다(추가 광원 없음, 시간대 밝기 조정은 하지 않음).
- **Step 2 윤곽선**: 상세 메시 3개(Rider_Main·Rider_Morph·Bike)마다 뒷면 `#151515` 메시. 원본과 **같은 geometry·skeleton·bindMatrix·`morphTargetInfluences` 배열 참조**. 정점 셰이더에서 스키닝·모프 뒤 보기 공간(라이더 m 공간)의 법선 방향으로 0.005 m 민다. 묶음은 모델 루트 밖(`rig.object` 아래)에 두어 상체 동작 복제(`installThumbClips`)·뼈 이름 탐색에 끼지 않게 했고, 그릴 때마다 원본의 matrixWorld·bindMatrixInverse를 그대로 쓴다. 바퀴는 허브 뼈 회전이라 스키닝으로 같이 돈다.
- **Step 3 부담**: LOD2에는 윤곽선 없음. 본인은 항상, 나머지는 직전 프레임 화면 크기가 큰 순서로 `toonlines`(기본 4)명까지. 자동 품질(고정 95)에 「윤곽선 끔」 단계는 **구현하지 않음**(아래 제안).

## 시험 결과

| 시험 | 결과 |
|---|---|
| `node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./scripts/s42/register-vite-env.mjs --test "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider15-toon.test.ts"` (apps\web에서) | **PASS 5/5** — 스위치 해석, 대상 선택, 재질 이름·map·법선·팔레트 키트, 윤곽선의 geometry·skeleton·bindMatrix·모프 배열 동일 참조와 Fighting 모프 추종, LOD2 정점색 키트 |
| `node "C:\20.HDev\boxcycle\apps\web\scripts\test-quick.mjs"` | **PASS 1869 / 실패 0** |
| `npm.cmd --prefix "C:\20.HDev\boxcycle\apps\web" run build` (tsc·Vite) | **PASS** (기존 번들 크기 경고만) |
| eslint(변경 4파일)·`tsc -b` | **PASS** |
| `npm.cmd --prefix "C:\20.HDev\boxcycle\apps\web" run test:e2e -- rider-toon.spec.ts --workers=1 --retries=0` | **2 passed (3.2분)** — ON·OFF 각각 3·2·1 → running → 카메라 3 → 동작 6종 → 일시정지(FPS 「정지」) → 재개(카메라 3 유지·FPS>0) → 종료 결과. ON은 `renderStats.outlined>0`, OFF는 0. 셰이더 오류 콘솔 0 |

## 캡처 (800×360, 2배 해상도, 카메라 3)

폴더 `C:\20.HDev\boxcycle\document\ops\20261210-rider-toon-outline\shots`
- 나란히 보기: `C:\20.HDev\boxcycle\document\ops\20261210-rider-toon-outline\shots\compare-off-on.png` (왼쪽 OFF·오른쪽 ON; 위에서부터 주행, 엄지척 좌·우, hi 좌·우, 고개 좌·우)
- 개별 캡처(`rider-cam3-*`·`gesture-*`·`ride-cam3-*`)는 커밋하지 않는다. E2E를 다시 돌리면 같은 폴더에 생긴다.

관찰: 동작 6종 모두 ON에서 윤곽선이 팔·손·머리를 따라가고 잔상이 없다. 동행·페이서 색 구분이 유지된다. 바퀴살은 0.5 cm 윤곽선 때문에 바퀴가 검게 뭉쳐 보인다(바퀴살 단순화 필요). 두 실행의 경로 시점이 달라 카메라 각도가 완전히 같지는 않다.

## 성능

| 항목 | OFF | ON(윤곽선 1명당) |
|---|---|---|
| 상세 라이더 드로우콜 | 3 | 6 (+3) |
| 상세 라이더 삼각형 | 14,461 | 28,922 (+14,461) |
| LOD2 | 1 draw · 5,591 tri | 변화 없음 |

윤곽선 4명이면 최대 +12 draw·+57,844 tri. FPS는 headless 소프트웨어 렌더(1프레임 수백 ms)라 비교 의미가 없어 기록하지 않았다.

## 미실행·남은 일

- **미실행**: Step 0의 실제 FPS 기준선(혼자·동행 6명 밀집)과 ON 비교, 동행 6명 밀집과 LOD2 전환 지점 깜빡임, 주행 자세 자동 전환(Hoods→Sprint→Aero)·파이팅·완주 축하의 ON 캡처, 파리 경로(`C:\tempimg\fkdlej1.png`·`C:\tempimg\rider2.png` 장면) 비교. → 개발 서버에서 Chief 폰으로 확인 요청. 파이팅의 윤곽선 모프 추종은 단위 시험으로만 확인했다.
- **Chief 결정 요청**: ① 윤곽선 인원(제안 4명) ② 자동 품질(고정 95)에 「윤곽선 끔」 단계 추가 여부(제안: FPS 하한에서 동행 윤곽선부터 끄고 본인은 유지) ③ 기본 전환 여부 ④ 시간대별 밝기 조정 필요 여부.
- **후속**: 바퀴살 단순화(모델 작업), 디자인 고정 등록(기본 전환 시).

## 12-11 추가 검증

| 시험 | 결과 |
|---|---|
| 만화 단위 7건 + 자동 품질 9건 | **PASS 16/16** (저장·알림·주소 우선, 동행 윤곽선 끔 시 본인 1명, 단계 순서) |
| `node "C:\20.HDev\boxcycle\apps\web\scripts\test-quick.mjs"` | **PASS 1871 / 실패 0** |
| 빌드·`tsc -b`·eslint | **PASS** |
| `npm.cmd --prefix "C:\20.HDev\boxcycle\apps\web" run test:e2e -- rider-toon.spec.ts --workers=1 --retries=0` | **2 passed (3.0분)** — OFF 주행 중 버튼으로 켬(윤곽선>0·저장 1)→끔(윤곽선 0) 후 주행 계속, 이후 전체 흐름 통과. 첫 실행은 조작 버튼 자동 숨김을 띄우지 않아 판정 줄 실패 → 시험만 수정 |
| 미실행 | 실제 저FPS에서 마지막 단계로 내려가 동행 윤곽선이 꺼지는 실앱 확인(단위 시험만), 폰 |

## 12-11 배포

- 푸시 `f248a7c6..cdf50232` (main2). pre-push 게이트 전부 통과(quick 1871/0). 첫 푸시는 등록부 미등록(`ridertoon`·`toonlines`)과 안 쓰는 export 증가로 막혀 `b0a9afa8`·`cdf50232`로 고쳤다.
- Hosting 배포 완료. 운영 `index.html` SHA A7C1A9D74406이 로컬 빌드와 같고, `index-BNAxEmzm.js`에 `rtw.riderToon`, `FpsPanel-B7tJgwaU.js`에 「라이더 만화」 문자열이 있다. Functions·Rules는 변경이 없어 배포하지 않았다.
- 기본은 꺼짐이라 일반 사용자 화면은 그대로다. 운영에서도 `?fps=1`(FPS 패널) 또는 `?ridertoon=1`로 비교할 수 있다.

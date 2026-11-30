# rider15 P200 재이식 검증 기록

2026-11-30 · 후보 `20261130-144134-e497c9cf` · Chief 승인으로 LOD2 기대값 갱신 후 전용·계약 시험 통과. 최초 단계 MiniMax-M3.1-Flash, 후속 수정·감리 Codex.

승인된 후보의 GLB 3개를 복사하고 `candidate.json`을 작성했다. 앱 소스 변경은 `config.ts`의 후보 ID 한 줄이며, 시험 4개에서는 지시된 후보 ID와 계약 시험의 SHA 3개만 교체했다. 이전 후보는 롤백용으로 보존했다.

| GLB | 바이트 | SHA-256 |
|---|---:|---|
| rider.glb | 417,396 | `e497c9cf8067444f541900ad4ec7c27f54daec4ce92b5c57dce2b38fa8f2e037` |
| rider-gestures.glb | 1,170,436 | `72e6f3c11de7bf9d55987ff127865b98cabdba454acb6dc25835e1275f24791c` |
| rider-lod2.glb | 29,960 | `edddc2d495f2eddafb81fc8bbdcbf0535a47b1c495954d31826af80b3e50d896` |

Codex가 복사본과 `http://192.168.219.107:5000`에서 HTTP 200으로 받은 응답을 독립적으로 해시했다. 세 파일 모두 원본 manifest와 크기·해시가 일치했다. 지시 및 후보 명세의 LOD1은 삼각형 14,461, 관절 37, LOD2는 삼각형 5,591이다. 구조 감사 명령은 GLB 경로 인자가 필요한 차이가 있어 별도 실행하지 않았다.

## 실행 결과

```powershell
Set-Location "C:\20.HDev\boxcycle\apps\web"; node --experimental-strip-types --import "file:///C:/20.HDev/boxcycle/apps/web/scripts/s42/register-vite-env.mjs" --test "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider15-rig.test.ts" "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider15-colour-kit.test.ts" "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider15-thumb.test.ts"
node --test "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\preserved-layer-contract.test.mjs"
```

- 전용 시험 22 통과, 1 실패(종료 1). `rider15-colour-kit.test.ts:274`에서 LOD2 헬멧 색상 정점을 127개로 고정했으나 P200 후보는 140개를 반환했다. 같은 시험의 뒤쪽 색상 교체·원복 단언은 이 실패 때문에 도달하지 못했다.
- 자산·레이어 계약 7 통과, 0 실패(종료 0).
- 지침 5장에 따라 ID·SHA 외 실패가 발생해 중단했다. `test:rider-preserve`, `test:quick`, 변경 파일 ESLint, 빌드, 실앱·실폰 전체 회귀, 헬멧 통풍구·손목 육안 확인은 보류했다.
- 최초 중단 시점에는 로컬 설정만 새 후보를 가리켰다.

## 변경 파일 전체 경로

- `C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\preserved-layer-contract.test.mjs`
- `C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider15-colour-kit.test.ts`
- `C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider15-rig.test.ts`
- `C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider15-thumb.test.ts`
- `C:\20.HDev\boxcycle\apps\web\src\lib\riderPrototype\config.ts`
- `C:\20.HDev\boxcycle\document\ops\20261111-rider15-app-integration\README.md`
- `C:\20.HDev\boxcycle\document\ops\HANDOFF.md`
- `C:\20.HDev\boxcycle\apps\web\public\rider\preserved\candidates\20261130-144134-e497c9cf\candidate.json`
- `C:\20.HDev\boxcycle\apps\web\public\rider\preserved\candidates\20261130-144134-e497c9cf\rider-gestures.glb`
- `C:\20.HDev\boxcycle\apps\web\public\rider\preserved\candidates\20261130-144134-e497c9cf\rider-lod2.glb`
- `C:\20.HDev\boxcycle\apps\web\public\rider\preserved\candidates\20261130-144134-e497c9cf\rider.glb`
- `C:\20.HDev\boxcycle\document\ops\20261111-rider15-app-integration\20261130-rider15-p200-reintegration-result.md`

## 140개 승인 후 재검

Chief 승인으로 LOD2 헬멧 색상 정점 기대값을 127에서 140으로 변경했다. 위 전용·계약 두 명령의 시험 파일을 한 번에 실행해 **30/30 통과**했다. 최초 실패에서 도달하지 못한 LOD2 저지·헬멧 색상 교체, 프레임 색상 보존, 본인 원본 복원까지 통과했다. 이 검증을 근거로 로컬 커밋하며 전체 묶음과 주행 검증은 이어서 기록한다.

## 커밋 후 검사

P200 커밋은 `f8634a52`이며 pre-commit ESLint에서 변경 스크립트 5개가 통과했다. 작업 폴더는 `C:\20.HDev\boxcycle`이다.

```powershell
npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:rider-preserve
npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:quick
npm --prefix "C:\20.HDev\boxcycle\apps\web" run build
node "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\audit-rider-glb-structure.mjs" "C:\20.HDev\boxcycle\apps\web\public\rider\preserved\candidates\20261130-144134-e497c9cf\rider.glb"
node "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\audit-rider-glb-structure.mjs" "C:\20.HDev\boxcycle\apps\web\public\rider\preserved\candidates\20261130-144134-e497c9cf\rider-gestures.glb"
node "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\audit-rider-glb-structure.mjs" "C:\20.HDev\boxcycle\apps\web\public\rider\preserved\candidates\20261130-144134-e497c9cf\rider-lod2.glb"
```

- 보존 시험 64개, 빠른 회귀 1,826개 통과. 빌드 성공. 기존 번들 크기 경고가 출력됐다.
- 구조 감사 도구의 사용법에 맞춰 입력 GLB를 명시했다. 기본 GLB는 삼각형 14,461개, 라이더 스킨 관절 37개, 클립 3개, 모프 51개다. 동작 GLB는 삼각형 14,461개, 관절 37개, 클립 11개, 모프 135개다. LOD2는 삼각형 5,591개의 정적 모델이다. 모프 수는 GLB의 메시 프리미티브에서 확인했다.

- 격리 Chromium 실앱 재시험 1/1 통과. 800×360에서 P200 기본 GLB HTTP 성공, 3→2→1, running, 카메라 3번, 일시정지 FPS 정지, 재개 FPS 회복, 수동 종료와 결과 화면, 종료 후 지도 정착·조작 재렌더를 확인했다.
- 첫 시도는 시험용 FPS 패널이 초기 위치 버튼을 가려 120초 시간 초과했다. 재시험은 임시 시험에서 패널의 클릭 수신만 해제했다. 제품 파일에는 변경이 없다. 임시 스펙과 두 실행 로그는 `C:\20.HDev\boxcycle\.out`에 보관했다.
- 실폰·실센서 시험은 미실행이다. 가로 화면에서 헬멧 통풍구, 고개 돌리기·엄지척 중 핸들 잡은 손목, LOD2 전환과 마일스톤 만세의 육안 확인은 남아 있다. 실기기 확인 주소는 http://192.168.219.107:5000 이다.
- 이 검증 시점에는 이식과 검증 문서를 로컬에 커밋했다. 후속 배포 결과는 아래에 기록했다.
격리 E2E 실행 명령은 아래와 같다. 임시 스펙은 실행 후 e2e 폴더에서 보관 폴더로 옮겼다.

```powershell
Set-Location "C:\20.HDev\boxcycle\apps\web"; node "C:\20.HDev\boxcycle\apps\web\scripts\e2e\run-with-deadline.mjs" --limit-sec 240 -- node "C:\20.HDev\boxcycle\apps\web\scripts\e2e\run-with-functions-emulator.mjs" 'node "C:/20.HDev/boxcycle/node_modules/@playwright/test/cli.js" test p200-supervisor --workers=1 --retries=0'
```

## 운영 Hosting 배포

- Chief 승인 후 Codex가 이식 커밋 f8634a52와 검증 커밋 49ad1931을 main2에 푸시했다. 첫 시도는 Git Bash의 사용자 npm 래퍼 실행 오류로 중단됐다. 해당 푸시 프로세스에서 Node.js 설치 경로를 우선해 재실행했고, 적용 게이트와 빠른 회귀 1,826개가 통과했다.
- 배포 명령은 아래와 같다. 빌드와 boxcycle-dc2df Hosting 릴리스가 성공했다.

```powershell
Set-Location "C:\20.HDev\boxcycle"; npm --prefix "C:\20.HDev\boxcycle" run deploy:hosting -- --project boxcycle-dc2df
```

- 운영 진입 HTML, 번들 index-CzaOcOji.js, candidate.json의 SHA-256은 빌드와 일치했다. 번들이 참조하는 후보는 20261130-144134-e497c9cf다. 기본, 동작, LOD2 GLB 세 파일은 각각 417,396, 1,170,436, 29,960바이트로 승인 SHA-256과 모두 일치했다.
- 운영 실기기에서 왼손 엄지척 중 오른손이 핸들을 잡은 상태로 유지되는지는 미확인이다. [운영 앱](https://boxcycle-dc2df.web.app/)

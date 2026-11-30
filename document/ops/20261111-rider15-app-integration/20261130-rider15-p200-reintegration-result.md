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

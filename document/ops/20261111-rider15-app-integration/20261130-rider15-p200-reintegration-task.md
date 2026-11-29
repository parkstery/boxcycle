# rider15 P200 재이식 지시 (모델 작업 세션 → SpinAtlas)

작성 2026-11-30 · 개정 2026-11-30 06:58(모델 세션 Claude, 앱 코드·새 모델 대조 점검 반영) · 승인: Chief(구디)
상태: **대기 — boxcycle 세션이 진행**

## 0. 한 줄 요약

rider15는 이미 앱에 이식되어 기본 모델로 쓰이고 있다(후보 `20261127-160608-8767e93a`, 11-27 이식·11-28 동작 파일 교체). 이번에는 **모델의 동작 오류 수정(P200)과 추가 경량화(P195~P199)**를 반영하려고 **같은 방식으로 후보만 바꿔 끼운다.** 새 구조·새 코드는 만들지 않는다.

## 1. 재이식 사유

> `P숫자`는 모델 쪽 개발 단계 번호다. 이름에 P 번호가 붙은 파일·폴더는 없으니 찾지 말 것. 파일 구분은 아래 SHA-256과 후보 ID로 한다(`rider.glb`는 P199~P200이 같고, P200은 `rider-gestures.glb` SHA `72e6f3c1…`로 구분). P200이라는 이름은 모델 저장소(`C:\Users\kdrea\OneDrive\Documents\img`)의 git 태그 `rider15-v3.0-P200`에만 있다.

| 구분 | 단계 | 바뀐 것 | 앱에서 보이는 차이 |
|---|---|---|---|
| **동작 오류 수정** | P200 | 고개 돌리기(`Head_Left_45`/`Head_Right_45`)·엄지척(`LookThumb_Left`/`_Right`)에서 **핸들 잡은 손목이 최대 108° 돌던 문제**를 고침. 핸들 잡은 손이 `Ride_Hoods`와 같음 | 추월 엄지척·고개 돌리기 때 핸들 잡은 손이 자연스러움 |
| 겉모습 | P195 | 헬멧 통풍구 5개를 검은색으로 막음 | 헬멧 구멍이 머리카락색으로 보이던 것이 사라짐 |
| 경량화 | P196 | 어느 방향에서도 안 보이는 삼각형 제거 | 없음 |
| 경량화 | P197·P199 | 작은 부품 단순화(신발 스트랩, 체인, 변속기, 레버, 고글, 포크 아크, 핸들 후드 등) | 거의 없음 |
| 경량화 | P198 | 중복 삼각형·정점, 안 쓰는 텍스처, 가중치 없는 관절 `thumb_L/R` 제거, `elbow_L/R`는 노드만 남기고 스킨에서 뺌 | 없음 |

수치: LOD1 삼각형 17,743 → **14,461**, 라이더 스킨 관절 41 → **37**, LOD2 삼각형 5,598 → **5,591**, 드로우콜 3(LOD2 1) 그대로. `rider.glb` 435,288 → 417,396 B, `rider-gestures.glb` 1,224,456 → 1,170,436 B, `rider-lod2.glb` 33,376 → 29,960 B.

## 2. 기존 이식에서 그대로 쓰는 것

이전 이식 기록: [20261127-v3-integration-progress.md](20261127-v3-integration-progress.md), 11-28 동작 파일 교체는 기존 `candidate.json`의 `gesturesRevision`.

| 항목 | 기존 방식(유지) |
|---|---|
| 후보 폴더 | `apps/web/public/rider/preserved/candidates/<후보ID>/`에 **`rider.glb`·`rider-gestures.glb`·`rider-lod2.glb`·`candidate.json` 4개** |
| 후보 ID | `YYYYMMDD-HHMMSS-<rider.glb SHA-256 앞 8자>` → 이번 `…-e497c9cf` |
| 전환 | `config.ts`의 `PRESERVED_RIDER_MODELS.rider15.candidateId` 한 줄. `PRESERVED_RIDER_ACTIVE_MODEL`은 이미 `"rider15"` |
| 만세 | `rideMilestoneLayer.ts`가 rider15일 때 후보 폴더의 `rider-gestures.glb`를 연다 → 작업 없음 |
| 되돌리기 | 기존 후보 `20261127-160608-8767e93a` 폴더를 지우지 않고 남김. 되돌릴 때는 candidateId와 시험 기대값만 원래대로 |
| LOD | 앱은 LOD1(줌 19 이상)·LOD2만 쓴다. **LOD1.5(`rider-lod15*.glb`)·`rider-hoods.glb`는 넣지 않는다**(앱에 쓰는 코드가 없고 배포 크기만 늘어남). 쓰려면 별도 Chief 결정 |
| 커밋 | 바뀐 파일만. 지난번처럼 자산·연결을 나눠도 됨 |

## 3. 점검 결과 (모델 세션이 앱 코드·새 파일을 직접 대조함, 11-30)

- **뼈·모프·클립 이름**: 새 `rider.glb`·`rider-gestures.glb`는 기존 파일에서 노드 `thumb_L/R` 2개만 빠졌다. 모프 이름(51/135)·클립(3/11)·재질(`P67 shared palette`)·메시 이름(3개)·LOD2 메시 `P79_LOD2`는 **완전히 같다**.
- **앱 코드가 이름으로 찾는 것**: `thumb_L/R`는 앱·시험 어디서도 안 쓴다. `rider15HoodsClip.ts`는 `shoulder→elbow→wrist`의 부모·자식 사슬을 확인하는데, 새 파일에서도 사슬이 그대로이고 `elbow_L/R`에 클립 트랙(이동·회전)도 남아 있다. `rider15Rig.ts`가 쓰는 `wristfix_*`·`elbow_volume_*`·`forearmrot_*`도 그대로 있다.
- **시험이 이름으로 찾는 모프**(`Correct_Cheer_L_21`, `Correct_ThumbUp_Left_21`, `L_Fingers_Curl`, `L_Thumb_Up`, `P72_Ride_Hoods_33`): 새 동작 파일에 모두 있다.
- **삼각형·관절·모프 수를 고정한 시험은 없다.** 이 값들은 결과 문서에 기록만 한다(아래 5단계의 구조 감사).
- **이전 지시문의 오류 정정**: `preserved-layer-contract.test.mjs`는 `rider.glb`만이 아니라 **`glb`·`lod2`·`gestures` 세 파일의 SHA-256 전체**와 `status: "APP_APPROVED_PRODUCT_ACTIVE"`를 확인한다.
- **`candidate.draft.json`을 그대로 쓰면 시험이 깨진다**: 초안의 `status`는 `MODEL_READY_APP_NOT_INTEGRATED`, `replaces`는 옛 P80 후보, `files`에는 넣지 않을 lod15·hoods가 들어 있다(4단계에서 고친다).
- **모델 폴더의 `SPINATLAS_rider15_V3.0_교체지침.md` 1장·4장은 11-27 첫 이식 전 상태**(활성 모델 rider14, 만세 파일 교체 필요 등)라 지금 앱과 맞지 않는다. 사양(3장)만 참고하고 순서는 이 문서를 따른다.

## 4. 작업 순서

시작 전에 `node "C:\20.HDev\boxcycle\scripts\handoff-check.mjs"`를 실행하고 HANDOFF를 읽은 뒤 「진행 중」에 두 줄을 적는다. 단순 작업(복사·SHA 대조·ID 바꾸기·시험 실행)은 CLAUDE.md 규칙대로 MiniMax(`mcode exec`)에 맡기고, Supervisor가 결과를 감리한다.

1. **후보 폴더 만들기**
   - 원본(읽기만): `C:\Users\kdrea\OneDrive\Documents\img\rider15_model_work\V3.0_lite\`
   - 새 폴더: `C:\20.HDev\boxcycle\apps\web\public\rider\preserved\candidates\<YYYYMMDD-HHMMSS>-e497c9cf\` (스테이징 시각, KST)
   - 복사: `rider.glb`, `rider-gestures.glb`, `rider-lod2.glb`
   - 복사본 크기·SHA-256을 원본 `manifest.json`과 대조:

| 파일 | 크기 | SHA-256 |
|---|---:|---|
| `rider.glb` | 417,396 | `e497c9cf8067444f541900ad4ec7c27f54daec4ce92b5c57dce2b38fa8f2e037` |
| `rider-gestures.glb` | 1,170,436 | `72e6f3c11de7bf9d55987ff127865b98cabdba454acb6dc25835e1275f24791c` |
| `rider-lod2.glb` | 29,960 | `edddc2d495f2eddafb81fc8bbdcbf0535a47b1c495954d31826af80b3e50d896` |

2. **`candidate.json` 만들기** — 기존 `20261127-160608-8767e93a\candidate.json` 형식을 따르고 내용은 `candidate.draft.json`에서 가져온다.
   - `files`·`bytes`·`sha256`: `glb`·`lod2`·`gestures` 3개만(lod15·lod15Gestures·hoods 키 삭제)
   - `near`: triangles 14461, primitives 3, skinJoints 37, baseClip `Ride_Hoods` / `lod2`: triangles 5591, primitives 1, static true / `lod15` 블록 삭제
   - `stage`: `APP_CUSTOM_LAYER_CANDIDATE`, `status`: `APP_APPROVED_PRODUCT_ACTIVE`
   - `replaces`: `rider15 candidate 20261127-160608-8767e93a (P193+P194 gestures)`
   - `candidateId`, `stagedAtKst`(예 `2026-11-30T07:10:00+09:00`), `appApprovedAtKst`: `2026-11-30`, `appApprovalTarget`: `Chief 11-30 P200 재이식 지시(동작 오류 수정·추가 경량화)`
   - `candidateIdSuggestion` 키는 삭제, `gesturesRevision`은 넣지 않음(세 파일이 한 세트)
3. **설정**: `C:\20.HDev\boxcycle\apps\web\src\lib\riderPrototype\config.ts` 20행 `candidateId`를 새 ID로. **앱 코드는 이 한 줄만 바꾼다.**
4. **시험 기대값 4개 파일**
   - `C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\preserved-layer-contract.test.mjs`: 33행 candidateId, 40~42행 SHA-256 3개(위 표). 42행 주석은 `11-30 P200` 등으로
   - `C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider15-rig.test.ts` 22행 `RIDER15_ID`
   - `C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider15-colour-kit.test.ts` 38행 `RIDER15_ID`
   - `C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider15-thumb.test.ts` 9·32·58·87·103행 `id`
   - 바꾼 뒤 `8767e93a`가 `apps/web/src`·`apps/web/scripts`에 남지 않았는지 검색(기존 후보 폴더 자체는 남김)
5. **검사** — 명령·통과·실패·미실행 이유를 나눠 기록
   - rider15 전용: `Set-Location "C:\20.HDev\boxcycle\apps\web"; node --experimental-strip-types --import "C:\20.HDev\boxcycle\apps\web\scripts\s42\register-vite-env.mjs" --test "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider15-rig.test.ts" "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider15-colour-kit.test.ts" "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider15-thumb.test.ts"`
   - 계약: `node --test "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\preserved-layer-contract.test.mjs"`
   - 기존 묶음: `Set-Location "C:\20.HDev\boxcycle\apps\web"; npm run test:rider-preserve`, `npm run test:quick`
   - 구조 감사(기록용): `node "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\audit-rider-glb-structure.mjs"` — 새 후보를 가리키는지 확인하고 삼각형·관절·모프 수를 결과 문서에 남김
   - 바뀐 파일 eslint, `tsc -b`(또는 `npm run build`)
   - 시험 실패가 기대값(ID·SHA) 외의 이유라면 코드를 고치지 말고 멈춰서 보고
6. **실기기 확인** — `http://192.168.219.107:5000` 하나만 사용
   - 주행 전체 흐름: 시작(3·2·1) → running → 카메라 선택 → 일시정지(FPS 0) → 재개 → 종료(idle/결과 화면)
   - 헬멧 통풍구가 막혀 보이는지(머리카락색 구멍 없음)
   - **추월 엄지척·고개 돌리기 때 핸들 잡은 손목이 돌지 않는지** (이번 재이식의 핵심)
   - 페달링·바퀴 회전, 저지·헬멧 색 바꾸기(본인·동행·페이서), 줌 19 경계에서 LOD2 전환, 마일스톤 만세
   - `LookHi_Left/Right`·`Celebrate_Open`·`Fighting_R`의 손목은 **고치지 않는다.** 시작·끝에 손목이 도는 등 이상이 보이면 화면·시점만 기록해 보고(모델 세션이 고침)
   - 확인하지 못한 단계는 따로 적고 완료로 보고하지 않는다
7. **기록·커밋**
   - 결과 문서 `C:\20.HDev\boxcycle\document\ops\20261111-rider15-app-integration\20261130-rider15-p200-reintegration-result.md`, README 맨 위 줄 갱신, HANDOFF 갱신
   - 커밋: 새 후보 폴더 4개 파일, `config.ts`, 시험 4개, 결과 문서·README·HANDOFF 중 이번에 바꾼 부분만. `git add -A`·`--no-verify` 금지, CRLF 처리는 `boxcycle-safe-commit` 절차대로. 다른 세션의 미커밋 변경은 그대로 둔다
   - 푸시·배포는 하지 않는다(Chief 지시 시)

## 5. 멈추고 질문할 때

- 지시와 실제 코드(행 번호·이름·경로)가 다를 때
- 기대값 외 이유로 시험이 실패할 때, 또는 앱 코드를 `config.ts` 한 줄 밖에서 고쳐야 할 것 같을 때
- 실기기에서 새 모델 때문으로 보이는 이상(뼈·모프·색·LOD)이 보일 때 — 되돌리기는 candidateId를 `20261127-160608-8767e93a`로

## 6. 참고

- 모델 사양: `C:\Users\kdrea\OneDrive\Documents\img\rider15_model_work\V3.0_lite\SPINATLAS_rider15_V3.0_교체지침.md` 3장, `manifest.json`
- 모델 최종 상태: img 저장소 태그 `rider15-v3.0-P200`(커밋 `0cd1372`), 문서 정리 커밋 `9217c0a`(브랜치 `v3.0-rider15`). 모델 폴더는 읽기만 하고 고치지 않는다
- 모델 개발 기록: `C:\Users\kdrea\OneDrive\Documents\img\rider15_model_work\V3.0_master\docs\rider15_V3.0_개발보고서.md` 맨 앞 「읽기 전에 — P 번호」, 9.6~9.11절
- 모델 문제는 구디를 거쳐 모델 세션(`C:\Users\kdrea\OneDrive\Documents\img\rider15_model_work\`)으로

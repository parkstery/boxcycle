# rider15 P200 재이식 지시 (모델 작업 세션 → SpinAtlas)

작성 2026-11-30 · 의뢰: 모델 작업 세션(Claude, img 저장소 `v3.0-rider15`) · 승인: Chief(구디) 지시로 의뢰
상태: **대기 — 이 문서를 받은 SpinAtlas 세션이 진행**

## 1. 왜 다시 이식하나

앱은 지금 `20261127-160608-8767e93a`(모델 P193 + 11-28에 동작 파일만 P194로 교체)를 쓴다. 그 뒤 모델이 P195~P200까지 갱신됐다.

| 단계 | 바뀐 것 | 앱에 보이는 차이 |
|---|---|---|
| P195 | 헬멧 통풍구 5개를 검은색으로 막음 | 헬멧 구멍이 머리카락색으로 보임 |
| P196 | 어느 방향에서도 안 보이는 삼각형 제거 | 없음 |
| P197·P199 | 앱 크기에서 구분 안 되는 작은 부품 단순화(신발 스트랩, 체인, 변속기, 레버, 고글, 포크 아크, 핸들 후드 등) | 거의 없음(깊이 비교로 비쳐 보이는 픽셀 0) |
| P198 | 데이터 정리: 지운 클립 전용 모프 19개, 중복 삼각형·정점, 안 쓰는 텍스처, 가중치 없는 관절 `thumb_L/R` 제거, `elbow_L/R`는 노드만 남기고 스킨에서 뺌 | 없음(11클립 자세 결과 동일) |
| P200 | **고개 돌리기(`Head_Left_45`/`Head_Right_45`)·엄지척(`LookThumb_Left`/`Right`)에서 핸들을 잡은 손목이 돌던 문제 수정** | 추월 엄지척·고개 돌리기 때 핸들 잡은 손이 `Ride_Hoods`와 같음(예전엔 손목이 최대 108° 돌았음) |

LOD1 삼각형 17,743(P193) → 14,461, 스킨 관절 41 → 37, 드로우콜 3 그대로. 뼈·클립·메시·재질 이름, 팔레트 칸, LOD2 메시 이름은 그대로다.

## 2. 넣을 파일

원본 폴더: `C:\Users\kdrea\OneDrive\Documents\img\rider15_model_work\V3.0_lite\` (manifest.json SHA-256과 일치 확인됨)

| 파일 | 크기 | SHA-256 앞 8자 |
|---|---:|---|
| `rider.glb` | 417,396 B | `e497c9cf` |
| `rider-gestures.glb` | 1,170,436 B | `72e6f3c1` |
| `rider-lod2.glb` | 29,960 B | `edddc2d4` |
| `rider-lod15.glb`, `rider-lod15-gestures.glb` | 319,552 / 907,932 B | LOD1.5 쓸 때만 |
| `candidate.draft.json` | | `candidate.json`의 초안 |

- 새 후보 ID: `YYYYMMDD-HHMMSS-e497c9cf` (스테이징 시각 + `rider.glb` SHA-256 앞 8자)
- 상세 사양·주의점: `C:\Users\kdrea\OneDrive\Documents\img\rider15_model_work\V3.0_lite\SPINATLAS_rider15_V3.0_교체지침.md`
- 모델 개발 기록: `C:\Users\kdrea\OneDrive\Documents\img\rider15_model_work\V3.0_master\docs\rider15_V3.0_개발보고서.md` 9.6~9.11절

## 3. 작업 순서

1. **후보 폴더**: `C:\20.HDev\boxcycle\apps\web\public\rider\preserved\candidates\<새 후보ID>\`에 `rider.glb`, `rider-gestures.glb`, `rider-lod2.glb`를 복사하고 SHA-256을 위 표·manifest와 대조. `candidate.draft.json`을 `candidate.json`으로 복사해 스테이징 시각·후보 ID를 채움. 기존 `20261127-160608-8767e93a` 폴더는 지우지 않음(되돌리기용).
2. **설정**: `apps/web/src/lib/riderPrototype/config.ts`의 `rider15.candidateId`를 새 ID로. `PRESERVED_RIDER_ACTIVE_MODEL`은 이미 `"rider15"`.
3. **시험 기대값**: 후보 ID·해시를 고정한 시험을 새 값으로.
   - `apps/web/scripts/rider-preserve/preserved-layer-contract.test.mjs`(candidateId, glb SHA-256 전체: manifest.json의 `rider.glb` sha256)
   - `apps/web/scripts/rider-preserve/rider15-rig.test.ts`, `rider15-colour-kit.test.ts`, `rider15-thumb.test.ts`(`RIDER15_ID`/`id`)
   - 삼각형 수·관절 수·모프 수를 고정한 기대값이 있으면 새 값으로: LOD1 삼각형 14,461, 스킨 관절 37(+자전거 3), 모프 `rider.glb` 51 / `rider-gestures.glb` 135
4. **마일스톤 만세**: `rideMilestoneLayer.ts`는 rider15일 때 후보 폴더의 `rider-gestures.glb`를 연다(299행) — 추가 작업 없음. 예전 `public/rider/celebration/rider15-gestures.glb`는 그대로 둬도 됨.
5. **검사**(저장소 규칙대로):
   - 관련 시험: `node --test`/`tsx`로 `scripts/rider-preserve` 시험, 바뀐 파일 타입 검사·eslint, `test:quick`
   - 실제 앱(LAN 단일 주소 `http://192.168.219.107:5000`): 시작(3·2·1)→running→카메라 선택→일시정지→재개→종료 회귀
   - 화면 확인: 헬멧 통풍구가 막혀 보이는지, 페달링·바퀴 회전, 저지·헬멧 색 바꾸기(본인·동행·페이서), LOD2 전환, **추월 엄지척·hi 때 핸들 잡은 손목이 돌지 않는지**, 마일스톤 만세
6. **커밋**: 바뀐 파일만 스테이징(다른 세션의 미커밋 변경 24건 보존, `--no-verify` 금지, CRLF 처리). 푸시·배포는 Chief 지시가 있을 때.

## 4. 앱 코드에 영향이 없는 이유 (확인한 것)

- 앱은 뼈를 이름으로 찾음(`getObjectByName`). 지운 `thumb_L/R`은 앱·시험 어디서도 쓰지 않음(검색 확인). `elbow_L/R`·`foot_L/R` 노드는 그대로 있음(`rider15-rig.test.ts`의 `foot_L` 접점 기준 유지)
- 모델 쪽에서 three.js 0.160 로더로 세 파일을 읽어 Ride_Hoods 1초 시점 왼발 위치가 이전과 같고(0.1 mm), 엄지척·고개 돌리기 때 핸들 잡은 손목 위치 차이 0.00 mm·회전 1.1° 이내임을 확인
- 파일별 모프 수(51/135/17)는 이전과 같아 `Rider15Rig.installThumbClips`의 모프 짝 맞추기 조건이 그대로 맞음

## 5. 남은 확인 (모델 쪽에서 아직 안 한 것)

- LookHi·만세·파이팅 클립도 예전 주행 자세 기준이라, 동작 시작·끝에 손목이 도는 현상이 있을 수 있음. 앱에서 보이면 모델 세션에 알려 주면 고침
- 앱 화면·실폰 확인은 이 이식 작업에서 처음 함

## 6. 결과 보고

이 묶음(`document/ops/20261111-rider15-app-integration/`)에 결과 문서를 남기고 README·HANDOFF 규칙대로 기록. 모델 문제를 발견하면 모델 폴더 `C:\Users\kdrea\OneDrive\Documents\img\rider15_model_work\`의 담당 세션(구디 경유)으로.

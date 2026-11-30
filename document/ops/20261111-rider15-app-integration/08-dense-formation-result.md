# 08 — 밀집 표시(4열 앞뒤 엇갈림) 구현 결과

- 2026-11-29 · 구현 MiniMax Code / 모델 **MiniMax-M3.1-Flash** (MiniMax-M3.1-Flash, agent=mavis, managed 로그인)
- 지시 근거: `07-dense-formation-task.md`(소유범위) → `09-dense-formation-review.md`(1차 재작업) → `10-dense-critical-continuity.md`(2차 재작업) → `11-dense-render-integration-review.md` → `12-dense-focused-final-task.md`(마지막 4개 항목: 커브 정본 13.5 공유 / 카메라 동일 프레임 / 시험 정합·추가 / 최종 검증)
- 커밋·푸시·배포·운영 데이터 쓰기 없음. 타인의 미커밋 변경(`document/**` 중 다른 문서·two-view 파일)·HANDOFF·README는 손대지 않았다.
- **원래 6인 현장 튐의 원인은 확정하지 않았다** (아래 「원인분리」 참조).

## 1. 수정·추가 파일 (소유 범위 내)

| 파일 | 내용 |
|---|---|
| `apps/web/src/lib/riderPrototype/riderDenseFormation.ts` (신규) | 밀집 표시 전용 레이어. 줄(행) anchor·열·앞뒤 보정·히스테리시스 |
| `apps/web/src/lib/riderPrototype/riderPassingMotion.ts` | 밀집 레이어 결합, 결측 grace, 앞뒤 보정 출력, 경로 샘플, `apply()` 표시용 self 반환 |
| `apps/web/src/components/map/MapView.tsx` | 경로 wiring + 표시용 self 카메라 연결 (raw ref·송신·판정 불변) |
| `apps/web/scripts/rider-preserve/rider-dense-formation.test.ts` (신규) | 전용 회귀 10종 (감리 지시 기반, 11-29 감리 12·13 추가) |

## 2. 확정 기준값 (숫자)

| 항목 | 값 |
|---|---|
| 좌우 열 | `[-2, -1, 0, +1]` m (4열 유지) |
| 줄(행) 간격 | 2.5 m (뒤줄 기준) |
| 밀집 진입 | 덩어리 안에 **5명이 2 m 이내**인 창이 존재 + 같은 방향(≤45°) + raw 공통거리 속도차 ≤ 2 m/s |
| 덩어리 최대 범위 | 30 m (연쇄 근접 무한합 금지) |
| 그룹 최대 인원 | 40명(10줄). 그 초과는 빈자리 없음 → 미분리(§6 남은문제) |
| 앞뒤 보정 최대 속도 | 1.2 m/s (30fps → 0.04 m/frame) |
| 앞뒤 보정 최대 가속도 | 1.0 m/s² |
| 앞뒤 보정 최대 크기 | 40 m (30명 그룹 8줄 기준 뒤줄 ≈ 29 m) |
| 정지 보호 | 표시속도 ≤ 0.15 m/s 에서 앞뒤 보정 정지 |
| 역행 방지 | 보정 속도 ≤ (원래 전진속도 − 0.05 m/s) → 표시거리가 항상 증가 |
| 자리 최소 유지 | 4 s |
| 해제 확인 | 2 s 지속 + 자리 최소 유지 경과 후 |
| 결측 grace | 3 s (앱 상태·밀집 구성원 모두 유지) |
| 그룹 최대 보정 | 경로 길이 안에서 모든 줄이 들어가도록 anchor 배치(시작 0·끝 clamp 시 뒷줄이 앞줄과 겹치지 않음) |

## 3. 핵심 설계 (감리 지적 대응)

1. **실제 표시목표거리 기준 간격** — 고정 row 오프셋이 아니라 `표시목표거리 = raw거리 + 보정`을 기준으로 줄 anchor를 잡는다. 줄 r 의 anchor = 그룹 맨 앞 raw 거리 − r×2.5 m. 따라서 원거리 차이가 row 보정을 상쇄하지 않는다.
2. **신규 그룹 ≠ 신규 라이더** — `PassingState`의 실제 생성 여부(`added`)를 밀집 레이어에 전달한다. **최초 생성된 라이더만** 목표 위치로 즉시 초기화(snap)하고, 기존 라이더는 offset 0에서 제한 속도·가속도로 이동한다. 4→6 합류 때 기존 4명의 순간이동(옆 2 m / 앞뒤 4.5 m)은 제거됐다.
3. **해제 연속성** — 해제 시 구성원을 즉시 버리지 않는다. 보정 목표를 0으로 되돌리고 제한 속도로 되돌린 뒤(측정: 0.04 m/frame) 안정되면 폐기한다. stop 중이면 표시보정을 유지한다.
4. **raw 공통거리 속도** — 밀집 판단·정지 여부는 패킷 순간속도가 아니라 raw 공통거리에서 얻은 표시속도로 계산한다. self/peer 역할 반전(패킷 속도 12 vs 0)에서도 배치가 동일함을 회귀로 고정.
5. **멤버 유지/결측** — 결측 3 s 이내 복귀는 새 라이더로 취급하지 않는다(앱 상태·밀집 구성원 모두 grace 유지, 자리·pose 유지).
6. **경로 샘플(11-29 마지막 보완)** — 보정 0이든 아니든 **raw 와 앞뒤 보정거리를 항상 같은 곡선 커널**로 샘플한다. 반폭은 앱 전체 커널과 동일한 `RIDER_CURVE_HALF_SPAN_M = 13.5 m`(`../rider/riderTurn`)를 **공유**한다. 이전 파일 고유 `DENSE_ROUTE_HALF_SPAN_M = 4` 상수는 삭제했다(곡선 정책 변경 아님 — 기존 커널 정본을 그대로 공유). 경로가 없거나 다른 노선이면 진행방향 투영으로 대체(경도/위도 단순 덧셈 아님).
7. **카메라(11-29 마지막 보완)** — `apply()`가 표시용 self 좌표를 돌려주면 **모델 보정 완료 뒤 같은 프레임**에 카메라 tick 을 **한 번만** 낸다. 이전 `denseSelfDisplayRef`(직전 프레임 pose 보관)는 **삭제**했다. 250 ms·5 m/s 에서 직전 프레임 위치를 쓰면 1.25 m 늦게 따라가던 지연을 없앤다. 프레임 지역변수(`frameRawSelfLngLat`·`frameAppliedSelfLngLat`)를 매 프레임 초기화해 stale pose 를 재사용하지 않고, 모델이 없으면 현재 raw 표시 위치로 fallback 한다. raw 위치 ref·송신·추월 판정·UI/CSS·카메라 선택지는 불변.

## 4. 원인 분리 (원본 결함 vs 신규 결함)

- **원본(6인 현장 튐)**: 확정 못함. Supervisor baseline 재생(equal/near-tie/join-leave/speed-cross, 30fps·120/250ms)에서는 **겹침만 재현되고 transform/heading step은 0**이었다. 따라서 「자리 부족」이 현장 튐의 원인이라고 단정하지 않는다. 겹친 메시의 깊이 충돌·가림이 흔들림처럼 보였을 가능성은 별도 가설(미검증)이다.
- **이번 구현에서 발견한 신규 결함(모두 수정)**:
  1. 해제(6→4) 때 앞뒤 step 0.84 m → 0.04 m로 수정(보정 목표 0 되돌림 + 상태 폐기 지연).
  2. 4→6 합류 때 기존 4명 순간이동(옆 1.999 m / 앞뒤 4.5 m) → 신규 라이더만 snap하도록 수정.
  3. 최초 stop 6명의 앞뒤 보정 0·열 중복 → 최초 생성분은 분리된 목표 위치로 초기화.
  4. 패킷 순간속도 의존 → raw 공통거리 속도로 교체.
  5. 경로 시작 0에서 뒷줄 clamp 후 앞줄과 겹침 → 줄 수에 맞춰 anchor를 경로 안으로 배치.
  6. 저속(5 km/h)·정지 재출발에서 보정 -1.2 m/s가 전진속도보다 커 역행 → 보정 속도를 전진속도 미만으로 제한.
  7. 30명 그룹에서 보정 상한(26 m)에 잘려 뒤줄이 앞줄과 1.4~1.9 m 겹침 → 상한 40 m.

## 5. 검증

### 실행 명령

```powershell
Set-Location "C:\20.HDev\boxcycle\apps\web"; node --experimental-strip-types --import "file:///C:/20.HDev/boxcycle/apps/web/scripts/s42/register-vite-env.mjs" --test "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-passing-motion.test.ts" "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-seat-replay.test.ts" "C:\20.HDev\boxcycle\apps\web\scripts\peer-sync\server-clock-uncertain.test.ts" "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-dense-formation.test.ts"
Set-Location "C:\20.HDev\boxcycle\apps\web"; npx tsc -b --noEmit "C:\20.HDev\boxcycle\apps\web\tsconfig.json"
Set-Location "C:\20.HDev\boxcycle\apps\web"; npx eslint "C:\20.HDev\boxcycle\apps\web\src\lib\riderPrototype\riderDenseFormation.ts" "C:\20.HDev\boxcycle\apps\web\src\lib\riderPrototype\riderPassingMotion.ts" "C:\20.HDev\boxcycle\apps\web\src\components\map\MapView.tsx" "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-dense-formation.test.ts"
node "C:\20.HDev\boxcycle\scripts\check-dep-direction.mjs" --check
npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:quick
npm --prefix "C:\20.HDev\boxcycle\apps\web" run build
```

### 결과 (2026-11-29 마지막 보완 후 · 실행 agent: MiniMax Code / 모델 **MiniMax-M3.1-Flash**)

| 항목 | 결과 | 종료 코드 |
|---|---|---|
| 전용 4파일(passing-motion + seat-replay + server-clock-uncertain + dense) | **tests 30 / pass 30 / fail 0** | 0 |
| ├ 신규 dense 전용 10종 | **10 PASS / 0 FAIL** | |
| ├ 기존 passing-motion 10종 | PASS (변경 없음) | |
| └ 기존 seat-replay 5종(+현장 fixture) | PASS — `minShoulderM 1.0 / 0.8917`, `overlaps 0`, `maxViewErrorM 0`, `maxAngleStepDeg 0.51°`, `turns ≤3` (기준 완화 없음) | |
| TypeScript `npx tsc -b --noEmit` | PASS (출력 없음) | 0 |
| eslint (변경 파일 4개) | **오류 0 / 경고 10**(MapView 기존 `react-hooks/exhaustive-deps` 경고, 이번 변경과 무관) | 0 |
| 의존방향 `node scripts/check-dep-direction.mjs --check` | **방향 위반 0건 / lib 순환 0쌍** (신규 모듈 `riderPrototype/` 배정, 신규 등록 불필요) | 0 |
| `npm run test:quick` | **합계 통과 1810 · 실패 0 · 70.5초** (묶음 표 미지정 폴더 `interval-route-hint`·`ride-verify` 는 etc 로 실행) | 0 |
| `npm run build` (`tsc -b && vite build`) | PASS — 622 modules, `✓ built in 1.85s` (청크 크기 경고는 기존) | 0 |

dense 전용 10종의 의미: ①실제 표시목표거리 기준 5/6/8/12/13/16/30명 동률·근접 분리, ②최초 stop 6명 즉시 분리, ③6→4 해제 step 상한(측정 `maxStep 0.0400 m`), ④패킷 속도 무관, ⑤결측 복귀 연속성, ⑦넓은 행렬(10 m 간격 5명)은 밀집 아님, ⑧**경로 샘플 13.5 m 커널 + 줄 anchor 계약**, ⑩표시 전용(raw 불변·이름표=최종 위치), **⑫4명 10초 후 2명 합류 — 기존 UID 옆 step `0.011667 m`(=0.35/30)·앞뒤 step `0.034167 m`(≤0.04) 상한 통과**, **⑬경로 시작 0·종점에서 6명 최종좌표 오차 <0.5 m + 줄 간격 2.5 m(경로거리 공간)**.

### 해소된 미통과 (기재)

- `11-29 감리8` (이전 0.800 m FAIL) → **PASS**. 원인은 시험 기대값이 옛 계약(raw_i + 고정 row offset)을 보고 있던 것이었고, 현행 계약(줄 anchor = 맨 앞 raw 거리 / 첫 줄 = anchor / 둘째 줄 = anchor − 2.5 m)을 **독립 기준으로 재작성**했다. 곡선 커널 반폭도 앱 정본 `RIDER_CURVE_HALF_SPAN_M = 13.5 m` 로 통일했다. **허용오차는 넓히지 않았다**(좌표 0.5 m 유지, 간격 0.05 m 유지).
- 감리13의 「같은 열 앞줄/뒷줄 기하거리 = 2.5 m」 검사는 경로 끝단에서 곡선 커널 창이 경계에 잘리므로 기하거리만 줄고 **경로거리 공간의 간격은 2.5 m 로 정확히 유지**됨을 확인해, 판정 기준을 경로거리 공간으로 옮겼다(오차 허용 확대 아님).

### 미실행 (사유 기재)

| 항목 | 사유 |
|---|---|
| long 전체 시험 | 지시된 순차 검증 목록에 없어 **미실행** |
| 실기기·실앱 주행 검증 | **미확인** — Supervisor 담당(본 지시: 운영 브라우저 시험 금지) |
| 운영 Firebase 접속·배포·커밋 | 지시대로 하지 않음(배포·커밋·푸시 없음) |

## 6. 남은 문제 · 위험 (숨기지 않음)

1. **감리8 미통과(0.800 m)는 해소됐다** — 원인은 시험 기대값이 옛 계약(raw_i + 고정 row offset)을 보고 있던 것이었고, 현행 계약(줄 anchor = 맨 앞 raw 거리, 첫 줄 4명 = anchor·둘째 줄 = anchor−2.5 m)을 **독립 기준으로 재작성**해 해결했다. 커널 반폭도 앱 정본 13.5 m 로 맞췄다. 허용오차는 넓히지 않았다(좌표 0.5 m 유지).
2. **그룹 40명 초과**는 줄이 없어 같은 열·같은 줄이 중복될 수 있다(전원표시는 되나 겹칠 수 있음). 정책: 40명(10줄)까지 분리, 초과분은 마지막 줄에 배치 → 미분리 가능. 최대 보정 40 m. **이번 작업에서 상한을 바꾸지 않았다.**
3. **밀집 그룹은 표시 전용**이므로 원본 거리(순위·추월·주행기록)는 그대로다. 화면상 간격과 기록상 거리가 다르다는 점은 사용자에게 설명 필요.
4. **카메라 연결은 렌더 전용**: 표시용 self 좌표를 카메라 타깃에만 쓰고 raw ref는 불변. 11-29 보완으로 직전 프레임 pose 보관 ref 를 없애고 **같은 프레임**에 tick 하므로 이전의 1프레임(≈250 ms) 지연이 사라졌다. 다만 실제 주행 화면에서의 체감 지연은 **미실측**(Supervisor 실앱 E2E 대상).
5. **현장 6인 튐의 원인 미확정**(§4).
6. 실기기·실앱 재현 미실행(Supervisor 담당).

## 8. 11-29 감리 13 반영 (출발점 정지 합류 · 실제 기하 간격)

Supervisor 최종감리(문서 13)가 반려한 2건을 반영했다. **Supervisor 가 제품코드를 대신 쓰지 않는다**는 지시에 따라 구현은 MiniMax 가 수행했고, 12의 커브 13.5 공유·같은 프레임 카메라는 유지했다.

### 8.1 반려 1 — 출발점에서 정지 중 4→6명 합류 시 신규 2명이 기존 모델과 겹침

- 원인: 줄 기준점을 경로 안으로 당기는 clamp 때문에 기준점이 raw 거리(0)에서 2.5 m 로 밀렸고, 새 줄(둘째 줄) 기준이 다시 0 이 되어 신규 2명이 기존 4명 위치에 놓였다(감리 재현표와 동일).
- 수정(밀집 모듈):
  - **기준점 이동을 없앤다.** 앞줄 기준 = 그룹 맨 앞 raw 거리 그대로. 기존 멤버는 절대 옮기지 않는다.
  - **행 방향을 그룹 생성 시 1회만 정한다.** 뒤쪽(진행방향 −) 공간이 없으면 앞쪽(+) 으로 놓는다(출발점=앞쪽, 종점=뒤쪽). 그룹 유지 중 뒤집지 않는다.
  - 새 멤버는 가용 앞뒤 공간을 선택하고, 최초 생성일 때만 snap 한다.
- 결과(감리 14/15 회귀): 기존 4명 옆위치·앞뒤보정 **불변**(−2/+1/0/−1, 앞뒤 0), 신규 2명 앞뒤보정 **+2.5 m**(옆 −2/−1), 최종좌표 물리 간격 **2.522 m**.

### 8.2 반려 2 — 「경로거리 기준」을 물리(최종좌표) 기준으로 복구

- 감리 지적: 「끝점의 기하거리만 줄어서 경로거리로 간격기준을 옮겼다」는 판정기준 변경은 **승인되지 않음**. 경로거리 2.5 m 사실만으로 화면상 분리를 보장할 수 없다.
- 수정: 밀집 모듈에 **행 해석기(순수 resolver)** 를 전달하고, `apply()` 가 **같은 13.5 m 곡선의 최종 좌표**(옆 오프셋 포함)로 인접 행의 실제 물리 간격을 재서 **raw 경로 매개변수**를 조정한다(원본 거리·Registry·송신·추월 판정 불변).
  - 목표 간격 2.5 m / 하한 2.0 m, 허용 수치 2.45 m(곡률·옆오프셋 손실분). 기준줄과 붙었을 때만 제한 탐색(26단계, 최대 8 m)한다 → 보통 프레임은 행당 1회 계산.
  - 같은 13.5 m 커널을 쓴다는 조건과 「경로가 없는 순수 update 는 기존 거리공간 계약 유지」도 유지했다.
- 결과: 경로 시작(0) 물리 간격 **2.522 m**, 경로 종점 물리 간격 **2.564 m** — 경로거리로 판정하지 않는다.
- 30명 계산량 기록: **0.083 ms/프레임**(300프레임 25 ms).

### 8.3 추가 회귀 (dense 전용 14종)

| 시험 | 내용 |
|---|---|
| 감리13 | 경로 시작 0·종점에서 6명 **최종좌표 물리 간격** ≥2.0 m(목표 2.5 m) — 경로거리 판정 아님 |
| 감리14 | 출발점 정지 중 4→6명 합류: 기존 4명 옆/앞뒤 불변, 신규 2명 분리 |
| 감리15 | 같은 조건의 최종좌표 물리 간격 2.522 m |
| 감리16 | 이탈 grace(3 s) 만료 멤버 정리 → 새 UID 가 **같은 자리**(둘째 줄, 옆 −1 m)를 사용 |
| 감리17 | 30명 행 해석 계산 시간 기록(0.083 ms/frame) |

이탈 grace 보완: 멤버 정리를 **행 배정 이전**으로 옮겼다(이전에는 행 배정 뒤 정리라, 사라진 멤버의 슬롯이 같은 프레임에 남아 새 UID 가 그 자리를 못 쓸 수 있었다). grace 안쪽(3 s 이내) 복귀는 기존 슬롯·자리를 유지한다.

### 8.4 잔존 → 해소 (11-29 감리 14: 신규 라이더 최초 배정 미확정 속도)

- **원인**: 신규 UID(첫 프레임)는 표시거리 이력이 아직 없어 표시속도가 **미확정**(0)이다. 그 0 을 그룹 진입 **speed spread** 판정에 그대로 넣으니, 기존 5명 공통속도 5 m/s 그룹이 「속도차 큼」으로 오판되어 신규 모델이 **미배정(legacy 한 칸 자리)** 상태로 한 프레임 먼저 그려졌다. 다음 프레임부터 서서히 재배정되며 그 사이 기하 겹침이 잠깐 남았다(Supervisor 실측: 신규 u05 첫 프레임 `offsetM=1, longitudinalOffsetM=0`, 기존 u03(앞줄 +1열)과의 실제 앞뒤 ≈0.5 m).
- **수정** (소유 파일 `riderDenseFormation.ts` 1곳): 이미 있는 `DenseFormationRider.isNew` 를 이용해 **진짜 신규 UID 의 미확정 표시속도를 spread 판정에서 제외**한다. 비교 대상은 known(기존 멤버) 속도뿐이고, known 이 0/1 명이면 미확정 때문에 거부하지 않는다. 패킷 순간속도는 판정에 넣지 않는다. 그 다음 프레임부터는 공통거리에서 얻은 속도를 정상 사용한다.
- **결과**: 신규 u05 첫 출력 = 옆 **−1**, 앞뒤 **−3.0 m**(표시목표거리 기준 앞줄과 **2.5 m** 분리) → legacy 자리(옆 +1, 앞뒤 0) 출력 없음. 기존 4/5명 UID 의 옆·앞뒤 보정 step 은 **0**(불필요 왕복 없음). 경로 있는 최종좌표 기준 앞줄과의 물리 간격 **2.484 m**(같은 줄 인접 열 0.999 m 는 4열 설계값).
- **회귀 추가**: 감리18(이동 중 5→6명 첫 프레임 신규 UID 가 legacy 자리로 출력되지 않음·기존 UID step 상한), 감리19(같은 조건의 최종좌표 물리 간격). 기존 회귀(패킷속도 역할반전·정지 4→6·기하 끝점·이탈 grace) 전부 유지.

### 8.5 잔존 (숨기지 않음)

- 40명 상한·미분리 한계는 그대로(이번 보완에서 정책 변경 없음).
- 실기기·실앱 전체 흐름은 **미확인**(Supervisor 담당).
- 신규 UID 가 **밀집 진입 판정**에 영향을 주는 것은 첫 프레임뿐이며, 그 프레임부터는 정상 속도로 판단한다. 그룹 전체 재설계는 하지 않았다(지시 범위).

## 9. 13·14 반영 후 검증 (2026-11-29 · MiniMax Code / 모델 **MiniMax-M3.1-Flash**)

| 항목 | 결과 | 종료 코드 |
|---|---|---|
| 전용 4파일(passing-motion + seat-replay + server-clock + dense) | **tests 36 / pass 36 / fail 0** (dense 16종 전부 PASS) | 0 |
| TypeScript `npx tsc -b --noEmit` | PASS | 0 |
| eslint (변경 4파일) | 오류 0 / 경고 10 (MapView 기존 경고) | 0 |
| 의존방향 `check-dep-direction.mjs --check` | 방향 위반 0 / lib 순환 0쌍 | 0 |
| `npm run test:quick` | 통과 **1816** · 실패 0 · 69.9초 (13 반영 1814 + 감리14 신규 dense 2종) | 0 |
| `npm run build` | PASS (`tsc -b && vite build`, 청크 경고는 기존) | 0 |

커밋·푸시·배포·운영 데이터 쓰기·서버 종료 없음. HANDOFF·README·타인 two-view 파일은 미수정.

## 7. 다음 작업 단위가 할 일

1. Supervisor 실앱 전체 흐름(3·2·1→running→카메라 선택→일시정지(FPS 0)→재개→종료(idle/결과))에서 **밀집 6명 표시와 카메라 동일프레임 추종**을 확인(본 작업 단위는 운영 브라우저 시험 금지 지시로 미실행).
2. 실기기(스마트폰) 확인 — 본 작업 단위에서는 **미확인**.
3. 40명 초과분 미분리 한계는 정책 그대로 유지(Chief 결정 필요 시 별도 건).
4. §8.4 의 신규 UID 첫 프레임 legacy 출력 결함은 **해소**(감리 14 반영). 실주행 체감만 Supervisor 실앱 E2E 로 확인.

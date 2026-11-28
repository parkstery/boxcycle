# 11-29 추월 자리 배정 — 구현·재생 검증

수행 agent: Codex. 실행 폴더: "C:\20.HDev\boxcycle\apps\web". Chief 11-29 승인 범위의 로컬 변경이며 커밋·푸시·배포는 하지 않았다. 현장 해결 판정은 Chief의 새 passlog 확인 후에 한다.

기본 자리는 UID의 FNV-1a 해시로 정한 4개(-2, -1, 0, +1m), 간격은 1m다. 거리순 정렬 후 자리별 앞뒤 예약 중 ±10m를 검사한다. 느린 쪽부터 예약하고 빠른 쪽은 빈 왼쪽을 우선하며, 지나가는 중간 자리와 현재 어깨 폭 0.85m도 예약한다. 거리순 인덱스와 자리별 Fenwick 예약으로 O(n log n)에 처리한다.

판단은 1초마다 하고 변경한 자리는 최소 4초 유지한다. 추월 이후 기본 자리의 경로가 비면 최대 0.35m/s로 복귀한다. 표시 거리 변화에서 속도를 구하며 첫 유효 변화부터 초기화하고 이후 1.5초 시정수로 평활한다. 순간 패킷 속도·한 프레임 fresh 변경은 판단에 쓰지 않는다. 기존 임계 감쇠 스프링(ω6, 1/60초 소단계, 가속 상한 1.5m/s²)을 유지하고 저속 각도 변화 보호를 위해 가속을 표시 속도×0.4 이하로도 제한한다. 몸 방향은 실제 횡속도로 계산해 ±12°로 제한한다.

apply/update 형태, 실제 옆 위치에 따른 엄지척 방향, 이름표 동반 이동, 새 메시의 목표 자리 시작을 유지했다. 표시 거리가 정지하면 옆 이동도 즉시 멈춘다. MapView·Registry·공통 표시 시계·서버시계 로직은 변경하지 않았다. 새 lib 파일이 없어 dep-layers 등록 변경도 없다.

같은 앞뒤 위치에 5명 이상 완전히 모이는 경우 4자리로 모두 0.85m를 확보할 수는 없다. 현재는 도로 폭을 유지하고 passlog의 seatBlocked로 빈 자리 부족을 기록한다. 가로 자리 확장은 적용하지 않았다. 이 경우의 표시 정책은 Chief 답변 대기다. 두 화면 일치는 같은 UID 집합과 같은 표시 위치/이력을 받은 조건의 검증이며 네트워크 두절까지 동일 배치를 보장한다는 뜻은 아니다.

기존 13개는 삭제·임계값 완화 없이 유지했다. 전원 중앙선이었던 시험 상황을 재생하기 위해 UID만 기본 자리 0m에 해당하는 고정 값 r003/r007/r010으로 바꿨다. 20/30ms 뒤집힘, 1초 출렁임 전환≤1, Chief 고정 JSON의 뒤집힘≤4·각도≤1.2° 기준과 원본 자료는 그대로다.

30명 재생은 60초, 20/30ms 교대, 4.5/5.2/5.9m/s 혼합, 1초마다 ±0.2m/s 출렁임, 5Hz 패킷·40~130ms 지연을 쓴다. 수신 패킷으로 공통 표시 시각 t-600ms의 표시 거리를 보간하며 수신 직후 한 프레임 fresh=false를 넣는다. 반대 화면은 입력 순서·자신/상대의 순간 속도·fresh를 바꾼다. 일반(3명 묶음 10개)과 4m 간격 밀집 조건을 모두 검사한다. 별도 30명 apply 시험은 self/peer 역할 교환·이름표·몸 방향까지 비교한다. 네트워크 적분 전체 경로는 기존 peer 5종 검사를 함께 실행했다.

| 지표 | 수정 전 77f21592 | 자리 배정 후 |
|---|---:|---:|
| 30명 일반 혼합 · 라이더별 최대 좌우 전환 | 3회 | 3회 |
| 30명 일반 혼합 · 프레임당 최대 각도 변화 | 0.494° | 0.509° |
| 30명 일반 혼합 · 최소 어깨 간격 | 0.280m | 1.000m |
| 30명 일반 혼합 · 0.85m 미달 표본 | 543/5115 | 0/5115 |
| 30명 일반 혼합 · 두 화면 최대 차이 | 2.000m | 0.000m |
| 30명 일반 혼합 · 계산 시간 p95 / 최대 | 0.298 / 1.128ms | 0.070 / 2.757ms |
| 30명 4m 밀집 · 라이더별 최대 좌우 전환 | 13회 | 2회 |
| 30명 4m 밀집 · 프레임당 최대 각도 변화 | 0.507° | 0.511° |
| 30명 4m 밀집 · 최소 어깨 간격 | 0.170m | 0.892m |
| 30명 4m 밀집 · 0.85m 미달 표본 | 1255/14927 | 0/14927 |
| 30명 4m 밀집 · 두 화면 최대 차이 | 2.000m | 0.000m |
| 30명 4m 밀집 · 계산 시간 p95 / 최대 | 0.165 / 0.787ms | 0.048 / 0.837ms |

[재생 원문·라이더별 전환 배열](20261129-seat-evidence/after.log), [수정 전 실패 재현](20261129-seat-evidence/before.log), [사보타주 6종](20261129-seat-evidence/mutation-summary.txt). 수정 전에는 신규 3개 시험이 모두 assertion 실패한다. 첫 표시 속도 초기화·공통 표시 속도·충돌 검사·apply 속도·마커 이동·정지 감지 각각을 제거해 실패하는 것도 확인했다. 시간 수치는 로컬 Node 계산 시간이며 스마트폰 전체 렌더링 FPS는 미측정이다.

변경 파일(모두 아래 저장소 절대경로):

- "C:\20.HDev\boxcycle\apps\web\src\lib\riderPrototype\riderPassingMotion.ts"
- "C:\20.HDev\boxcycle\apps\web\src\components\perfLab\FpsPanel.tsx" — 저장 열 메타데이터만 확장
- "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-passing-motion.test.ts"
- "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-seat-replay.test.ts"
- "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-seat-mutation.mjs"
- "C:\20.HDev\boxcycle\document\ops\20261111-rider15-app-integration\20261129-rider-seat-assignment.md"
- "C:\20.HDev\boxcycle\document\ops\20261111-rider15-app-integration\README.md"
- "C:\20.HDev\boxcycle\document\ops\20261111-rider15-app-integration\20261129-seat-evidence"
- "C:\20.HDev\boxcycle\document\ops\HANDOFF.md"
- "C:\20.HDev\boxcycle\document\ops\20261129-handoff-background.md" — 기존 완료 이력 보존; HANDOFF 8KB 이내

검사 결과(최종 코드 기준):

| 검사 | 복사 가능한 PowerShell 명령 | 결과 |
|---|---|---|
| TypeScript | `Set-Location "C:\20.HDev\boxcycle\apps\web"; npx tsc -b --noEmit "C:\20.HDev\boxcycle\apps\web\tsconfig.json"` | 통과·종료 0 |
| 변경 eslint | `Set-Location "C:\20.HDev\boxcycle\apps\web"; npx eslint "C:\20.HDev\boxcycle\apps\web\src\lib\riderPrototype\riderPassingMotion.ts" "C:\20.HDev\boxcycle\apps\web\src\components\perfLab\FpsPanel.tsx" "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-passing-motion.test.ts" "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-seat-replay.test.ts" "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-seat-mutation.mjs"` | 통과·종료 0 |
| quick | `npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:quick` | 1771 통과·0 실패 (최종 78초) |
| peer replay | `npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:peer-s3a-replay` | 통과·기존 known-fail 유지 |
| peer spacing | `npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:peer-spacing` | 통과 |
| peer two-view | `npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:peer-two-view` | 통과 |
| peer common-display | `npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:peer-common-display` | 통과 |
| peer residual | `npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:peer-residual-jitter` | 통과 |
| code tidy | `node "C:\20.HDev\boxcycle\scripts\check-code-tidy.mjs"` | 통과·기존 App 줄 수 경고만 유지 |
| 의존 방향 | `node "C:\20.HDev\boxcycle\scripts\check-dep-direction.mjs" --check` | 통과·위반/순환/미등록 0 |
| 신규 시험 사보타주 | `node "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-seat-mutation.mjs"` | 6종 예상 assertion FAIL 검출 |

기존 13+엄지척18+신규3=34개 전용 시험 통과. 초기 ESM import 절대경로 호출은 Windows file URL 규칙 때문에 실패했고 올바른 loader 경로로 재실행해 통과했다. 개발 서버 5000(PID 2912) 유지·HTTP 200 확인. 병렬 peer 시험에서 Vite 24678 점유/캐시 rename EPERM 경고가 있었으나 각 판정·종료 코드는 0이었다. tidy는 기존 App 줄 수 경고만 있다. quick의 에뮬레이터/긴 하네스 8개 제외는 기존 설정이다.

"C:\20.HDev\boxcycle\document\ops\20261005-peer-spacing-jitter\two-view-order-metrics.json"은 시작부터 타인의 변경이 있었다. 시험이 쓴 부분을 제거하고 시작 시 저장한 바이트 원문으로 복원했다. git 기준 원문으로 덮으면 기존 변경까지 지우므로 하지 않았다. fixture JSON은 수정하지 않았다.

Chief 확인 순서:

1. 기존 5000 서버의 두 창에서 `http://localhost:5000/?fps=1`을 열고 서로 다른 계정으로 같은 Trail에 들어간다.
2. 7↔5km/h와 25↔23km/h 추월, 나란히 달리기, 추월 중 정지/재출발을 확인한다. 두 창의 UID별 좌우 배치·몸 방향·이름표·엄지척 방향과 지나간 뒤 천천히 기본 자리로 돌아오는지 본다.
3. 양쪽 창에서 「추월기록 저장」을 눌러 두 passlog를 전달한다. 기존 11개 열은 유지했고 passing은 추월 대상 대신 null, 뒤에 holdUntilS/baseSeatM/seatIndex/seatBlocked/fullUid 5개 열을 확장했다. speedEma는 표시 거리 변화의 평활 속도다.
4. Codex가 두 파일을 비교해 자리 변경 시점·각도 뒤집힘·실제 간격·두 화면 배치를 확인한다. Chief 현장 확인까지 임시 기록 장치를 유지한다.
5. 현장 확인 후 77f21592를 포함한 묶음의 커밋·푸시·Hosting 배포를 Chief가 승인한다. 승인 전에는 실행하지 않는다. 배포 전 빌드/게이트와 배포 뒤 운영 해시 검증은 승인받은 단계에서 수행한다.


11-29 현장 후속: [ridingman12 3인 실기록 분석](20261129-three-rider-field-check.md). 긴 프레임의 실제 횡가속도에 프레임당 1.1° 예산을 추가했다. 최종 전용35/35·quick1772/0·사보타주7종, tsc/lint/tidy/dep 통과. 원본 기록과 재생의 수치 및 현장 미확인 범위는 후속 보고서를 따른다.


Chief 후속 확인: 「툭툭이 보이지 않는다. 커밋 푸시 배포해」. 현장 확인 완료로 임시 프레임 기록/저장 버튼은 제거했고 오프라인 재생 자료와 시험은 보존했다. [릴리스 상태](20261129-rider-seat-release.md)를 현재 상태로 따른다.

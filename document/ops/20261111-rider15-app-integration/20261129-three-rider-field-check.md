# 11-29 ridingman12 3인 현장 기록 분석

수행 agent: Codex. 실행 폴더: "C:\20.HDev\boxcycle\apps\web". 현장 관찰: Chief가 3인 주행에서 도로 주행을 시작한 ridingman12의 툭툭 튐을 제보했다. 이 문서는 확인된 기록과 보완 범위, 아직 확정할 수 없는 부분을 구분한다. 커밋·푸시·배포는 하지 않았다.

입력 원본은 변경하지 않았다.

- "C:\Users\kdrea\Downloads\ridingman12-passlog-2026-11-28T15-39-23-923Z.json": 이전 추월 방식(v1), 8,000프레임
- "C:\Users\kdrea\Downloads\geum-passlog-2026-11-28T15-38-07-012Z.json": 이전 추월 방식(v1), 7,746프레임
- "C:\Users\kdrea\Downloads\ridingman12-passlog-2026-11-28T17-07-15-027Z.json": 새 자리 배정(v2), 8,000프레임; 실제 self 표본 2,408개

동봉 화면 3장은 3창 주행, 화면 표시 FPS 약19~27·p95 프레임 시간 약50~70ms를 보여준다. 정지 화면으로 튐의 방향이나 원인을 확정할 수는 없다. 새 기록의 끝은 주행 거리 약192m이고 화면은 약660~670m라서 같은 프레임으로 직접 맞출 자료도 아니다. 2개의 v1 파일은 새 자리 배정 두 화면 비교용으로 사용할 수 없다.

v2 현장 입력에서 확인한 내용:

| 항목 | ridingman12 SELF | geum(vBEZRP) | iden(MVkq36) |
|---|---:|---:|---:|
| 목표 변경 | 0→+1→0m | 0→+1→0m | -1m 유지 |
| 0.3° 넘는 각도 변화의 방향 뒤집힘 | 2회 | 2회 | 0회 |
| 프레임당 최대 몸 방향 변화 | 1.372° | 1.377° | 0° |
| 1.2° 넘는 표본 | 4개 | 3개 | 0개 |
| 낡음 표시 | 0개 | 0개 | 0개 |
| 표시 거리가 멈추며 옆 이동을 끊은 표본 | 0개 | 0개 | 0개 |

ridingman12의 목표 변경은 페이지 시각 237.590초에 0→+1m, 253.583초에 +1→0m다. 두 번의 이동에 따른 정상 진입/진출을 제외하고 목표 좌우 왕복은 기록에 없다. 옆 위치의 최대 한 프레임 변화는 0.030m, 표시 거리 역행은 없다. SELF 유효 표본 가운데 60ms 이상 프레임이 896개였다. 프레임 dt가 50ms 이하인 구간의 최대 방향 변화는 1.146°였고 1.2° 초과는 60ms 프레임에서 나타났다.

확인된 기준 초과는 긴 프레임에서의 방향 변화다. 1/60초 소단계 스프링 적분은 물리 궤적의 안정성을 지키지만, 화면이 60~170ms마다 갱신될 때 한 번에 표시되는 방향 변화까지 제한하지는 않았다. 이를 Chief가 본 튐 전체의 원인이라고 확정하지 않는다. 현재 자료에는 새 방식의 동행 화면 기록과 화면별 최종 렌더 좌표/카메라 궤적이 없다.

보완: 실제 횡가속도 상한에 `displaySpeed × 1.1°(rad) / frameDt`도 적용한다. 기존 1.5m/s²·속도×0.4 상한과 스프링·자리 판단·UID·유지/복귀 정책은 유지한다. 몸 방향은 여전히 실제 횡속도에서 나온다. 방향 값만 덮어쓰는 방식은 쓰지 않았다. Registry·공통 시계·패킷·MapView·모델·카메라 코드는 변경하지 않았다.

고정 자료 "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\fixtures\passlog-20261129-three-rider-seats.json"에 v2 입력만 추출했다. 전체 UID와 프레임 dt·표시 거리·입력 속도·기본 방향·신선도를 보존했다. 저장 구간의 시작부터 상태를 다시 구성하므로 원본 출력과 위상/목표 변경 프레임이 완전히 같지는 않다.

| 검증 | 보완 전 | 보완 후 |
|---|---:|---:|
| 같은 현장 입력 재생의 최대 방향 변화 | 1.604° / FAIL | 1.100° / PASS |
| 재생에서 ridingman12의 최대 옆 이동 | 1.000m | 1.000m |
| 일반 30명 최소 간격 | 1.000m | 1.000m |
| 4m 밀집 30명 최소 간격 | 0.892m | 0.892m |
| 밀집 30명 두 화면 차이 | 0m | 0m |

새 회귀의 1.2° 기준은 보완 전 FAIL을 먼저 확인했고, 각도 예산 제거 사보타주에서도 다시 FAIL했다. 기존 13개·엄지척18개·기존 신규3개와 새 현장1개, 총35개 전용 시험 PASS. 사보타주는 총7종 예상 assertion FAIL 검출. [원본 계측](20261129-seat-evidence/field-input-analysis.json) · [재생 결과](20261129-seat-evidence/after.log) · [사보타주](20261129-seat-evidence/mutation-summary.txt).

추가/수정 파일:

- "C:\20.HDev\boxcycle\apps\web\src\lib\riderPrototype\riderPassingMotion.ts" — 긴 프레임 횡가속도 예산
- "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-seat-replay.test.ts" — 3인 현장 회귀
- "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\fixtures\passlog-20261129-three-rider-seats.json" — v2 고정 입력
- "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-seat-mutation.mjs" — 7번째 사보타주
- "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\analyze-passlog.mjs" — 원본 계측 도구
- 본 현장 보고·evidence·묶음 README·HANDOFF

최종 검사: TypeScript·변경 eslint·tidy·의존 방향 PASS, quick 1772 통과/0 실패(116.1초). tidy의 기존 App 줄 수 경고와 quick의 기존 8개 파일 제외만 유지. git diff --check 통과. peer 5종은 앞선 자리 배정 검사에서 PASS했고 이번에는 해당 경로를 수정하지 않아 재실행하지 않았다. 기존 `77f21592` 음수 신선도와 서버시계 수정은 유지했다.

분석 재실행(어느 현재 폴더에서도 실행):

```powershell
node "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\analyze-passlog.mjs" "C:\Users\kdrea\Downloads\ridingman12-passlog-2026-11-28T17-07-15-027Z.json"
node "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\rider-seat-mutation.mjs"
npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:quick
```

TypeScript·eslint·tidy·의존 방향의 절대경로 명령은 [자리 배정 보고서](20261129-rider-seat-assignment.md)의 검사 표를 따른다. 추가 도구 lint는 `Set-Location "C:\20.HDev\boxcycle\apps\web"; npx eslint "C:\20.HDev\boxcycle\apps\web\scripts\rider-preserve\analyze-passlog.mjs"`.

Chief의 다음 확인: 기존5000을 재시작하지 않고 세 창을 새로고침해 `http://localhost:5000/?fps=1`에서 같은 속도로 추월과 복귀를 비교한다. ridingman12 본인과 이를 보는 동행 화면에서 각각 새 v2 기록을 저장한다. Codex가 두 기록의 UID별 표시 거리·자리·몸 방향을 비교한 뒤 현장 결과를 판정한다. 여전히 튄다면 보이는 방향(앞뒤/좌우/몸 방향)과 동행 새 기록을 기준으로 다음 경로를 좁힌다. 이번 단계에서는 현장 해결 판정을 하지 않는다.


Chief 후속 확인: 「툭툭이 보이지 않는다. 커밋 푸시 배포해」. 현장 확인 완료로 임시 프레임 기록/저장 버튼은 제거했고 오프라인 재생 자료와 시험은 보존했다. [릴리스 상태](20261129-rider-seat-release.md)를 현재 상태로 따른다.

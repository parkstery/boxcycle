# 다인 주행 위치 전달 — 중계기(릴레이) 구조 설계 후보

## 2026-12-02 글로벌 규모 비용 재검토

**판정:** RTDB 위치를 보내는 대상 수에 상한을 두는 것이 1순위다. 같은 Trail의 라이더 수가 늘어도 한 사람이 받는 고빈도 스트림 수를 제한할 수 있다. Firestore 백업의 상시 구독은 기존 복구 계약에 따라 유지 중이며, 관련 비용 저감은 별도 검증이 필요하다. 아래 11-19 보존본의 RTDB $0.15/GB와 첫 결론의 배수 설명은 정정한다. 비용은 수신자마다 전송한 바이트에 따라 늘어난다. Blaze 초과 단가는 [$1/GB](https://firebase.google.com/pricing)다.

### 현재 구독 범위

- RTDB는 `trails/{trailId}/motion/{uid}/{rideId}`로 쓰고 Trail의 `motion` 전체를 구독한다. 자기 UID와 Publication 필터는 수신 후 적용된다. 같은 Trail의 서로 다른 Publication이 실제로 겹친다면, Publication 선분리로도 불필요한 전송을 없앨 수 있다. 여기에 먼저 의존하기 전에 혼재 비율을 확인한다.
- Firestore는 라이더, Trail 관전자, 조건을 충족한 세계 지도에서 구독한다. 클라이언트 내 공유 구독은 소비자 중복을 없애며, 서로 다른 기기로 보내는 업데이트에는 각각 읽기가 발생한다.
- RTDB의 Trail 리전 이름표는 현재 `default`만 허용하며 위치 구독 연결에서 아직 사용하지 않는다. 향후 리전을 분산하면 다른 Trail의 부하를 분리할 수 있다. 하나의 밀집 Trail의 전송 대상 수는 별도로 제한해야 한다.

### 1단계 구현

- 앱은 이미 받고 있는 Firestore 라이브 주행 행을 발견 목록으로 사용한다. 신선한 타인 행이 16명을 넘으면 Trail 전체 RTDB 구독을 닫고 같은 Publication에서 최대 16개 UID 경로만 연다. 앞·뒤에서 각각 한 자리를 우선하며 기존 대상에는 20m의 교체 여유를 둔다. 12명 이하가 되면 전체 구독으로 돌아간다.
- 제한 모드에 포함되지 않은 라이더의 위치는 기존 Firestore 경로를 사용한다. Discovery가 시작 후 1.2초 안에 준비되지 않거나 오류가 나면 기존 전체 RTDB 구독으로 동행을 탐색한다. 이 구간에는 16개 상한이 적용되지 않는다.
- 거리는 Firestore 주행 거리와 최대 12초의 속도 예측을 사용한다. RTDB 표본 간격과 패킷 형식, Firestore 백업 계약은 그대로 적용된다. 이번 단계에서 개별 RTDB 수신 대상으로 지정하는 UI는 추가하지 않았다.
- 새 구독의 개별 경로와 수명을 기존 전체 구독과 별도로 계측한다. 다음 단계에서는 Firestore 저빈도 요약이 이 발견 목록과 관전·복구를 함께 지원할 수 있는지 검증한다.

같은 정속 시험을 실제 구현 상한인 16개 UID 경로로 다시 실행했다. 20인 하향 337,600B → 275,840B(−18.3%), 50인 2,110,000B → 689,600B(−67.3%)였다. 이 계측도 TLS, 최초 동기화, 대상 교체, Firestore 비용을 포함하지 않는다.

**검증 12-02.** 선정·폴백·구독 해지 단위시험 3/3, replay 25시나리오, peer-spacing 11·전환 7·잔차 10, 셀렉터 22, 타입·변경 파일 lint·의존방향·빌드 통과. 격리 실제 앱의 밀집 전용 E2E 1/1. 800×360 시작 3·2·1→running, 20명 추가 시 구독 1/0→0/16, 카메라 3→일시정지 FPS 정지→재개 FPS 회복, 행 삭제 1/0 복귀, 종료 0/0을 확인했다. 기존 dense-supervisor 시험은 첫 실행에서 카운트다운 1 관측 실패, 재실행에서 주행 결과까지 통과 뒤 idle 지도 추가 프레임 3개로 실패했다. 실패 원인 귀속과 실폰 다인 주행·운영 청구 실측은 미확정이다. 제품 변경은 로컬에 있으며 커밋·푸시·배포는 없다.

검증 명령 (각 줄 독립 실행).

```powershell
Set-Location "C:\20.HDev\boxcycle\apps\web"; node --test "C:\20.HDev\boxcycle\apps\web\scripts\peer-sync\trail-motion-receive-scope.test.mjs"
Set-Location "C:\20.HDev\boxcycle\apps\web"; node "C:\20.HDev\boxcycle\apps\web\scripts\e2e\run-with-functions-emulator.mjs" 'node "C:/20.HDev/boxcycle/node_modules/@playwright/test/cli.js" test trail-motion-receive-scope --workers=1 --retries=0'
Set-Location "C:\20.HDev\boxcycle\.out"; firebase emulators:exec --only database --project demo-peer-traffic --config "C:\20.HDev\boxcycle\.out\motion-delta-emulator.json" 'node "C:\20.HDev\boxcycle\.out\trail-fanout-phase1.cjs"'
```

### 2단계 관전·세계 지도 구현

- 공개 목록에서 인원이 16명 이상인 Trail을 대상으로 기존 활동 Firestore 트리거가 요약을 예약한다. Trail과 8초 구간으로 만든 작업 ID와 인스턴스 내 중복 제거를 함께 사용한다. Cloud Tasks는 상태 변경마다 새 요약을 쓰는 대신 최신 원본을 한 번 조회한다. 위치 문서 삭제는 이전에 게시된 요약을 지울 수 있도록 재시도하는 별도 삭제 트리거로 연결했다.
- 요약은 서명된 클라이언트가 단건으로 읽고 서버만 쓴다. 기존 관전에 필요한 위치·시각·이름·상태만 투영하며 활성 주행 권한 ID를 복사하지 않는다. 읽기는 게시 후 4분까지 허용하고, 아카이브 정리 시 Trail과 함께 삭제한다. 요약 행 배열에는 색인을 만들지 않는다. 512행 또는 문서 크기 제한을 넘으면 원본 구독을 사용한다.
- 관전과 세계 지도는 같은 브라우저에서 Trail별 구독을 공유한다. 16명이 관측되면 요약을 확인한다. 유효한 요약을 받으면 관전 용도의 원본 구독을 닫고, 요약이 없거나 오래되거나 접근할 수 없으면 원본으로 돌아온다. 라이더의 상시 Firestore 백업과 1단계 동행 발견 구독은 이 전환과 독립적으로 유지한다.
- 50명 Trail을 50명이 관전하고 원본 하트비트가 12초인 예에서 원본 관전 전달은 시간당 750,000 읽기다. 8초마다 발생하는 요약 작업과 전달은 시간당 약 45,900 읽기(원본 스캔·Trail/요약 확인·관전 전달)다. 이 추정은 초기 원본 로딩, 기존 라이더용 백업, 목록 확인, 규칙 평가 및 Cloud Tasks·Functions 비용을 제외한다. 관전자가 적으면 워커 자체가 읽기를 추가하므로 비용 개선을 일반화하지 않는다.
- 운영 반영 전 Cloud Tasks API·큐 배포 권한, 런타임의 enqueue 권한과 비공개 함수 호출 주체를 확인한다. 요약 규칙·색인과 worker/트리거를 앱보다 먼저 준비한다. 앱은 운영에 요약이 없는 동안 기존 원본으로 동작한다.

**2단계 관전 검증 12-02 (Codex, MiniMax 호출부 정리).** Auth·Firestore·Functions·Tasks 데모 2/2(실제 작업 예약·갱신·축소·인증/만료 Rules), 관전 구독 5/5, peer replay 25, 웹/Functions 빌드와 도메인 의존 방향 검사 통과. 밀집 Trail 실제 앱 E2E 1/1로 3·2·1→running→카메라→FPS 정지→재개→종료를 확인했다. lint 오류 0·기존 경고 9. 관전자의 실제 운영 과금 및 다인 실폰은 미실행. 커밋·푸시·배포 없음. 다음 단계는 라이더의 가까운 동행 Firestore 백업을 계속 열어두면서 전체 원본을 하나의 요약 구독으로 줄일 수 있는지 검증한다.

```powershell
Set-Location "C:\20.HDev\boxcycle\apps\web"; node --test "C:\20.HDev\boxcycle\apps\web\scripts\trail\trail-spectator-subscription.test.mjs" "C:\20.HDev\boxcycle\apps\web\scripts\trail\spectator-subscription-lifecycle.test.mjs"
Set-Location "C:\20.HDev\boxcycle"; npm --prefix "C:\20.HDev\boxcycle\functions" run build; if ($LASTEXITCODE -eq 0) { firebase emulators:exec --only "auth,firestore,functions" --project demo-trail-spectator --config "C:\20.HDev\boxcycle\firebase.json" 'node --test "C:\20.HDev\boxcycle\functions\lib\trailSpectatorSnapshot.emulator.test.js"' }
```

### 2단계 라이더 백업 범위

- 2단계 관전·세계 지도 요약은 `42069fe3`으로 커밋했다. 라이더용 후속은 본인 외 신선한 동행 24명 이상일 때 같은 요약 문서를 공유한다. 큰 그룹에서만 전환하도록 한 값으로, RTDB 16명 주행 전송 상한과 별개다.
- 근거리 원본은 RTDB 수신 대상과 동일한 UID의 Firestore 문서를 개별 구독한다. 전 대상의 첫 서버 응답까지 전체 원본을 열어 두고, 대상 교체 때는 이전 개별 백업을 새 대상이 준비될 때까지 보존한다. 안정 시 최대 16개, 교체 대기 중 이전·다음 집합 합계 최대 32개다. 원본 삭제를 받으면 과거 요약 행으로 되살리지 않는다.
- 요약 만료·축소, 개별 오류, 대상 교체 2.5초 초과 시 전체 원본을 다시 연다. RTDB 수신 단절만으로 Firestore 구독을 새로 열 필요가 없다. Firestore 문서 기록 정책과 동행 보간·외삽은 그대로 사용한다.
- 50인·라이더만·정상 원본 12초 조건에서 시간당 라이더 백업 문서 읽기 735,000건이 대상 16명 240,000건 + 요약 전달 22,500건 + 서버 스캔·검사 23,400건으로 약 285,900건(약 61% 감소)이 된다. 초기 동기화·대상 교체·보드 폴백·관전·목록 확인 및 Cloud Tasks 등의 요금은 제외한 모형이다. 운영 권한·실청구·실기기 전환은 별도 확인해야 한다.

**라이더 검증 12-02 (Codex, MiniMax 진단 경로 정리).** 구독 단위 14/14, replay 25, 간격 11·소스 전환 7·잔차 10, lint·의존 방향·웹 빌드 통과. 실앱 격리 E2E 1/1 (43초). 30명 조건에서 Firestore 전체 1→개별 16+요약 1 전환, 수신 브라우저 RTDB 단절 뒤 원격 RTDB 행 유지와 최신 Firestore 원본 42.25m ingest, 전체 구독 0 유지, 재접속과 전체 폴백을 확인했다. 시작 3·2·1→running→카메라3→FPS 정지→재개→종료 및 개별·요약 해지까지 통과. 첫 E2E에서 인원 감소 뒤 관전 요약이 남아 종료 조건 추가. 두 번째 E2E에서 별도의 idle 세계 지도 원본 구독까지 0으로 가정한 단언이 실패하여 라이더 개별·요약 해지를 별도로 검사했다. 라이더 변경 미커밋·미푸시·미배포, 실폰 및 운영 청구 미확인.

```powershell
Set-Location "C:\20.HDev\boxcycle\apps\web"; node --test "C:\20.HDev\boxcycle\apps\web\scripts\trail\trail-rider-backup-subscription.test.mjs"
```

### 3단계 공개 Trail 정원

- Trail 선택은 접근 가능 여부와 코스를 확인하는 단계다. 실제 주행 시작은 별도의 `activeRide` 리스와 카운트다운으로 진행한다. Trailhead에서 ▶를 누르는 경로는 새 Trail을 개설한다. `openTrailListings.riderCount`는 최근 접속 멤버 수와 라이브 문서 수의 최댓값인 표시용 집계다. 동시 승인을 제어할 권한은 없다.
- 정원은 공개 Trail의 **유효한 주행 리스**로만 센다. 메뉴·관전·합류 화면은 좌석을 점유하지 않고, 일시정지 중에는 자리를 유지한다. 승인 위치는 선택한 Trail을 모두 확인한 뒤 카운트다운 전이다. 현재 주행자를 이동시키지 않는다.
- 기존 90초 주행 리스와 선택한 Trail을 서버 트랜잭션에서 묶는다. 같은 리스의 재시도는 자리를 재사용한다. 정상 종료는 좌석을 즉시 반환하고, 단절은 리스 만료 후 반환한다. Firestore·RTDB 위치 쓰기가 선택한 Trail의 리스를 확인하도록 배포 호환성을 설계한다. 하트비트나 리스 갱신마다 공용 Trail 문서를 쓰는 경로는 피한다. 만석 트래픽에서 후보 전체 리스를 매번 다시 읽지 않도록 반환·만료 확인 비용도 제한한다.
- Chief는 공개 Trail 정원 40명과 만석 시 같은 코스의 다른 Trail 직접 선택을 확정했다. 1,000명이 한곳에 몰리고 전체 구독으로 폴백하는 가정에서 타인 업데이트 전달 관계는 999,000개다. 40명씩 25개 Trail이면 39,000개다. 이는 장애 시의 동행 전송 모델이며 총 Firebase 청구 예측은 아니다.
- `activeRide` 함수가 Trail별 좌석을 최대 40개까지 할당한다. 만료된 좌석 후보를 쿼리로 찾고 트랜잭션에서 다시 확인한다. 리스 갱신은 자기 좌석만 읽고 써서 주행 중 공유 카운터 경합을 피한다. 자리 배정은 위치 쓰기를 허용하는 Firestore·RTDB 리스에 함께 기록한다. 개설자만 주행할 수 있는 비공개 Trail도 같은 경로를 사용하므로 공개로 바꿔도 기존 주행자의 좌석이 집계된다.
- 만석 응답을 받은 앱은 같은 출판 ID의 활성 공개 목록을 불러온다. 후보를 고르면 선택한 Trail이 바뀌고, 별도로 주행 시작을 눌렀을 때 서버가 그 Trail의 정원을 확인한다. 사용자는 같은 코스에서 새 Trail을 시작할 수도 있다.
- 제품 경로 격리 시험에서 기존 38석에 요청 6건 중 2건만 승인됐고, 정상 종료와 만료로 빈 두 자리도 동시 요청에서 각각 한 번씩 배정됐다. 다른 Trail에 위치를 쓰는 요청은 Firestore와 RTDB 모두 거절했다. 같은 코스 선택과 카운트다운·카메라·일시정지(FPS 정지)·재개·종료를 포함해 Chromium E2E 4개, Functions 단위시험 307개를 통과했다.
- 배포는 진행 중인 구버전 주행이 종료된 시간에 Functions, Hosting, Firestore Rules, 양쪽 RTDB Rules를 맞춰 적용한다. 변경 전 발급된 리스에는 Trail 식별자가 없고, 변경 전 앱은 획득 요청에 Trail을 보내지 않는다. 운영에서는 새 앱 로드 후 확인한다.
- 2026-12-03 운영 배포(Codex). `main2`의 정원 구현 `97e17688`과 비용 절감 1·2단계를 `c69d8ecb` 기준으로 배포했다. 전환 전후 유효 주행 리스 0건, Functions 5개 활성, `activeRide` 미인증 401, 요약 큐 시험 호출 204를 확인했다. Firestore·기본/유럽 RTDB Rules를 원본과 직접 대조했고, 운영 `index-CuwNXpow.js`의 SHA-256은 `b74222204c8cb8c95ab06690a13ea9220a09b38e810557fedddd48a840bab36e`로 로컬과 일치했다. 운영 다인 주행과 청구 효과는 미계측이다.

```powershell
Set-Location "C:\20.HDev\boxcycle"; firebase emulators:exec --only firestore --project demo-trail-admission --config "C:\20.HDev\boxcycle\firebase.json" 'node "C:\20.HDev\boxcycle\.out\phase3-trail-admission-proof.cjs"'
```

### 로컬 전송 측정

현행 저장소 Rules를 적용한 데모 RTDB에서 송신·수신 연결을 분리했다. 모든 송신자가 같은 정속 변경분 6개를 보냈다. 각 수신자가 Trail 전체를 구독한 경우와 다른 라이더 4명의 경로만 구독한 경우의 수신 소켓 하향 TCP 바이트를 비교했다. 4명은 전송 비용 검증용 수치다.

| Trail 인원 | 전체 구독 | 타인 4명 구독 | 하향 감소 |
|---:|---:|---:|---:|
| 10 | 84,400B | 34,480B | 59.1% |
| 20 | 337,600B | 68,960B | 79.6% |
| 50 | 2,110,000B | 172,400B | 91.8% |

전체 구독의 수신 연결은 자신과 같은 UID의 송신 연결에서도 데이터를 받았으며, 운영 SDK의 동일 연결 동작과 차이가 있을 수 있다. 접속·구독 초기 동기화, 라이더 교체, TLS, 실제 주행 품질·청구는 미측정이다. 이 시험은 전달 범위의 효과를 검증했다.

50명 Trail에 월 10,000 라이더·시간이 모이는 예시에서 정속 5Hz와 위 실측 이벤트 크기를 적용했다. 전체 구독은 자기 이벤트를 제외한 타인 49명, 제한 구독은 타인 4명이다. 하향 약 1,241GB 대 103GB이며, 월 무료 약 10GB·초과 $1/GB·1달러당 약 1,343원을 적용하면 약 165만 원 대 12.6만 원이다. 이 계산은 다른 RTDB 트래픽·Firestore·서버 비용을 포함하지 않는 민감도 예시다.

### 설계 순서

1. 가까운 앞뒤 라이더와 명시적으로 추적하는 대상에 현행 고빈도 위치를 전달한다. 가까운 대상을 찾는 경로에는 별도의 느린 인덱스나 구간 집계를 검토한다. 거리뿐 아니라 구간 경계, 추월, 같은 지점에 밀집할 때의 수신 상한, 구독 대상이 잦게 바뀔 때의 초기 동기화 비용을 검증한다.
2. 전체 인원과 활동 정보는 저빈도 집계로 갱신하고, 개별 명단이 필요한 화면은 해당 정보에 맞는 구독을 사용한다. 전체 라이더의 개별 위치를 저빈도로 일괄 전달하면 주기를 줄이는 효과는 있지만 라이더 수의 제곱 항은 남는다. 화면에서 거르는 방식은 하향 전송량을 줄이지 않는다.
3. Firestore 상시 백업 정책을 유지하면서, 관전·세계 지도의 저빈도 요약과 라이더 복구 경로를 분리하는 후보를 검증한다. 수신자만 RTDB가 끊기는 경우 첫 상태 복구까지의 지연, 멈춤·완주·재합류·엄지척과 기존 카메라 표시 계약을 확인한다. 집계 문서를 위치 갱신마다 쓰면 다시 수신자 수만큼 읽기가 발생한다.
4. 단일 Trail 인원 상한과 새 Trail 배정은 동행 그룹에 영향을 주는 출시 정책 후보로 둔다. 인원 상한만으로 비용을 제어할 수 있지만, 하나의 큰 그룹을 유지하려면 수신 범위 제한이 우선이다.

수행은 Codex(분석·격리 계측)와 MiniMax Code(기계적 소스 목록 보조). 제품 코드·Rules·운영 설정을 변경하거나 배포하지 않았다.

로컬 재현은 다음 명령을 사용한다. 임시 계측 스크립트는 작업 폴더의 `.out`에 있다.

```powershell
Set-Location "C:\20.HDev\boxcycle"; firebase emulators:exec --only database --project demo-peer-traffic --config "C:\20.HDev\boxcycle\.out\motion-delta-emulator.json" 'node "C:\20.HDev\boxcycle\.out\trail-fanout-audit.cjs"'
```

---

**11-22 현재 판단:** 아래는 비교 설계 보존본이며 후보B 채택 지시가 아니다. 상시 Firestore 백업은 유지한다. 빠른 후속은 동일UID 관전 재구독 제거까지이며, 보드/중계기·장애 복구의 큰 구조 변경은 후속이다. [최신 결과](05-guest-and-measurement.md).

작성: 2026-11-19, 수행 agent: **Codex 직접**. 검토 대상: Chief 질의 「트레일 안에 중계기를 두고 중계기가 위치를 모아 브로드캐스팅하면 트래픽을 줄일 수 있지 않는가」.

상태: **중계 구조는 설계·정량 검토만. 관련 제품 구현·운영 쓰기·배포 없음. 설계 문서를 보존한다.** 동기화 구조 변경은 Chief 결정 대상이라 구현에 들어가지 않았다.

## 1. 결론 먼저

1. **제안이 옳고, 사실 절반은 이미 만들어져 있다.** 현재 고빈도 위치 채널(RTDB)은 이미 사용자가 말한 「중계기」 방식이다. 각 라이더는 자기 노드에만 쓰고(`trails/{trailId}/motion/{uid}`), 전원이 중계 지점 하나(`/trails/{trailId}/motion`)를 구독한다(스타 토폴로지). RTDB는 읽기 횟수가 아니라 **저장·다운로드 대역**으로 과금되므로 n:n 배수가 청구로 곱해지지 않는다.
2. **남은 n:n 과금은 Firestore 백업 채널**(`trails/{trailId}/livePublicationRides/{uid}`)이다. 여기가 「각자 서로의 문서를 구독」하는 지점이라 문서 변경이 수신자 수만큼 읽기로 청구된다.
3. **같은 Trail 문서 1개로 묶는 방식은 직접 구현하지 않는다.** Firestore 청구는 「문서 수」가 아니라 「수신자에게 전달된 문서 변경 1건」이다. 따라서 중계기가 모아 쓰는 문서가 1개라도, 갱신 주기가 12초면 그 변경이 전 수신자에게 각각 1 read로 청구된다. **중계기 쓰기를 1주기 1회로 묶지 않으면(중계기가 초당 갱신하면) 제곱항이 그대로 살아남는다.**
4. **권고는 「라이더는 RTDB relay만, 관전자는 중계 보드 1개, 백업은 읽지 않는 쓰기」의 3분할이다.** 총 읽기는 n²에서 **Trail당 선형**으로 내려간다.

## 2. 지금 실제로 무엇이 돌아가는가 (코드 근거)

| 층 | 경로 | 위상 | 과금 방식 | 읽기 배수 |
|---|---|---|---|---|
| 고빈도 motion | RTDB `trails/{tid}/motion/{uid}` (`rtdbTrailMotion.ts:313` `subscribeTrailMotion`) | **스타(중계)** — 각자 자기 노드만 쓰고, 전원이 중계 노드 1개를 구독 | 저장·**대역**·동시접속 | read 없음. 대역은 **구독자당 N배 → 전체 N²**(§3-1) |
| 백업/관전 | Firestore `trails/{tid}/livePublicationRides/{uid}` (`firestoreTrailLivePublicationRides.ts:80`) | **n:n** — 각자 컬렉션 전체를 자기 uid 제외 조건으로 구독 | 문서 읽기 | **수신자 수만큼** |

쓰기 쪽: `mergeTrailLivePublicationRideSnapshot` 은 자기 문서 1개만 쓴다. 쓰기는 수신자와 무관하므로 **n:n 배수가 없는 부분**이고, 배수 곱은 읽기에서만 생긴다.

수신자 배수를 늘리는 구독 지점(모두 같은 Trail, uid 제외 조건 포함):

- `PublicationSharedPresence.tsx:253` — 주행 중 동행 표시(라이더)
- `useTrailLivePublicationRideSpectatorOverlay.ts:60` — Trail 관전 오버레이(같은 viewer 안에서는 hub 가 refcount 로 1개)
- `useWorldLivePublicationRideMapOverlay.ts:113` — **Trail 마다 구독 1개**(세계 지도 오버레이) → Trail 수만큼 배수 추가

## 3. 정량 모델 (1 Trail · 1시간 · Firestore 읽기)

정상 주행에서 Firestore 백업 하트비트는 **12초**(`TRAIL_LIVE_PROGRESS_HEARTBEAT_RTDB_HEALTHY_MS`) → 라이더당 시간당 300회 갱신. RTDB 가 끊기면 4초로 준다.

현재(각 라이더가 자기 문서 1개 갱신, 전원이 그 컬렉션 구독):

> 읽기 = 300 × N × (N−1)

| N | 2 | 5 | 10 | 20 | 50 |
|---|---:|---:|---:|---:|---:|
| 현재 읽기/시간 | 600 | 6,000 | 27,000 | 114,000 | 735,000 |

후보 A — **서버 중계기 + Trail 보드 문서 1개**

- 중계기(Cloud Function)가 12초 주기로 N개 백업 문서를 읽어 보드 1개로 묶어 씀 → 서버 읽기 300×N, 보드 쓰기 300(저렴)
- 전원이 보드 1개만 구독 → 변경 1건당 수신자당 1 read → 클라이언트 읽기 300×N
- 합계 **600×N** (중계기 쓰기가 12초를 지키는 조건에서만 성립)

| N | 2 | 3 | 5 | 10 | 20 | 50 |
|---|---:|---:|---:|---:|---:|---:|
| 후보 A 읽기/시간 | 1,200 | 1,800 | 3,000 | 6,000 | 12,000 | 30,000 |
| 현재 대비 | 2.0배↑ | 같음 | 2.0배↓ | 4.5배↓ | 9.5배↓ | 24.5배↓ |

후보 B — **RTDB relay 상시 + Firestore 백업은 읽지 않기**(권고)

- 라이더: RTDB relay 만 사용 → Firestore 읽기 **0**
- 관전자: 중계 보드 1개 구독 → 1 read/주기 (N에 무관)
- 서버 중계기 읽기: 300×N (선형)
- 총: **300×N + 300×관전자수** — N이 아니라 **선형**

후보 C — **relay 를 클라이언트(피어 한 명)로** 운행 → 비추천. 연결·전원·모바일 백그라운드에서 신뢰 불가, 규칙 우회 위험, 규칙·권한 계약을 깨뜨린다.

## 3-1. RTDB 채널의 실제 대역 (「RTDB 면 11만4천은 아니냐」에 대한 정답)

**11만4천 read 는 Firestore 만의 숫자이고, RTDB 에 read 카운터는 없다.** RTDB 과금은 저장 + **다운로드 대역**(프로토콜·암호화 오버헤드 포함) + 동시접속이다. 공식 문서: 「Firebase bills for the data you store and all outbound network traffic… Downloads: All bytes downloaded from your database, including protocol and encryption overhead」. 무료(Spark) 할당량은 저장 1GB + **다운로드 10GB/월**.

다만 **구조적 배수는 RTDB 에도 그대로 있다.** 중계 노드 1개를 구독하면 각 구독자가 N명 스트림을 전부 받으므로, 구독자당 N배·전체 합계로는 **N² 바이트**다. 단위가 read → byte 로 바뀔 뿐이다.

실측 기반 추정(저장소 자체 실측: 로컬 RTDB + WebSocket 프록시, 정상 정속 20표본 → **하향 3,483B = 표본당 약 174B**; `20261029-peer-cost-quality/07-traffic-reduction-implementation.md`). TLS·운영 경로·청구 실측은 아니다. publish 주기 200ms(5Hz) → 라이더당 18,000회/시간.

| 20인 동시 주행 1시간 | 값 |
|---|---|
| 구독자 1명이 받는 이벤트 | 20인 × 18,000 = **360,000건** |
| 구독자 1명의 다운로드 | 360,000 × 174B ≈ **62.6MB/시간** (100B 기준이면 36MB) |
| Trail 전체 다운로드(구독자 20명 합계) | **0.7 ~ 1.25GB/시간** |
| 무료 할당량(10GB/월) | 이 시나리오 기준 **8~14시간/월**까지 무료 |
| Blaze 초과분 | $0.15/GB → **$0.11 ~ 0.19/시간** |
| 같은 시나리오 Firestore | 114,000 read × $0.06/100k = **$0.068/시간** (무료 5만 read/일 → **26분이면 소진**) |

**건당 단가로는 RTDB 가 더 싸다.** Firestore read 1건 = $0.0000006, RTDB 174B 전달 = 174 × $0.15/GB ≒ $0.000000026 → **약 23배 싸다**. (read 1건과 RTDB 4KB 전달이 같은 금액이므로 페이로드가 4KB 이하이면 RTDB 가 유리.) 그럼에도 총액이 RTDB 쪽이 클 수 있는 이유는 **밀도**다 — RTDB 는 5Hz(18,000회/시간), Firestore 백업은 12초(300회/시간) → **60배 자주 보낸다**.

따라서 RTDB 비용을 지배하는 변수는 「n:n 배수」가 아니라 **전송 밀도(Hz)** 다. 같은 12초 주기로 내리면 RTDB 대역은 1/60 이 된다. (§5 적응 주기)

추가로 고려할 점:

- **모바일 데이터·배터리**: 구독자당 62.6MB/시간 = 약 1MB/분. 20인 주행이면 각 기기가 5MB/분 받는다. 요금 문제가 아니라 제품 품질 문제다.
- **RTDB 기술 한계**: uid별 노드라 hot node 는 없다(노드당 1 write/s 지속 회피). 연결 100k·Load 지표는 20인 규모에서 무관하다. 다만 리전 인스턴스가 나뉘면 리전 간 공유는 안 된다(유럽 RTDB 미접속).
- **rtdb read 카운트가 없다는 것이 「공짜」는 아니다**: 무료 할당량은 **월 10GB** 이다. Firestore 는 **일 5만 read** 라 비교 기준이 다르고, Firestore 는 리셋이 **일 단위**여서 주행이 몰리는 시간대에만 튕긴다.

## 4. 후보 A 의 함정 (구현할 때 반드시 지킬 것)

1. **중계기 쓰기 1주기 1회.** Firestore 트리거는 문서 쓰기마다 호출되므로(300×N 회/시간) 매 호출마다 보드를 쓰면 보드 변경이 300×N 회 → 전원에게 300×N×N read. **쓰기 주기 제한이 없으면 후보 A 는 후보 B 보다 나쁘다.** 스케줄(12초) 또는 트리거 + 시각 가드가 필요하다.
2. **중계기 자신의 읽기도 청구된다.** 서버 read 300×N/시간은 사라지지 않는다. 후보 B 와 같은 선형 비용이므로 후보 A 단독보다 B 가 낫다.
3. **hot document.** 12초 주기면 안전(지속 1Hz 이상 쓰기가 위험). 1 Trail 인원이 100명 넘어도 보드 1개라 Firestore hot document 한계(초당 1 write 권장)에 걸리지 않는다.
4. **문서 크기.** 보드 1개에 N명 상태 → 20명 ≈ 3KB, 1MB 한도 여유. 다만 필드 수가 늘면 좌표 정밀도·표본시각(원본 시각)·phase 를 유지해야 한다.
5. **표본시각 보존.** 보드로 모으면서 원본 `t`(샘플 시각)·`lastSeenAt` 을 그대로 실어야 표시 지연·외삽 품질이 유지된다.

## 5. 권고안 (3분할) — 구현 전에 Chief 결정 필요

| 층 | 현행 | 권고 |
|---|---|---|
| 라이더 주행 중 | RTDB 5Hz + Firestore 라이브 구독 | **RTDB 만 사용.** Firestore 라이브 구독 해제, RTDB 장애·연결 단절 감지 시에만 1회 조회 후 폴백 구독 |
| 관전자·세계 지도 | Firestore 컬렉션 라이브 구독(Trail 마다 1개) | **Trail 보드 1개 구독**(중계기 12~30초 주기). 관전자 1인당 1 read/주기 |
| 백업 | 라이더가 자기 문서에 12초 쓰기 | **그대로 유지(쓰기만)**. 읽는 사람이 없으므로 FS 읽기 비용 0. RTDB 장애 복구 시 1회 조회 후 스냅샷 |
| 중계기 | 없음 | Cloud Function 1개(스케줄 12초 또는 트리거+가드). Trail 보드 문서 1개 |

기대: 동일 시나리오(20인·1시간)에서 Trail 읽기 **114,000 → 약 6,000**(서버 중계기 300×N) + 관전자 300 이하. 즉 **제곱 → 선형**.

추가 후보(별도): 참가자 수에 따른 **motion publish 주기 적응**(5Hz → 10명 이상 2~1Hz). RTDB 는 대역 과금이므로 이쪽이 선형 증가를 줄인다. 보간(200ms 지연)이 이미 있어 주기 완화 시 표시가 부드러워지는지 재생 하네스로 확인 필요.

## 6. 리스크와 보존해야 할 계약

- **장애 독립성**: 중계기가 죽으면 보드는 갱신되지 않는다 → 주기 stale 로 표시 소실(관전자 30초 기준). 라이더는 RTDB 로 계속 표시되므로 주행 experience 영향은 제한적이다. 중계기 1개가 단일 장애점이 되므로 **RTDB 를 항상 1순위 소스로 유지**한다.
- **복구 지연**: "정상 시 Firestore 구독 해제"는 2026-10-29 `09-firestore-read-reduction.md` 에서 이미 거부된 안이다(당시: 끊긴 RTDB 감지 후 Firestore 붙이면 초기 조회 지연이 기존 백업보다 길다). 이번에도 **1회 조회로 즉시 상태를 채우는 경로**를 함께 설계해야 한다. 구독 재개만으로 끝내지 않는다.
- **표시 계약**: 원본 표본시각·정지/완주 burst·삭제·재합류·관전자 30초 stale·이름·타인 수를 그대로 보존한다.
- **권한**: 보드 문서 1개에는 Trail 의 전원 위치가 모인다. 관전자·비멤버에게 전체 상태가 한 번에 보인다 → Firestore Rules 를 「Trail 멤버/로그인」 으로 다시 설계해야 한다. 현재와 노출 범위가 달라질 수 있다.
- **지역(리전) 분리**: 유럽 RTDB(`boxcycle-dc2df-eu-rtdb`)는 아직 앱에 접속하지 않는다(2차 예정). RTDB relay 는 **리전 인스턴스별**이므로, 타 지역 라이더와는 Firestore 보드가 유일한 공유 채널이 된다. Trail 별 인스턴스 routing 이 구현되기 전에는 RTDB 만으로 대체할 수 없다.
- **백업**: Firestore 백업이 꺼진 상태(2026-10-08)여도 데이터 자체는 남는다. 다만 장기 보존·복구 정책은 별도 결정 사항.

## 7. 검증 계획(구현 후)

1. Firestore 에뮬레이터로 N=2/10/20 을 만들고 **실제 전달 read 수**를 계측(청구와 같은 1 read/문서 변경 규칙). 에뮬레이터 실측 0→N 표기 금지.
2. 후보 B 적용 전·후 표본: 읽기 횟수, 표시 지연·점프, RTDB 단독 장애·수신자 단독 장애·중계기 장애, 정지·완주·삭제·재합류, 관전자 소멸(30초).
3. 회귀: `node apps/web/scripts/test-quick.mjs`·peer-sync 재생 하네스·`npx tsc -b`·`npm run build`.
4. 마지막에만 운영에서 짧은 구간 실측(별도 프로젝트·에뮬레이터 기본값으로 전환 후).

## 8. Chief 결정이 필요한 항목

1. **Firestore 라이브 구독을 주행 중 라이더에게서 제거할 것인가** (읽기 절감 최대, RTDB 단독 장애 복구 경로 신설 필요). —— 후보 B 의 핵심.
2. **관전자·세계 지도용 보드 문서를 만들 것인가** (Rules·문서 크기·중계기 운영 비용 발생).
3. **중계기를 서버(Cloud Function)로 둘 것인가, RTDB 보드로 대체할 것인가.** RTDB 대체는 리전 인스턴스 routing 이 선행되어야 한다.
4. **motion publish 주기 적응(참가자 수 기반)을 넣을 것인가.**
5. **N≤3 소규모 그룹은 현재 구조를 유지할 것인가**(후보 A 가 3인 이하에서 역효과).

## 9. 근거

- 코드: `apps/web/src/lib/trail/repo/firestoreTrailLivePublicationRides.ts`, `livePublicationRidesQuery.ts`, `livePublicationRidesSubscriptionHub.ts`, `apps/web/src/lib/peerMotion/repo/rtdbTrailMotion.ts`, `apps/web/src/lib/ride/rideSyncPolicy.ts`, `apps/web/src/components/PublicationSharedPresence.tsx`, `apps/web/src/hooks/useTrailLivePublicationRideSpectatorOverlay.ts`, `apps/web/src/features/map-overlays/useWorldLivePublicationRideMapOverlay.ts`
- 앞선 조사: [Firestore read 과다 조사](README.md), [09-firestore-read-reduction](../20261029-peer-cost-quality/09-firestore-read-reduction.md) (자기 문서 서버 제외·정상 시 구독 해제 거부 선례)
- 과금 근거: [Firestore 과금](https://firebase.google.com/docs/firestore/pricing) — «listen to the results of a query, you are charged for a read each time a document in the result set is added or updated» · [Realtime Database 과금](https://firebase.google.com/docs/database/usage/billing) — 저장·다운로드 대역·동시접속 기반(읽기당 과금 없음)
- 위 표의 수치는 **청구 실측이 아니라 구조상 비용 모델**이다. 단가·무료 할당량·실사용량은 별도 확인 대상이다.

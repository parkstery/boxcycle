# Spinatlas 구현 기능 인벤토리 · 위계 + 구현 파일 매핑

| 항목 | 내용 |
|---|---|
| 문서 유형 | **메타** — 구현된 기능의 대·중·소분류 위계와 실제 구현 파일(폴더) 매핑 |
| 독자 | **chief · AI** — "무엇이 구현되어 있고 어디에 있는가"의 단일 인덱스 |
| 최초 작성 | 2026-12-01 |
| 상태 | **정적 대조 완료** — 2026-12-01 소스 기준(코드 변경 없음). 실행·배포·실기기 검증 결과가 아님 |
| 조사 범위 | `apps/web/src` · `apps/web/e2e` · `apps/web/scripts` · `functions/src` · 저장소 루트 규칙(`firestore.rules`·`firestore.indexes.json`·`database.rules.json`·`firebase.json`) |
| 연결 문서 | [기능 인벤토리 상태보드](260707-RTW-기능-인벤토리-상태보드.md)(목표·진도·다음 액션) · [Ontology](reference/product/260714-RTW-Ontology.md)(용어) · [HANDOFF](ops/HANDOFF.md)(현재 배포·검증 상태) |
| 본 문서와 상태보드의 관계 | 상태보드가 "무엇을 만들었나(목표·진도)", 본 문서가 "무엇이 구현되어 있고 어떤 파일에 있나(코드 대조)"다. 상태보드의 대분류(§3.1~3.8) 체계를 따르되 중분류·소분류와 구현 파일을 추가했다 |

> **읽는 법**
> 1. 대분류는 문서 §3의 章 구분이고, 각 장의 표는 **중분류 | 소분류 | 구현 파일 | 상태** 4칸이다.
> 2. 구현 파일 경로는 저장소 루트 기준 상대경로다. 같은 기능이 여러 파일에 걸치면 대표 파일 1~3개만 적었다.
> 3. 상태 기호: **구현** = 코드가 있고 앱에 배선됨 · **부분** = 핵심 로직은 있으나 배선·표시·서버 중 하나가 미비 · **스텁** = 파일·심볼은 있으나 저장소 내 소비자가 0건(데드코드 포함) · **CLI/도구** = 운영 경로가 아닌 관리·백필·검사 도구 · **테스트** = 검증 하네스·스위트.
> 4. 이 표는 **소스 정적 확인** 기준이다. 실제 주행 회귀(시작→running→카메라→일시정지→재개→종료)·실기기·운영 배포 여부는 [HANDOFF](ops/HANDOFF.md)와 각 작업 문서를 따른다.

---

## 1. 대분류 요약

| 대분류 | 중분류 블록 수 | 소분류 수(표 행) | 성격 |
|---|---|---|---|
| A. 주행(Ride) | 9 | 95 | 세션·HUD·제어·인터벌·센서·코칭 |
| B. 지도·카메라·3D 렌더 | 7 | 115 | 지도 셸·카메라·지형·라이더 3D·오버레이·계측 |
| C. 경로·트레일·도로망 | 8 | 116 | 경로 계획·저장·공개·Trail·정복·표고·지오코딩 |
| D. 소셜·멀티유저·리더보드 | 4 | 59 | 동행·presence·엄지척·리더보드·공개 카탈로그 |
| E. 계정·인증·경제 | 6 | 81 | 인증·프로필·티어·토큰·구독·관리자 |
| F. 백엔드·데이터(Cloud Functions) | 9 | 105 | 경로지정·거리경로·토큰·결제·리더보드·게스트·컨퀘스트·집계 |
| G. 데이터 규칙·검증·인프라 | 4 | 26 | Firestore/RTDB 규칙·인덱스·e2e·하네스·게이트 |

합계 **47개 중분류 블록 · 597개 소분류**. 스텁·미연결 10건은 §4에 따로 모았다(정리·삭제 여부는 Chief 결정 사항).

---

## 2. 계층 구조 한눈 보기

```mermaid
mindmap
  root((Spinatlas<br/>구현 기능 인벤토리))
    A. 주행
      세션·상태
      HUD·계기판
      주행 제어
      인터벌
      경로 선택·이어달리기
      기록·저장·통계
      센서(BLE)
      실시간 공유
      코칭·음성·BGM
      페이서
    B. 지도·카메라·3D
      지도 셸·스타일
      라벨·마커
      카메라
      3D 지형·풍경
      라이더 3D
      미니맵·표고·오버레이
      성능·계측
    C. 경로·트레일·도로망
      경로 탐색·계획
      거리 자동경로
      경로 목록·출처
      저장 경로
      공개 경로 신청·검수
      Trail·Trailhead
      정복(Conquest)
      마일스톤·표고·진행
      지오코딩·도로커버리지
    D. 소셜·멀티유저
      동행·관전자
      라이브 presence
      소셜 상호작용
      공개 카탈로그
      월드 활동
    E. 계정·인증·경제
      앱 인증·게이트
      게스트·닉네임·국가
      프로필·계정
      등급·티어·쿼타
      토큰
      구독·결제
    F. 백엔드·Functions
      경로지정
      거리 자동경로
      토큰·쿼타
      구독·결제
      리더보드
      게스트·계정삭제
      컨퀘스트
      퍼블리케이션·활동
      지오·백필·관리자
    G. 규칙·검증·인프라
      Firestore 규칙·인덱스
      RTDB 규칙
      배포 설정
      E2E·단위시험
      하네스·감사
      저장소 게이트
```

---

## 3. 기능표

### 3.A 주행(Ride)

#### 3.A-1 주행 시작

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 주행 시작 | 3·2·1 출발 카운트다운 UI | `apps/web/src/components/RideStartCountdown.tsx` | 구현 |
| 주행 시작 | 카운트다운 스케줄러 | `apps/web/src/lib/ride/startCountdown.ts` | 구현 |
| 주행 시작 | 카운트다운 준비 게이트(20초 preparation) | `apps/web/src/hooks/useRideStartCountdown.ts` | 구현 |
| 주행 시작 | 주행 버튼 펄스 애니메이션 | `apps/web/src/components/ride/rideStartPulse.ts`, `apps/web/src/hooks/useRideStartPulseKey.ts` | 구현 |
| 주행 시작 | 세로모드 차단 오버레이 | `apps/web/src/components/RotateOverlay.tsx` | 구현 |

#### 3.A-2 주행 세션·상태

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 주행 세션 | 가상 주행 세션(RAF 루프 idle/running/paused) | `apps/web/src/hooks/useVirtualRideSession.ts` | 구현 |
| 주행 세션 | UI stage 상태 머신(8종) | `apps/web/src/hooks/useRideUiStage.ts` | 구현 |
| 주행 세션 | 세션 HUD 값 계산 | `apps/web/src/app/appHudValues.ts` | 구현 |
| 주행 세션 | 속도 램핑(가속/감속 수렴) | `apps/web/src/lib/ride/rideSpeedRamp.ts` | 구현 |
| 주행 세션 | 프레임 거리 투영·dt 클램프 | `apps/web/src/lib/ride/frameDistProject.ts`, `apps/web/src/lib/ride/rideFormat.ts` | 구현 |
| 주행 세션 | 주행 권한(active ride lease) | `apps/web/src/hooks/useActiveRide.ts` | 구현 |
| 주행 세션 | 백그라운드 안전 타이머 | `apps/web/src/lib/ride/backgroundSafeInterval.ts` | 구현 |
| 주행 세션 | 화면 꺼짐 방지(wake lock) | `apps/web/src/hooks/useScreenWakeLock.ts` | 구현 |
| 주행 세션 | 좌측 패널 펼침 상호배타 규칙 | `apps/web/src/app/useRideLeftPanels.ts` | 구현 |
| 주행 세션 | 자동 라이더 자세 산출 | `apps/web/src/app/useAutomaticRidePosture.ts` | 구현 |

#### 3.A-3 주행 HUD·계기판

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 주행 HUD | 메인 계기판(HUD 한 행 5지표) | `apps/web/src/components/maphud/MapHud.tsx` | 구현 |
| 주행 HUD | 카메라 뷰 선택 메뉴(Quick Camera 1~6) | `apps/web/src/components/maphud/CameraViewMenu.tsx` | 구현 |
| 주행 HUD | 케이던스 계기판 칩 | `apps/web/src/components/maphud/CadenceHudChip.tsx` | 구현 |
| 주행 HUD | 센서 LED 노브 | `apps/web/src/components/maphud/CadenceKnob.tsx` | 구현 |
| 주행 HUD | 동행 거리·인원 HUD | `apps/web/src/components/maphud/MapHud.tsx`, `apps/web/src/lib/ride/companionHudCount.ts` | 구현 |
| 주행 HUD | 주행 순번 펄스 위상 | `apps/web/src/lib/ride/ridePulse.ts` | 구현 |
| 주행 HUD | 주행 거리 표기 포맷 | `apps/web/src/lib/ride/rideDistanceFormat.ts` | 구현 |
| 주행 HUD | 실시간 주행자 수 신호 | `apps/web/src/lib/ride/liveRideHudSignal.ts` | 부분(일부 export 미사용) |

#### 3.A-4 주행 제어·설정

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 주행 제어 | 주행 컨트롤 바(시작/일시정지/종료) | `apps/web/src/components/ride/RideControlBar.tsx` | 구현 |
| 주행 제어 | 조작부 자동 숨김·복귀 | `apps/web/src/components/ride/RideControlsAutoHide.tsx`, `apps/web/src/components/ride/rideControlsHide.ts` | 구현 |
| 주행 제어 | 주행 중 경로 삭제 차단 다이얼로그 | `apps/web/src/components/ride/RouteClearBlockedDialog.tsx` | 구현 |
| 주행 제어 | 주행 설정 시트 | `apps/web/src/components/ride/RideSettingsSheet.tsx` | 구현 |
| 주행 제어 | 주행 표시 설정 패널(TTS/BGM/효과음) | `apps/web/src/components/ride/RideSettingsPanel.tsx` | 구현 |

#### 3.A-5 인터벌

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 인터벌 | 인터벌 설정 시트(프리셋·커스텀) | `apps/web/src/components/ride/RideIntervalSettingsSheet.tsx` | 구현 |
| 인터벌 | 인터벌 HUD(도넛·단계) | `apps/web/src/components/ride/RideIntervalHud.tsx` | 구현 |
| 인터벌 | 인터벌 위상·프리셋 정의 | `apps/web/src/lib/ride/rideInterval.ts` | 구현 |
| 인터벌 | 인터벌 운동 기록 추적기 | `apps/web/src/lib/ride/intervalWorkout.ts` | 구현 |
| 인터벌 | 인터벌 런타임 훅 | `apps/web/src/hooks/useRideInterval.ts` | 구현 |
| 인터벌 | 경로 거리 부족 안내창 | `apps/web/src/components/ride/IntervalRouteHint.tsx`, `apps/web/src/hooks/useIntervalRouteHint.ts` | 구현 |
| 인터벌 | 주행 시작 전 부족 확인 모달 | `apps/web/src/components/ride/IntervalRouteConfirm.tsx` | 구현 |
| 인터벌 | 간편 인터벌 주행(자동 경로 생성) | `apps/web/src/hooks/useQuickIntervalRide.ts` | 구현 |
| 간편 인터벌 | 간편 인터벌 경로 절단·재시도 | `apps/web/src/lib/ride/quickIntervalRoute.ts` | 구현 |
| 간편 인터벌 | 상태 배너 | `apps/web/src/components/ride/QuickIntervalStatus.tsx` | 구현 |
| 간편 인터벌 | 인터벌 체감 피드백 | `apps/web/src/hooks/useIntervalWorkoutFeedback.ts` | 구현 |
| 간편 인터벌 | 인터벌 통계 시트 | `apps/web/src/components/ride/IntervalWorkoutStatsSheet.tsx` | 구현 |

#### 3.A-6 경로 선택·이어달리기

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 경로 선택 | 경로 패널(내 경로·공개·입문) | `apps/web/src/components/ride/RideRoutePanel.tsx` | 구현 |
| 경로 선택 | 경로 목록 모달 셸(포커스·Esc·검색) | `apps/web/src/components/ride/RouteListModalShell.tsx` | 구현 |
| 경로 선택 | 목록 정렬(최근/distance/name) | `apps/web/src/lib/route/routeListSort.ts`, `apps/web/src/components/ride/RouteSortSelect.tsx` | 구현 |
| 경로 선택 | 이동수단 아이콘 | `apps/web/src/lib/route/routeProfileIcons.ts`, `apps/web/src/components/ride/RouteProfileIcon.tsx` | 구현 |
| 이어달리기 | 이어달리기 슬롯 정책·훅 | `apps/web/src/lib/ride/rideResumeSlotPolicy.ts`, `apps/web/src/hooks/useRideResumeSlot.ts` | 구현 |
| 이어달리기 | 이어달리기 Firestore 슬롯 | `apps/web/src/lib/ride/repo/firestoreRideResumeSlot.ts` | 구현 |
| 이어달리기 | 이어달리기 로컬 슬롯 | `apps/web/src/lib/ride/repo/rideResumeSlotLocal.ts` | 구현 |
| 이어달리기 | 주행 이어하기 준비·다음 주행 대상 | `apps/web/src/lib/ride/rideContinuationSetup.ts`, `apps/web/src/lib/ride/nextRideTarget.ts` | 구현 |
| 이어달리기 | 다음 주행 카드 | `apps/web/src/components/ride/NextRideCard.tsx` | 구현 |
| 이어달리기 | 첫 주행 입문 카드 | `apps/web/src/components/ride/FirstRideIntroCard.tsx` | 스텁(미렌더) |

#### 3.A-7 기록·저장·통계

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 기록 | 주행 종료 처리·영속화 | `apps/web/src/hooks/useRideEndAndPersistence.ts`, `apps/web/src/lib/ride/rideEndPersistence.ts` | 구현 |
| 기록 | 종료 결과 타입·진행률 라벨 | `apps/web/src/lib/ride/rideEndResult.ts` | 구현 |
| 기록 | 기록 판정 정책(최소거리·완주 98%) | `apps/web/src/lib/ride/rideRecordPolicy.ts` | 구현 |
| 기록 | 기록 ID 생성(LAN UUID 폴백) | `apps/web/src/lib/ride/rideRecordId.ts` | 구현 |
| 기록 | 종료 결과 시트 | `apps/web/src/components/ride/RideSummarySheet.tsx` | 구현 |
| 기록 | 기록 스토리 생성·기억 | `apps/web/src/lib/ride/rideStory.ts`, `apps/web/src/lib/ride/rideStoryMemory.ts` | 구현 |
| 기록 | 기록 저장 상태 문구 | `apps/web/src/lib/ride/rideStatusCopy.ts` | 구현 |
| 기록 | 세션 앵커(실제 시작·종료 좌표) | `apps/web/src/lib/ride/rideSessionAnchors.ts` | 구현 |
| 기록 | 기록 로컬 저장소 | `apps/web/src/lib/ride/rideSessionsStorage.ts` | 구현 |
| 기록 | 기록 Firestore 저장·피드백 | `apps/web/src/lib/ride/repo/firestoreRides.ts` | 구현 |
| 기록 | Firestore canonical 필드 | `apps/web/src/lib/ride/rideDocFields.ts` | 구현 |
| 기록 | 주행 기록 패널 | `apps/web/src/components/ride/RideHistoryPanel.tsx` | 스텁(미렌더) |
| 통계 | 주행 통계 집계(기간별) | `apps/web/src/lib/ride/rideStatsAggregate.ts` | 구현 |
| 통계 | 지역별 통계 필터 | `apps/web/src/lib/ride/regionStatsFilter.ts` | 구현 |
| 통계 | 지역 주행 누적 조회 | `apps/web/src/hooks/useRideRegionTotals.ts` | 구현 |
| 통계 | 정복 결과 파싱·구독 | `apps/web/src/lib/ride/rideConquestResult.ts`, `apps/web/src/lib/ride/rideConquestSubscription.ts`, `apps/web/src/hooks/useRideConquestResult.ts` | 구현 |
| 통계 | 신규도로 프리뷰 문구 | `apps/web/src/lib/ride/rideSessionPreview.ts` | 부분(일부 미사용) |

#### 3.A-8 센서(BLE 케이던스)

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 센서 | BLE CSC(0x1816) 케이던스 파싱 | `apps/web/src/lib/sensor/bleCscCadence.ts` | 구현 |
| 센서 | BLE 자동 재연결(지수 백오프) | `apps/web/src/lib/sensor/bleAutoReconnect.ts` | 구현 |
| 센서 | RPM → 가상 속도 변환 | `apps/web/src/lib/sensor/cadenceRideInput.ts` | 구현 |
| 센서 | 센서 UI 상태·주행 준비 판정 | `apps/web/src/lib/sensor/cadenceSensorUi.ts` | 구현 |
| 센서 | 크랭크 RPM 해석·추정 | `apps/web/src/lib/sensor/crankRpm.ts` | 구현 |
| 센서 | 세션 속도 클램프(5~50km/h) | `apps/web/src/lib/sensor/sessionSpeedKmh.ts` | 구현 |
| 센서 | 주행 중 수동 속도 허용 플래그 | `apps/web/src/lib/sensor/manualSpeedWhileRiding.ts` | 구현 |
| 센서 | 케이던스 연결 시트 | `apps/web/src/components/sensor/CadenceSensorSheet.tsx` | 구현 |
| 센서 | 세션 속도 컨트롤 | `apps/web/src/components/sensor/SessionSpeedControl.tsx` | 구현 |
| 센서 | 주행 입력 준비 게이트 훅 | `apps/web/src/app/useAppRideInputReadiness.ts` | 구현 |
| 센서 | BLE 크랭크 RPM 훅 | `apps/web/src/hooks/useBleCrankRpm.ts` | 구현 |

#### 3.A-9 실시간 공유·코칭·페이서

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 실시간 공유 | 실시간 위치 스냅샷·팬아웃 | `apps/web/src/lib/ride/liveLocationSnapshot.ts`, `apps/web/src/lib/ride/publishLiveLocationFanout.ts` | 구현 |
| 실시간 공유 | 실시간 쓰기 정책 상수 | `apps/web/src/lib/ride/rideSyncPolicy.ts` | 구현 |
| 실시간 공유 | 글로벌 라이브 presence | `apps/web/src/lib/ride/repo/firestoreGlobalLivePresence.ts` | 구현 |
| 실시간 공유 | 출판 presence(공개) | `apps/web/src/lib/ride/repo/firestorePublicationPresence.ts` | 구현 |
| 실시간 공유 | 출판 세션 멤버 presence | `apps/web/src/lib/ride/repo/firestorePublicationSessionPresence.ts` | 구현 |
| 실시간 공유 | 월드 presence 요약 | `apps/web/src/lib/ride/repo/firestoreWorldPresence.ts` | 구현 |
| 실시간 공유 | 주행 참여 버스트 | `apps/web/src/lib/ride/rideJoinPresenceBurst.ts` | 구현 |
| 실시간 공유 | 네트워크 통계 미터 | `apps/web/src/lib/ride/rideNetStatsMeter.ts` | 구현 |
| 코칭·음성 | 주행 코칭 훅(구간 선행 코치) | `apps/web/src/hooks/useRideCoaching.ts` | 구현 |
| 코칭·음성 | BGM 재생·페이드 | `apps/web/src/hooks/useRideBgm.ts`, `apps/web/src/lib/ride/rideBgmConstants.ts` | 구현 |
| 코칭·음성 | TTS 엔진(영어 자연 음성) | `apps/web/src/lib/ride/rideSpeech.ts` | 구현 |
| 코칭·음성 | 주행 사운드 효과 | `apps/web/src/lib/ride/rideMomentSound.ts` | 구현 |
| 코칭·음성 | 주행 순간 이벤트 | `apps/web/src/lib/ride/rideMoments.ts`, `apps/web/src/hooks/useRideMoments.ts` | 구현 |
| 코칭·음성 | 코칭+BGM 결합 훅 | `apps/web/src/features/ride-feedback/useRideCoachingMedia.ts` | 구현 |
| 코칭·음성 | 도착 자동 종료·도착 연출 | `apps/web/src/features/ride-feedback/useRideArrivalAutoEnd.ts` | 구현 |
| 코칭·음성 | 주행 피드백 환경설정 | `apps/web/src/features/ride-feedback/useRideFeedbackPreferences.ts` | 구현 |
| 페이서 | 페이서 주행 월드·프레임 스텝 | `apps/web/src/lib/ride/pacer/pacerMotion.ts`, `apps/web/src/lib/ride/pacer/pacerPrng.ts` | 구현 |

---

### 3.B 지도·카메라·3D 렌더

#### 3.B-1 지도 셸·스타일

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 지도 셸 | 지도 컨트롤(축척·고도 readout) | `apps/web/src/components/map/mapViewControls.ts`, `apps/web/src/components/map/MapCameraAltitudeControl.ts` | 구현 |
| 지도 셸 | 지도 스타일 전환(Outdoors/Satellite/Standard/저녁) | `apps/web/src/lib/map/rtwMapConfig.ts` | 구현 |
| 지도 셸 | 고밀도 화면 DPR 상한(1.5) | `apps/web/src/lib/map/rtwMapConfig.ts` | 구현 |
| 지도 셸 | Mapbox 텔레메트리 차단 | `apps/web/src/lib/map/disableMapboxTelemetry.ts` | 구현 |
| 지도 셸 | 3D cutoff 페이드 제거(건물·랜드마크·나무) | `apps/web/src/lib/map/disable3dCutoff.ts` | 구현 |
| 지도 셸 | 3D 그림자 on/off(원본값 복원) | `apps/web/src/lib/map/standardShadows.ts` | 구현 |
| 지도 셸 | 초기 지도 중심·줌·비행 시간 | `apps/web/src/lib/map/mapBootCenter.ts` | 구현 |
| 지도 셸 | 인트로 맵 카메라 프리셋 | `apps/web/src/lib/map/appIntroMapView.ts` | 스텁(미연결) |
| 지도 셸 | 레이어 순서 단일 출처(랭크 레지스트리) | `apps/web/src/lib/map/layerOrder.ts` | 구현 |
| 지도 셸 | 지도 구성 비용 측정 스위치(`?mapcut=`) | `apps/web/src/lib/map/mapCut.ts` | 구현 |
| 지도 셸 | 축소 모션 대응 | `apps/web/src/components/map/mapViewReducedMotion.ts` | 구현 |
| 지도 셸 | 지도 라이브러리 위치·스케일 가드 | `apps/web/src/components/map/mapViewControls.ts`, `apps/web/src/components/map/useAssignRef.ts` | 구현 |

#### 3.B-2 라벨·마커·픽

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 라벨·마커 | 주행 글자 보충(도로명·POI·교통·지명) | `apps/web/src/components/map/standardRideNames.ts` | 구현 |
| 라벨·마커 | 주행 중 베이스맵 라벨 절충(6종 모드) | `apps/web/src/lib/map/rideLabels.ts` | 구현 |
| 라벨·마커 | 출발·도착 핀·경유지·임시 지점 마커 | `apps/web/src/components/map/mapMarkerElements.ts` | 구현 |
| 라벨·마커 | 라이더 네임태그·페달 스프라이트 DOM 마커 | `apps/web/src/components/map/riderDomMarkers.ts` | 구현 |
| 라벨·마커 | 내 라이더 마커·방위 DOM | `apps/web/src/components/map/mapViewSelfRider.ts`, `apps/web/src/lib/map/mapSelfLocationMarker.ts` | 구현 |
| 라벨·마커 | 핀 마커 생명주기 훅 | `apps/web/src/components/map/useMapPinMarkers.ts` | 구현 |
| 라벨·마커 | 지점 팝업(경로 생성) 빌더 | `apps/web/src/components/map/mapPopupElements.ts` | 구현 |
| 라벨·마커 | 활동 점 팝업·라이더 마커 루트 | `apps/web/src/components/map/mapMarkerElements.ts` | 구현 |
| 라벨·마커 | 경로선·내 도로망(Conquest) 레이어·강조 | `apps/web/src/components/map/routeConquestLayers.ts` | 구현 |
| 라벨·마커 | 월드 활동(펄스·히트) 레이어 | `apps/web/src/components/map/mapLiveOverlayLayers.ts` | 구현 |
| 픽 | 롱프레스 지점 선택 제스처(500ms) | `apps/web/src/components/map/mapRoutePickGesture.ts` | 구현 |
| 픽 | 픽 컨테이너 배치(도크)·드래그 | `apps/web/src/lib/map/mapPickRouteDock.ts` | 구현 |
| 픽 | 팝업 뷰포트 클램프 | `apps/web/src/components/map/mountPickPopupViewportClamp.ts` | 구현 |
| 픽 | 픽 커밋 → Mapbox 마우스 이벤트 변환 | `apps/web/src/components/map/mapPickEvent.ts` | 구현 |
| 픽 | 거리 목표 원 펄스·방사 화살표 | `apps/web/src/lib/map/distanceCircleAttention.ts` | 구현 |
| 픽 | 거리 자동경로 ↔ 지도 브리지 | `apps/web/src/lib/map/distanceAutoRouteMapBridge.ts` | 구현 |

#### 3.B-3 카메라

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 카메라 | 팔로우 모드별 목표 카메라(bearing/offset/pitch) | `apps/web/src/components/map/rideCameraFollow.ts` | 구현 |
| 카메라 | 카메라 추종 틱·스무딩·점프 | `apps/web/src/components/map/rideCameraFollow.ts` | 구현 |
| 카메라 | 3D 지형(raster-dem)·건물 상태 전환 | `apps/web/src/components/map/rideCameraFollow.ts` | 구현 |
| 카메라 | 라이더 기준 프레이밍(앵커 0.6·안전영역) | `apps/web/src/lib/camera/rideCameraFraming.ts` | 구현 |
| 카메라 | 줌↔거리 역함수·사용자 줌 | `apps/web/src/lib/camera/rideCameraFraming.ts`, `apps/web/src/lib/camera/rideUserZoom.ts` | 구현 |
| 카메라 | 라이드 화면 크기 실측·게시 | `apps/web/src/lib/camera/rideCameraFraming.ts` | 구현 |
| 카메라 | globe 투영 상수(미사용) | `apps/web/src/lib/map/mapGlobeView.ts` | 부분(mercator만 사용) |
| 카메라 | Quick Camera 1 모드 정의·순환 | `apps/web/src/lib/camera/camera1Mode.ts` | 구현 |
| 카메라 | Quick Camera 슬롯별 제품 튜닝 | `apps/web/src/lib/camera/quickCameraProductTune.ts` | 구현 |
| 카메라 | 카메라 메뉴 라벨 | `apps/web/src/lib/camera/quickCameraMenuLabels.ts` | 구현 |
| 카메라 | 지형에 의한 카메라 앙상승 | `apps/web/src/components/map/rideCameraTerrain.ts` | 구현 |
| 카메라 | 지형 상태 감시·자동 2D 폴백 | `apps/web/src/components/map/rideTerrainGuard.ts` | 구현 |
| 카메라 | 주행 시작 프레이밍·시작선 | `apps/web/src/lib/map/rideStartLine.ts` | 구현 |
| 카메라 | 주행 종료 정북 복귀 이징 | `apps/web/src/lib/map/rideEndNorthUp.ts` | 구현 |
| 카메라 | 사용자 조작 오인 방지 jump 카운터 | `apps/web/src/components/map/followCameraJump.ts` | 구현 |
| 카메라 | 카메라 write/렌더 지연 프로브 | `apps/web/src/lib/camera/cameraRenderPhase.ts` | 구현 |
| 카메라 | 카메라 프레임 동일성 판정 | `apps/web/src/lib/camera/cameraFrameEquality.ts` | 구현 |
| 카메라 | 카메라 프로브 공용 수학 | `apps/web/src/lib/camera/cameraProbeMath.ts` | 구현 |
| 카메라 | follow jump 값 추적(트레이스) | `apps/web/src/lib/camera/cameraFollowTrace.ts` | 구현 |
| 카메라 | 카메라 실험실(camlab) 오버라이드 | `apps/web/src/lib/debug/rideCameraLab.ts`, `apps/web/src/components/rideCameraLab/RideCameraLabPanel.tsx` | 구현 |

#### 3.B-4 3D 지형·풍경

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 3D 지형 | 주행 환경 번들(시야·나무·풍경·품질·도로) | `apps/web/src/lib/map/rideEnvironment.ts` | 구현 |
| 3D 지형 | 저지연 시야 확장(타일 z15 분할) | `apps/web/src/lib/map/rideViewDistance.ts` | 구현 |
| 3D 지형 | 자동 품질 조절(나무 수·창문) | `apps/web/src/lib/map/rideQuality.ts` | 구현 |
| 3D 지형 | 지형 배율 스케일 | `apps/web/src/lib/map/rideTerrainScale.ts` | 구현 |
| 3D 지형 | 저녁 지도 건물 외관(창문 무늬) | `apps/web/src/lib/map/rideBuildings.ts` | 구현 |
| 3D 지형 | 먼 산 능선 CustomLayer | `apps/web/src/lib/map/rideRidge.ts` | 구현 |
| 3D 지형 | 안개 on/off | `apps/web/src/lib/map/rideScenery.ts` | 구현 |
| 3D 지형 | 왕복 도로 가운데 메우기 | `apps/web/src/lib/map/rideRoadFill.ts` | 구현 |
| 3D 지형 | 가상 가로수 배치·렌더 | `apps/web/src/lib/map/rideTreePlacement.ts`, `apps/web/src/lib/map/rideTreeLayer.ts` | 구현 |
| 3D 지형 | 표시 전용 주기(FPS 30 고정) | `apps/web/src/lib/map/rideDisplayLoop.ts` | 구현 |

#### 3.B-5 라이더 3D

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 라이더 3D | Preserved 라이더 커스텀 레이어(three.js) | `apps/web/src/lib/map/riderPreservedLayer.ts` | 구현 |
| 라이더 3D | 라이더 LOD0 리그(절차적) | `apps/web/src/lib/riderPrototype/preservedRiderRig.ts` | 구현 |
| 라이더 3D | rider15 리그(스키닝·AnimationMixer) | `apps/web/src/lib/riderPrototype/rider15Rig.ts` | 구현 |
| 라이더 3D | GPU 스키닝(정점 셰이더 DQS) | `apps/web/src/lib/riderPrototype/riderGpuSkin.ts` | 구현 |
| 라이더 3D | CPU 스키닝 정점 루프 | `apps/web/src/lib/riderPrototype/preservedRiderRig.ts` | 구현 |
| 라이더 3D | 3D 2-Bone IK + Pole Vector | `apps/web/src/lib/riderPrototype/riderIk.mjs` | 구현 |
| 라이더 3D | 페달 위상·무릎·팔꿈치 IK | `apps/web/src/lib/rider/riderGlbPedalPose.ts`, `apps/web/src/lib/rider/riderGlbPedalPose.pose.mjs` | 구현 |
| 라이더 3D | 자전거 기하 파생(geometry.json) | `apps/web/src/lib/riderPrototype/riderRig.geometry.mjs`, `apps/web/src/lib/riderPrototype/geometry.json` | 구현 |
| 라이더 3D | TS 파사드(리깅 상수) | `apps/web/src/lib/riderPrototype/riderRig.ts` | 구현 |
| 라이더 3D | 부동·흔들림(스웨이·상체 롤) | `apps/web/src/lib/riderPrototype/riderSway.ts` | 구현 |
| 라이더 3D | 지형 경사 기울기 합성 | `apps/web/src/lib/riderPrototype/riderTerrainSlope.ts` | 구현 |
| 라이더 3D | 주행 자세 전환(Hoods/Aero/Sprint) | `apps/web/src/lib/riderPrototype/riderRidePosture.ts` | 구현 |
| 라이더 3D | 자동 자세(강도→스프린트/에어로) | `apps/web/src/lib/riderPrototype/automaticRidePosture.ts` | 구현 |
| 라이더 3D | 코너링·방향 추종(물리 기울기) | `apps/web/src/lib/rider/riderTurn.ts` | 구현 |
| 라이더 3D | LOD2 정적 메시(저사양) | `apps/web/src/lib/riderPrototype/preservedRiderStatic.ts` | 구현 |
| 라이더 3D | 줌 기반 자세 LOD | `apps/web/src/lib/rider/riderDetailLod.ts` | 구현 |
| 라이더 3D | 화면 크기 기반 화면 LOD | `apps/web/src/lib/rider/riderScreenLod.ts` | 구현 |
| 라이더 3D | 모델 프로필·팔레트·버텍스 컬러 | `apps/web/src/lib/riderPrototype/riderModelProfile.ts`, `apps/web/src/lib/riderPrototype/riderPaletteKit.ts`, `apps/web/src/lib/riderPrototype/riderVertexColorKit.ts` | 구현 |
| 라이더 3D | 스키닝 모드(gpu/cpu) 선택·폴백 | `apps/web/src/lib/riderPrototype/riderSkinMode.ts` | 구현 |
| 라이더 3D | 라이더 조명 리그 | `apps/web/src/lib/riderPrototype/riderLightRig.ts` | 구현 |
| 라이더 3D | 조명 실험실(프리셋·코드복사) | `apps/web/src/lib/riderPrototype/riderLightLab.ts`, `apps/web/src/components/riderLightLab/RiderLightLabPanel.tsx` | 구현 |
| 라이더 3D | 허우즈 클립 보정 | `apps/web/src/lib/riderPrototype/rider15HoodsClip.ts` | 구현 |
| 라이더 3D | 바퀴 회전 | `apps/web/src/lib/riderPrototype/riderWheelMotion.ts` | 구현 |
| 라이더 3D | 페달 스프라이트 키프레임 주입 | `apps/web/src/lib/rider/riderPedalSpriteMeta.ts`, `apps/web/src/lib/rider/riderPedalStripKeyframes.ts` | 구현 |
| 라이더 3D | 저사양 GLB 모델 레이어(Mapbox model) | `apps/web/src/lib/riderPrototype/glbModelLayer.ts` | 부분(기본 모드 preserved) |
| 라이더 3D | 2D 아이소 라이더 마커 | `apps/web/src/lib/riderPrototype/iso2dMarker.ts` | 부분(기본 모드 preserved) |
| 라이더 3D | 추월 레이아웃·측방 오프셋 | `apps/web/src/lib/riderPrototype/riderPassingMotion.ts` | 구현 |
| 라이더 3D | 밀집 编队(4열 엇갈림) | `apps/web/src/lib/riderPrototype/riderDenseFormation.ts` | 구현 |
| 라이더 3D | 엄지·추월 시선 제스처 런타임 | `apps/web/src/lib/riderPrototype/overtakeThumbsRuntime.ts`, `apps/web/src/lib/riderPrototype/overtakeLook.ts` | 구현 |
| 라이더 3D | 중반 응원(50% 게이트) | `apps/web/src/lib/riderPrototype/rideHalfwayCheer.ts` | 구현 |
| 라이더 3D | 라이더 모델 선택·asset URL | `apps/web/src/lib/riderPrototype/config.ts` | 구현 |
| 라이더 3D | 인체 측정 기준값 데이터 | `apps/web/src/lib/riderPrototype/riderAnthropometry.json` | 스텁(미사용) |

#### 3.B-6 미니맵·표고·오버레이

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 오버레이 | 주행 중 미니맵(정지 지도+SVG 경로) | `apps/web/src/features/map-overlays/RouteMinimap.tsx` | 구현 |
| 오버레이 | 미니맵 투영(Web Mercator) | `apps/web/src/features/map-overlays/routeMinimapProjection.ts` | 구현 |
| 오버레이 | 경로 표고 차트 | `apps/web/src/components/map/RouteElevationOverlay.tsx`, `apps/web/src/components/map/mapElevationUi.ts` | 구현 |
| 오버레이 | 출발/종점 마커·깃발 SVG | `apps/web/src/components/map/RouteEndpointMarkers.tsx` | 구현 |
| 오버레이 | 주행 이정표 3D 레이어(¼/½/¾/FINISH) | `apps/web/src/lib/map/rideMilestoneLayer.ts`, `apps/web/src/components/map/useRideMilestoneMap.ts` | 구현 |
| 오버레이 | 앱 지도 오버레이 총괄 훅 | `apps/web/src/features/map-overlays/useAppMapOverlays.ts` | 구현 |
| 오버레이 | 월드 공개 주행 오버레이 | `apps/web/src/features/map-overlays/useWorldLivePublicationRideMapOverlay.ts` | 구현 |
| 오버레이 | 월드 오버레이 병합·검증 | `apps/web/src/features/map-overlays/worldMapOverlayCore.ts`, `apps/web/src/features/map-overlays/worldPublicationMapDots.ts` | 구현 |
| 오버레이 | 활동 월드 데이터 동기화 | `apps/web/src/features/map-overlays/useActivityWorldDataSync.ts` | 구현 |
| 오버레이 | 구독 범위 정책(비용 L3) | `apps/web/src/features/map-overlays/listenerScopePolicy.ts` | 구현 |
| 오버레이 | 좌하단 UI 스택 | `apps/web/src/features/map-overlays/MapBottomLeftStack.tsx` | 구현 |
| 오버레이 | 앱/디버그 지도 스테이지 분리 | `apps/web/src/features/map-overlays/AppMapStage.tsx`, `apps/web/src/features/map-overlays/DebugMapStage.tsx` | 구현 |
| 오버레이 | 활동 LOD 디버그 패널 | `apps/web/src/features/map-overlays/ActivityWorldLodDebugPanel.tsx` | 구현 |
| 오버레이 | 디버그 월드 라이트 맵(Phase A/B/C) | `apps/web/src/components/map/DebugWorldLightMap.tsx` | 구현 |
| 오버레이 | 지도 디버그 단계 정책 | `apps/web/src/lib/debug/mapDebugPhase.ts` | 구현 |

#### 3.B-7 성능·계측

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 성능 계측 | FPS 미터·합격 판정 | `apps/web/src/lib/debug/fpsMeter.ts`, `apps/web/src/components/perfLab/FpsPanel.tsx` | 구현 |
| 성능 계측 | 프레임 시간 분해(self/camera/peer) | `apps/web/src/lib/debug/frameBreakdownProbe.ts` | 구현 |
| 성능 계측 | 라이더 3D 렌더 비용 계측 | `apps/web/src/lib/debug/riderRenderCostProbe.ts` | 구현 |
| 성능 계측 | 라이더 경로 거리 떨림 계측 | `apps/web/src/lib/debug/riderJitterProbe.ts` | 구현 |
| 성능 계측 | 렌더링 진단(장면 스냅샷) | `apps/web/src/lib/debug/renderingDiagnostics.ts` | 구현 |
| 성능 계측 | 지도 틱 프로브(LOD·rAF) | `apps/web/src/lib/debug/mapTickProbe.ts` | 구현 |
| 성능 계측 | 성능 실험실 통계·디바이스 정보 | `apps/web/src/lib/debug/perfLab.ts` | 구현 |
| 성능 계측 | 계측 동적 로딩 파사드(`?perflab=1`) | `apps/web/src/lib/debug/perfLabFacade.ts`, `apps/web/src/lib/debug/perfLabRuntime.ts` | 구현 |
| 성능 계측 | 실측 패널 UI | `apps/web/src/components/perfLab/PerfLabPanel.tsx`, `apps/web/src/components/perfLab/useDraggablePanel.ts` | 구현 |
| 성능 계측 | 발열·배터리·저전력 직접 계측 | (해당 심볼 없음) | 스텁(간접 조절만 존재) |

---

### 3.C 경로·트레일·도로망

#### 3.C-1 경로 탐색·계획

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 경로 탐색 | 출발/도착/경유지 핀(경유지 최대 3) | `apps/web/src/hooks/useRoutePlanning.ts`, `apps/web/src/lib/geo/routeWaypoints.ts` | 구현 |
| 경로 탐색 | Mapbox Directions 생성(서버 경유만) | `apps/web/src/services/mapboxDirections.ts` | 구현 |
| 경로 탐색 | 이동수단 profile(cycling/driving/walking) | `apps/web/src/services/mapboxDirections.ts`, `apps/web/src/lib/route/routeProfileIcons.ts` | 구현 |
| 경로 탐색 | 거리·직선거리 상한 사전 차단 | `apps/web/src/lib/route/routeLimits.ts` | 구현 |
| 경로 탐색 | 거리·예상시간 요약 문구 | `apps/web/src/hooks/useRoutePlanning.ts` | 구현 |
| 경로 탐색 | 가상주행 세션(경로 미리보기) | `apps/web/src/hooks/useVirtualRideSession.ts` | 구현 |
| 경로 탐색 | Functions 콜드스타트 프리웜 | `apps/web/src/services/routeFunctionsPrewarm.ts` | 구현 |
| 경로 탐색 | Functions 상태코드 매핑·토큰 잔액 보고 | `apps/web/src/services/routeFunctionsWire.ts` | 구현 |
| 경로 탐색 | Route Token 부족 사전 차단 | `apps/web/src/services/mapboxDirections.ts` | 구현 |
| 경로 탐색 | 브라우저 직접 Directions 호출 차단 | `apps/web/src/lib/route/directionsDirectGuard.ts` | 구현 |
| 경로 탐색 | 주행 중 경로 워크스페이스 잠금 | `apps/web/src/lib/route/routeWorkspaceLock.ts` | 구현 |
| 경로 탐색 | 주행 중 경로 삭제 차단 | `apps/web/src/lib/route/routeClearGuard.ts` | 구현 |

#### 3.C-2 거리 자동경로(방향·거리 지정)

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 거리 자동경로 | 방향 클릭 → 거리 자동경로 세션 | `apps/web/src/hooks/useDistanceAutoRoute.ts` | 구현 |
| 거리 자동경로 | 목표거리 선택(칩·슬라이더·스냅) | `apps/web/src/lib/route/distanceAutoRouteErrors.ts`, `apps/web/src/components/map/mapPopupElements.ts` | 구현 |
| 거리 자동경로 | 목표거리 안내 원(반경=D) | `apps/web/src/lib/route/distanceAutoRouteGuideRing.ts` | 구현 |
| 거리 자동경로 | 안내 원 방사 화살표 렌더 | `apps/web/src/lib/route/distanceAutoRoute.ts`, `apps/web/src/components/map/MapView.tsx` | 구현 |
| 거리 자동경로 | 서버 판정 결과(found/shortfall/offered) | `apps/web/src/hooks/useDistanceAutoRoute.ts` | 구현 |
| 거리 자동경로 | 클라이언트 후보 생성·최적 선택 | `apps/web/src/lib/route/distanceAutoRoute.ts` | 스텁(서버로 이관) |
| 거리 자동경로 | ETA 계산·인터벌 짧음 판정 | `apps/web/src/lib/route/distanceAutoRouteEta.ts` | 스텁(미사용) |

#### 3.C-3 경로 목록·출처·UI 정책

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 경로 목록 | 공용 경로 목록 모달 셸 | `apps/web/src/components/ride/RouteListModalShell.tsx` | 구현 |
| 경로 목록 | 출처 전환(내 경로/퍼블릭/입문) | `apps/web/src/components/ride/RouteListModalShell.tsx` | 구현 |
| 경로 목록 | 퍼블릭 코스 목록·검색·지역칩 | `apps/web/src/components/ride/OfficialCourseListModal.tsx` | 구현 |
| 경로 목록 | 퍼블릭 경로 상세(이름 수정) | `apps/web/src/components/ride/PublicRouteDetails.tsx` | 구현 |
| 경로 목록 | 내 경로 패널·모달 | `apps/web/src/components/ride/SavedRoutesPanel.tsx`, `apps/web/src/components/ride/SavedRoutesModal.tsx` | 구현 |
| 경로 목록 | 퍼블릭 표시명·메타 포맷 | `apps/web/src/lib/route/publicationDisplay.ts` | 구현 |
| 경로 UI 정책 | RouteDock 경로 카드(접기·핀·스왑) | `apps/web/src/components/route-dock/RouteDock.tsx` | 구현 |
| 경로 UI 정책 | RouteDock 표시·잠금 정책 | `apps/web/src/lib/route/routeDockUiPolicy.ts` | 구현 |
| 경로 UI 정책 | RouteDock 정차점 목록 구성 | `apps/web/src/components/route-dock/useRouteDockStops.ts` | 구현 |
| 경로 UI 정책 | 경로 패널 접기 토글 | `apps/web/src/components/route-dock/RouteOverviewFoldToggle.tsx` | 구현 |
| 경로 UI 정책 | 센서 칩 슬롯 정책 | `apps/web/src/lib/route/sensorChipSlot.ts` | 구현 |
| 경로 UI 정책 | 경로 기하 유틸(거리·보간·헤딩) | `apps/web/src/lib/geo/geo.ts` | 구현 |
| 경로 UI 정책 | LineString 정점 디시메이트·좌표 코덱 | `apps/web/src/lib/geo/geoDecimate.ts`, `apps/web/src/lib/geo/lineStringCoordsJson.ts` | 구현 |

#### 3.C-4 저장 경로

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 저장 경로 | Firestore 저장·목록 조회 | `apps/web/src/lib/route/repo/firestoreSavedRoutes.ts` | 구현 |
| 저장 경로 | 로컬 저장소·폴백 | `apps/web/src/lib/route/repo/savedRoutesLocal.ts` | 구현 |
| 저장 경로 | 로컬→Firestore 마이그레이션 | `apps/web/src/hooks/useSavedRoutesWorkspace.ts` | 구현 |
| 저장 경로 | 이름 정규화·길이 검증(1~40자) | `apps/web/src/lib/route/repo/firestoreSavedRoutes.ts` | 구현 |
| 저장 경로 | 중복 저장 dedupe | `apps/web/src/lib/route/repo/firestoreSavedRoutes.ts` | 구현 |
| 저장 경로 | 이름 변경·삭제 | `apps/web/src/lib/route/repo/firestoreSavedRoutes.ts` | 구현 |
| 저장 경로 | 진행률 저장(단조 max) | `apps/web/src/lib/route/savedRouteProgressPolicy.ts` | 구현 |
| 저장 경로 | 완주 promote(TTL 해제) | `apps/web/src/lib/route/repo/firestoreSavedRoutes.ts` | 구현 |
| 저장 경로 | ad-hoc 주행결과 → 내 경로 저장 | `apps/web/src/lib/route/adhocSaveAsUserRoutePolicy.ts` | 구현 |
| 저장 경로 | 저장 경로 로드·이어 달리기 오프셋 | `apps/web/src/hooks/useSavedRoutesWorkspace.ts` | 구현 |
| 저장 경로 | 저장 경로 ↔ 퍼블릭 출판 해석 | `apps/web/src/lib/route/routePublicationResolve.ts` | 구현 |
| 저장 경로 | 동일 경로 지문(시종점·거리버킷) | `apps/web/src/lib/route/routeFingerprint.ts` | 구현 |
| 저장 경로 | 저장 경로 TTL 90일·만료 정리 | `apps/web/src/lib/route/repo/firestoreSavedRoutes.ts`, `apps/web/src/lib/route/repo/savedRoutesLocal.ts` | 구현 |

#### 3.C-5 공개 경로 신청·검수·게시

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 공개 경로 | 퍼블릭 신청 생성 + 자동검수 호출 | `apps/web/src/lib/route/repo/publicRouteRequests.ts` | 구현 |
| 공개 경로 | 신청 전 자동 검수(연장·좌표수·bbox) | `apps/web/src/lib/route/publicRouteAutoReview.ts` | 구현 |
| 공개 경로 | 기존 코스 유사도 중복 차단(90%) | `apps/web/src/lib/route/publicRouteAutoReview.ts` | 구현 |
| 공개 경로 | 지문 기반 중복 신청·게시 차단 | `apps/web/src/lib/route/repo/publicRouteRequests.ts` | 구현 |
| 공개 경로 | 공개 제목 정책·문구 유효성 | `apps/web/src/lib/route/publicRouteNamingPolicy.ts`, `apps/web/src/lib/route/publicRouteContentPolicy.ts` | 구현 |
| 공개 경로 | 원격 콘텐츠 모더레이션 | `apps/web/src/lib/route/publicRouteContentPolicy.ts` | 부분(URL 미설정 시 통과) |
| 공개 경로 | 심사자 승인·거절(콘솔 안전망) | `apps/web/src/lib/route/repo/publicRouteRequests.ts` | 부분(관리자 UI 제거) |
| 공개 경로 | 심사자 권한 확인 | `apps/web/src/lib/route/repo/publicRouteRequests.ts` | 구현 |
| 공개 경로 | 신청 취소(pending 회수) | `apps/web/src/lib/route/repo/publicRouteRequests.ts` | 구현 |
| 공개 경로 | 승인 시 publication 문서 생성 | `apps/web/src/lib/route/repo/firestoreRoutePublications.ts` | 구현 |
| 공개 경로 | 체감 태그 1~3개 | `apps/web/src/lib/route/repo/publicRouteRequests.ts` | 구현 |
| 공개 경로 | 퍼블릭 이름 변경(충돌 감지) | `apps/web/src/lib/route/repo/renamePublicRoute.ts` | 구현 |
| 공개 경로 | 입문 허브 정적 코스 시드 | `apps/web/src/lib/route/basicIntroHubRouteGeometries.ts`, `apps/web/src/lib/route/repo/firestoreCourses.ts` | 구현 |
| 공개 경로 | 공개 카탈로그 TTL 캐시·dedupe | `apps/web/src/lib/route/publishedCatalogRefreshPolicy.ts` | 구현 |
| 공개 경로 | 공식 코스 로드·입문 허브 동행 | `apps/web/src/hooks/usePublicationCatalogHub.ts` | 구현 |
| 공개 경로 | 퍼블릭 등록 신청 모달 | `apps/web/src/components/PublicRouteRequestModal.tsx` | 구현 |
| 공개 경로 | 내 대기 신청 조회·등급 결합 | `apps/web/src/hooks/usePublicRouteReviewMeta.ts` | 구현 |

#### 3.C-6 Trail·Trailhead

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| Trail | Trail 인스턴스 생성·종료·공개 전환 | `apps/web/src/lib/trail/repo/firestoreTrailInstance.ts` | 구현 |
| Trail | Trail 합류 게이트(비공개=개설자만) | `apps/web/src/lib/trail/trailAccessPolicy.ts` | 부분(초대·승인 미구현) |
| Trail | Trailhead presence upsert·하트비트 | `apps/web/src/lib/trail/repo/firestoreTrail.ts` | 구현 |
| Trail | Trail 멤버 실시간 구독 | `apps/web/src/lib/trail/repo/firestoreTrail.ts` | 구현 |
| Trail | Trail 라이브 주행 행 저장·구독 | `apps/web/src/lib/trail/repo/firestoreTrailLivePublicationRides.ts` | 구현 |
| Trail | 라이브 주행 staleness·외삽 정책 | `apps/web/src/lib/trail/trailLivePolicy.ts` | 구현 |
| Trail | 공개 Trail 목록(openTrailListings) | `apps/web/src/lib/trail/repo/firestoreOpenTrailListings.ts` | 구현 |
| Trail | "지금 달리는 Trail" 목록(CG 병합) | `apps/web/src/hooks/useOpenTrails.ts`, `apps/web/src/hooks/useActiveLiveRideTrailIds.ts` | 구현 |
| Trail | Trail 표시 번호·캐시 | `apps/web/src/lib/trail/trailDisplayNumber.ts`, `apps/web/src/lib/trail/trailDisplayNumberCache.ts` | 구현 |
| Trail | Trailhead 메뉴 패널(공개/나가기) | `apps/web/src/components/trail/TrailHubPanel.tsx` | 구현 |
| Trail | 지도 우측 Trail 목록(10줄·합류) | `apps/web/src/components/trail/TrailGlanceList.tsx`, `apps/web/src/components/trail/trailGlance.ts` | 구현 |
| Trail | Trail URL 공유(`?trail=`) | `apps/web/src/lib/trail/trailUrl.ts` | 구현 |
| Trail | Trail 인스턴스 meta 조회·재사용 | `apps/web/src/hooks/useTrailInstanceMeta.ts` | 구현 |
| Trail | 중복 구독 방지 구독 허브 | `apps/web/src/lib/trail/keyedSubscriptionHub.ts`, `apps/web/src/lib/trail/repo/livePublicationRidesSubscriptionHub.ts` | 구현 |
| Trail | presence 재개 결정 정책 | `apps/web/src/lib/trail/presenceWriteResumePolicy.ts`, `apps/web/src/lib/trail/listenerVisibilityGracePolicy.ts` | 구현 |
| Trail | Trail 세션(구독·하트비트·grace) | `apps/web/src/hooks/useTrailSession.ts` | 구현 |
| Trail | Trail motion instance | `apps/web/src/lib/trail/trailMotionInstance.ts` | 구현 |
| Trail | Trail 라이브 관전 오버레이 | `apps/web/src/hooks/useTrailLivePublicationRideSpectatorOverlay.ts` | 구현 |
| Trail | Trail 요약(glance) 탭 훅 | `apps/web/src/hooks/useTrailGlanceTab.tsx` | 구현 |

#### 3.C-7 정복(Conquest) 도로망

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 정복 | 주행경로 → z20 도로셀 변환 | `apps/web/src/lib/conquest/conquestTiles.ts` | 구현 |
| 정복 | 셀·청크 ID·페이로드 | `apps/web/src/lib/conquest/conquestTiles.ts` | 구현 |
| 정복 | 서버 도로망 증분 동기(epoch/version) | `apps/web/src/lib/conquest/conquestRoadSync.ts` | 구현 |
| 정복 | 도로망 로컬 캐시 | `apps/web/src/lib/conquest/repo/conquestRoadCache.ts` | 구현 |
| 정복 | 정복 요약 구독·셀/궤적 로드 | `apps/web/src/lib/conquest/repo/firestoreConquest.ts`, `apps/web/src/hooks/useConquest.ts` | 구현 |
| 정복 | 최근 신규 도로 표시 | `apps/web/src/lib/conquest/recentNewRoadDisplay.ts`, `apps/web/src/hooks/useRecentRoadDisplay.ts` | 구현 |
| 정복 | 신규 도로 geometry 생성 | `apps/web/src/lib/conquest/conquestNewRoadGeometry.ts` | 구현 |
| 정복 | 레이어 강조(투명도·두께) | `apps/web/src/lib/conquest/conquestLayerEmphasis.ts` | 구현 |
| 정복 | 정복 개요 프레임 | `apps/web/src/lib/conquest/conquestOverviewFrame.ts` | 구현 |
| 정복 | 경로 조각 파싱 | `apps/web/src/lib/conquest/conquestPathGeometry.ts` | 구현 |

#### 3.C-8 마일스톤·표고·진행·지오코딩

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 마일스톤·표고 | ¼/½/¾/FINISH 마일스톤 생성 | `apps/web/src/lib/route/rideMilestones.ts` | 구현 |
| 마일스톤·표고 | 마일스톤 통과 판정·high-water | `apps/web/src/lib/route/rideMilestones.ts` | 구현 |
| 마일스톤·표고 | 경로 표고 조회(72샘플, Open-Meteo) | `apps/web/src/lib/route/fetchRouteElevations.ts` | 구현 |
| 마일스톤·표고 | 표고 공유 저장소(routeElevations) | `apps/web/src/services/routeElevationStore.ts` | 구현 |
| 마일스톤·표고 | 표고 로컬 캐시·서명 | `apps/web/src/lib/route/fetchRouteElevations.ts` | 구현 |
| 마일스톤·표고 | 표고 프로필 로드 + 도로형 보정 | `apps/web/src/hooks/useRouteElevationProfile.ts` | 구현 |
| 마일스톤·표고 | 표고 API 일일한도(429) 구분 | `apps/web/src/lib/route/fetchRouteElevations.ts` | 구현 |
| 진행 | 경로 진행 거리·진행률 경계 | `apps/web/src/lib/geo/routeProgressMath.ts` | 구현 |
| 진행 | 경로 분할(이어 달리기 등) | `apps/web/src/lib/route/routeProgressSplit.ts` | 구현 |
| 지오코딩 | 역지오코딩 주소 라벨 | `apps/web/src/services/mapboxReverseGeocode.ts` | 구현 |
| 지오코딩 | 행정구역 단위 지명 라벨 | `apps/web/src/services/mapboxReverseGeocode.ts` | 구현 |
| 지오코딩 | 정지오코딩 자동완성 | `apps/web/src/services/mapboxForwardGeocode.ts` | 구현 |
| 지오코딩 | 장소 상세(center·bbox) 조회 | `apps/web/src/services/mapboxForwardGeocode.ts` | 구현 |
| 지오코딩 | 메뉴 지명 검색(디바운스·중단) | `apps/web/src/components/MenuPlaceSearch.tsx` | 구현 |
| 지오코딩 | 지명 검색 플로팅 패널 | `apps/web/src/components/PlaceSearchPanel.tsx` | 구현 |
| 지오코딩 | 메뉴 패널 지명 검색 진입 | `apps/web/src/components/MenuPanel.tsx` | 구현 |
| 도로 커버리지 | OSRM 도로 하이라이트 레이어 | `apps/web/src/services/osrmRoadCoverage.ts` | 구현 |
| 도로 커버리지 | 오버레이 모드 적용·레이어 순서 | `apps/web/src/services/coverageOverlaySync.ts` | 구현 |
| 도로 커버리지 | 커버리지 모드 정의(끔/OSRM) | `apps/web/src/lib/activity/coverageOverlayMode.ts` | 구현 |
| 지역 필터 | 목록 범위 필터(세계·대륙·국가) | `apps/web/src/lib/geo/listRegionFilter.ts` | 구현 |
| 지역 필터 | 지역 칩 상태·마지막 범위 기억 | `apps/web/src/hooks/useListRegion.ts` | 구현 |
| 지역 필터 | 행정구역 이름표 로더(ISO 3166-2) | `apps/web/src/lib/geo/admin1Names.ts` | 구현 |
| 지역 필터 | Local First 출발지 기억 | `apps/web/src/lib/geo/localFirstRegion.ts` | 구현 |
| 지역 필터 | 정복 국가·행정구역 누적 조회 | `apps/web/src/hooks/useConquestRegions.ts`, `apps/web/src/hooks/useConquestAdmin1.ts` | 구현 |
| 지역 필터 | 범위별 거리 계산 | `apps/web/src/lib/conquest/conquestRegionPick.ts` | 구현 |

---

### 3.D 소셜·멀티유저·리더보드

#### 3.D-1 동행·관전자(peer motion)

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 동행·관전자 | RTDB 모션 전송 계층 | `apps/web/src/lib/peerMotion/repo/rtdbTrailMotion.ts` | 구현 |
| 동행·관전자 | 모션 single-flight·latest-wins 발행 | `apps/web/src/lib/peerMotion/motionPublishFlight.ts`, `apps/web/src/lib/peerMotion/publishFlightCore.ts` | 구현 |
| 동행·관전자 | Firestore route single-flight 발행 | `apps/web/src/lib/peerMotion/routePublishFlight.ts` | 구현 |
| 동행·관전자 | RTDB 5Hz + Firestore 패킷 병합 | `apps/web/src/lib/peerMotion/mergePackets.ts` | 구현 |
| 동행·관전자 | 서버 시계 오프셋 캐시·불확실 판정 | `apps/web/src/lib/peerMotion/repo/serverClockOffset.ts` | 구현 |
| 동행·관전자 | 공통 표시 시계(600ms 지연) | `apps/web/src/lib/peerMotion/commonDisplayClock.ts` | 구현 |
| 동행·관전자 | 보간 지연·외삽 상수 정책 | `apps/web/src/lib/peerMotion/peerSyncPolicy.ts` | 구현 |
| 동행·관전자 | peer 모션 레지스트리(패킷·보간) | `apps/web/src/lib/peerMotion/PeerMotionRegistry.ts` | 구현 |
| 동행·관전자 | presence → peer 동기화 파이프라인 | `apps/web/src/lib/peerMotion/syncFromPresence.ts` | 구현 |
| 동행·관전자 | RTDB wire 거리 양자화 | `apps/web/src/lib/peerMotion/motionWireQuantize.ts` | 구현 |
| 동행·관전자 | 동행 HUD 항목·앞/뒤 거리 저장소 | `apps/web/src/lib/peerMotion/peerHud.ts`, `apps/web/src/lib/peerMotion/companionDistanceStore.ts` | 구현 |
| 동행·관전자 | 관전자 위치 외삽(노선 위 점) | `apps/web/src/lib/peerMotion/spectatorRideExtrap.ts` | 구현 |
| 동행·관전자 | 관전자 오버레이(dot+노선)·신선도 | `apps/web/src/hooks/useTrailLivePublicationRideSpectatorOverlay.ts` | 구현 |
| 동행·관전자 | 코스 세션 멤버 presence(입장·퇴장) | `apps/web/src/lib/ride/repo/firestorePublicationSessionPresence.ts` | 구현 |
| 동행·관전자 | 동행 표시 패널 + 동기화 배선 | `apps/web/src/components/PublicationSharedPresence.tsx` | 구현 |
| 동행·관전자 | 동행 heartbeat(active/paused) | `apps/web/src/components/PublicationSharedPresence.tsx` | 구현 |
| 동행·관전자 | 세션 격리 키(Trail vs 코스) | `apps/web/src/components/PublicationSharedPresence.tsx` | 구현 |
| 동행·관전자 | RTDB 실패 시 Firestore 폴백 | `apps/web/src/components/PublicationSharedPresence.tsx` | 구현 |
| 동행·관전자 | peer 라이더 구동(레지스트리→표시) | `apps/web/src/lib/peerMotion/peerRidersDrive.ts` | 구현 |

#### 3.D-2 라이브 presence·월드 활동

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 라이브 presence | 전역 라이브 presence 구독 | `apps/web/src/lib/ride/repo/firestoreGlobalLivePresence.ts`, `apps/web/src/hooks/useGlobalLivePresence.ts` | 구현 |
| 라이브 presence | 월드 publication presence 오버레이 | `apps/web/src/hooks/useWorldPublicationPresenceOverlay.ts` | 구현 |
| 라이브 presence | presence 저빈도 폴링 + 통계 | `apps/web/src/hooks/useWorldPublicationPresenceOverlay.ts` | 구현 |
| 월드 활동 | 경로 활동 집계(라이브/히트) | `apps/web/src/lib/activity/repo/firestoreRouteActivity.ts` | 구현 |
| 월드 활동 | 배치 조회(서버 스냅샷 1회) | `apps/web/src/lib/activity/repo/firestoreRouteActivity.ts` | 구현 |
| 월드 활동 | 적응형 폴링(active/idle) | `apps/web/src/lib/activity/activityWorldPollPolicy.ts`, `apps/web/src/lib/activity/activityWorldPollConstants.ts` | 구현 |
| 월드 활동 | 폴링 재개 결정(즉시/예약) | `apps/web/src/lib/activity/activityWorldResumePolicy.ts` | 구현 |
| 월드 활동 | 줌 기반 LOD(도트↔라인 히스테리시스) | `apps/web/src/lib/activity/activityWorldLod.ts` | 구현 |
| 월드 활동 | 월드 활동 요약·HUD 한 줄 | `apps/web/src/lib/activity/repo/firestoreWorldActivity.ts` | 구현 |
| 월드 활동 | 활동 집계·지도 오버레이 훅 | `apps/web/src/hooks/useRouteActivity.ts`, `apps/web/src/hooks/useRouteActivityMapOverlay.ts` | 구현 |
| 월드 활동 | 월드 활동 투영(앵커·스타일) | `apps/web/src/lib/activity/activityWorldAnchor.ts`, `apps/web/src/lib/activity/activityWorldTraceStyle.ts` | 구현 |
| 월드 활동 | 공개 카탈로그 서버 스냅샷 읽기 | `apps/web/src/lib/firebase/catalogSnapshot.ts` | 구현 |

#### 3.D-3 소셜 상호작용

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 소셜 | 엄지척(👍) 전송·구독 | `apps/web/src/lib/ride/repo/rtdbThumbsUp.ts` | 구현 |
| 소셜 | 추월 감지 → 엄지척 후보 선정 | `apps/web/src/lib/ride/nearbyThumbs.ts`, `apps/web/src/components/ride/OvertakeThumbsUp.tsx` | 구현 |
| 소셜 | 받은 엄지척에 👍/👋 응답 | `apps/web/src/components/ride/OvertakeThumbsUp.tsx` | 구현 |
| 소셜 | 추월 방향(좌/우) 판정 | `apps/web/src/components/ride/OvertakeThumbsUp.tsx` | 구현 |
| 소셜 | 라이더 표시 이름 규칙 | `apps/web/src/lib/identity/riderName.ts` | 구현 |
| 소셜 | 다른 라이더 수 HUD 신호 | `apps/web/src/lib/ride/liveRideHudSignal.ts` | 구현 |

#### 3.D-4 리더보드

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 리더보드 | 보드(거리/개척)·기간 조회 API | `apps/web/src/services/leaderboardApi.ts` | 구현 |
| 리더보드 | 거리판/개척판 탭 전환 | `apps/web/src/components/leaderboard/LeaderboardSheet.tsx` | 구현 |
| 리더보드 | 기간 전환(주·달·전체) | `apps/web/src/components/leaderboard/LeaderboardSheet.tsx` | 구현 |
| 리더보드 | 범위(세계→대륙→국가) 선택 | `apps/web/src/components/leaderboard/leaderboardScope.ts` | 부분(대륙/국가 미지원 시 세계로 강등) |
| 리더보드 | 선택 범위 기기 기억 | `apps/web/src/components/leaderboard/leaderboardScope.ts` | 구현 |
| 리더보드 | 내 상태 3분류(순위/미순위/게스트) | `apps/web/src/services/leaderboardApi.ts` | 구현 |
| 리더보드 | 게스트 예상 순위 안내 | `apps/web/src/components/leaderboard/LeaderboardSheet.tsx` | 구현 |
| 리더보드 | 상위 10위 + 내 주변 접힘 | `apps/web/src/components/leaderboard/LeaderboardSheet.tsx` | 구현 |
| 리더보드 | 개척판 「내 길 이용」 | `apps/web/src/components/leaderboard/LeaderboardSheet.tsx` | 구현 |
| 리더보드 | 실시간 순위 계산(동점 0.1km) | `apps/web/src/components/leaderboard/leaderboardLiveRank.ts` | 구현 |
| 리더보드 | 주행 중 순위 실시간 갱신 | `apps/web/src/components/leaderboard/leaderboardLiveRank.ts` | 구현 |
| 리더보드 | 종료 후 순위 변화 한 줄 | `apps/web/src/components/leaderboard/leaderboardLiveRank.ts` | 구현 |
| 리더보드 | 1위/다음 순위까지 거리 gap | `apps/web/src/components/leaderboard/leaderboardLiveRank.ts` | 구현 |
| 리더보드 | 지도·주행 중 글랜스 패널 | `apps/web/src/components/leaderboard/LeaderboardGlance.tsx`, `apps/web/src/components/leaderboard/leaderboardGlanceSnapshot.ts` | 구현 |
| 리더보드 | 「순위·Trail」 탭 전환 | `apps/web/src/components/leaderboard/LeaderboardGlance.tsx` | 구현 |
| 리더보드 | 센서 무주행 시 순위 제외 문구 | `apps/web/src/components/leaderboard/LeaderboardGlance.tsx` | 구현 |
| 리더보드 | 게스트 → 회원등록 유도 | `apps/web/src/components/leaderboard/LeaderboardGlance.tsx` | 구현 |
| 리더보드 | 「같이 달리기」 합류 버튼 | `apps/web/src/components/leaderboard/LeaderboardSheet.tsx` | 부분(앱 배선 필요) |
| 리더보드 | 5분 주기 자동 갱신 + 가림 시 정지 | `apps/web/src/hooks/useLeaderboardGlance.ts` | 구현 |
| 리더보드 | 주행 시작 시점 스냅샷 고정 | `apps/web/src/hooks/useLeaderboardGlance.ts` | 구현 |
| 리더보드 | 글랜스 패널 열림 상태 저장 | `apps/web/src/hooks/useLeaderboardGlance.ts` | 구현 |
| 리더보드 | 달리는 라이더 라이브 점 | `apps/web/src/components/leaderboard/LeaderboardGlance.tsx` | 구현 |

---

### 3.E 계정·인증·경제

#### 3.E-1 앱 인증·게이트

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 앱 인증 | 인트로 시작 화면(게스트·로그인) | `apps/web/src/components/auth/AppIntroScreen.tsx` | 구현 |
| 앱 인증 | 인증 게이트 카드(Google) | `apps/web/src/components/auth/AuthGateCard.tsx` | 구현 |
| 앱 인증 | 인증 세션 게이트 | `apps/web/src/components/auth/AuthSessionGate.tsx` | 구현 |
| 앱 인증 | 인증 만료 알림 | `apps/web/src/components/auth/AuthExpiryNotice.tsx` | 구현 |
| 앱 인증 | 게스트 진입 카드 | `apps/web/src/components/auth/GuestEntryCard.tsx` | 구현 |
| 앱 인증 | 가입 닉네임 카드(체중·강도 입력) | `apps/web/src/components/auth/SignUpNicknameCard.tsx` | 구현 |
| 앱 인증 | 대표 국가 선택·확인 | `apps/web/src/components/auth/HomeCountrySelect.tsx`, `apps/web/src/components/auth/HomeCountryConfirmCard.tsx` | 구현 |
| 앱 인증 | 진입 위치 선택 다이얼로그 | `apps/web/src/components/auth/EntryLocationDialog.tsx` | 구현 |
| 앱 인증 | 인증 상태 훅(익명/Google/재시도) | `apps/web/src/hooks/useAppAuth.ts` | 구현 |
| 앱 인증 | Firebase 앱·Auth 초기화 | `apps/web/src/lib/firebase/app.ts` | 구현 |
| 앱 인증 | 인증 지속성 계약(browserLocal) | `apps/web/src/lib/firebase/authPersistence.ts` | 구현 |
| 앱 인증 | Functions 에뮬레이터 URL 결정 | `apps/web/src/lib/firebase/functionsEmulatorUrl.ts` | 구현 |
| 앱 인증 | 인증 복원 검증·만료 분류 | `apps/web/src/lib/identity/authRestore.ts` | 구현 |
| 앱 인증 | 인증 게이트 정책 | `apps/web/src/lib/identity/authGatePolicy.ts` | 구현 |
| 앱 인증 | Firebase 팝업 로그인 | `apps/web/src/lib/identity/firebaseAuthPopup.ts` | 구현 |
| 앱 인증 | Functions HTTP JSON 호출부 | `apps/web/src/lib/identity/functionsHttpJson.ts` | 구현 |

#### 3.E-2 게스트·닉네임·국가

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 게스트 | 게스트 시작 결정(재사용/생성/보류) | `apps/web/src/lib/identity/guestResume.ts` | 구현 |
| 게스트 | 게스트→Google 연동 오케스트레이션 | `apps/web/src/lib/identity/guestGoogleLink.ts` | 구현 |
| 게스트 | 게스트 계정 초기화(로컬+IDB) | `apps/web/src/lib/identity/guestAccountReset.ts` | 구현 |
| 게스트 | 게스트 활동 주기(5분) | `apps/web/src/lib/identity/guestActivity.ts` | 구현 |
| 게스트 | 게스트 라이프사이클 API 호출부 | `apps/web/src/lib/identity/repo/guestLifecycleApi.ts` | 구현 |
| 게스트 | 마지막 검증 게스트 기억 | `apps/web/src/lib/identity/lastVerifiedGuest.ts` | 구현 |
| 게스트 | 게스트 네임태그 | `apps/web/src/lib/identity/guestNametag.ts` | 구현 |
| 닉네임 | 닉네임 규칙·30일 쿨다운 | `apps/web/src/lib/identity/nickname.ts` | 구현 |
| 닉네임 | 닉네임 선점·변경 transaction | `apps/web/src/lib/identity/repo/firestoreUser.ts` | 구현 |
| 닉네임 | 닉네임 변경 정책 | `apps/web/src/lib/identity/nickname.ts` | 구현 |
| 국가 | 대표 국가 추정·변경 쿨다운 | `apps/web/src/lib/identity/homeCountry.ts` | 구현 |
| 국가 | 국가/구역 목록 데이터 | `apps/web/src/lib/identity/homeCountryZones.ts` | 구현 |
| 사용자 | 사용자 문서 저장(merge) | `apps/web/src/lib/identity/repo/firestoreUser.ts` | 구현 |
| 사용자 | uid 로컬 캐시 | `apps/web/src/lib/identity/uidLocalCache.ts` | 구현 |
| 사용자 | 앱 세션 키·시작 화면 알림 | `apps/web/src/lib/storage/appSessionKeys.ts` | 구현 |
| 사용자 | 클라이언트 데이터 지속 정책 | `apps/web/src/lib/storage/clientPersistencePolicy.ts` | 구현 |
| 사용자 | 스토리지 구독 진입점 | `apps/web/src/lib/storage/storageEntrySubscription.ts` | 구현 |
| 사용자 | 제품 용어(Trailhead/Trail) | `apps/web/src/lib/terms/productTerms.ts` | 구현 |
| 사용자 | 입문 위치(현재 위치/기본값) | `apps/web/src/hooks/useEntryLocation.ts`, `apps/web/src/lib/geo/entryLocation.ts` | 구현 |

#### 3.E-3 프로필·계정

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 프로필 | 프로필 편집 시트 | `apps/web/src/components/ProfileEditSheet.tsx` | 구현 |
| 프로필 | 사용자 정보 시트(통계·기록·플랜) | `apps/web/src/components/UserInfoSheet.tsx` | 구현 |
| 프로필 | 닉네임 변경 + 쿨다운 잠금 | `apps/web/src/components/ProfileEditSheet.tsx` | 구현 |
| 프로필 | 대표 국가 지정·변경 잠금 | `apps/web/src/components/ProfileEditSheet.tsx` | 구현 |
| 프로필 | 체중·강도(칼로리 기준) | `apps/web/src/components/ProfileEditSheet.tsx` | 구현 |
| 프로필 | 기간별 주행 통계(오늘/주/월/연) | `apps/web/src/components/UserInfoSheet.tsx` | 구현 |
| 프로필 | 최근 주행 세션(서버·로컬 병합) | `apps/web/src/hooks/useRecentRideSessions.ts` | 구현 |
| 계정 | 계정 탈퇴(확인 문구→서버→정리) | `apps/web/src/lib/account/accountDeletion.ts` | 구현 |
| 계정 | 탈퇴 직전 Google 재인증 | `apps/web/src/lib/account/repo/accountDeletionApi.ts` | 구현 |
| 계정 | 게스트는 로그아웃 숨기고 회원등록만 제공 | `apps/web/src/components/UserInfoSheet.tsx` | 구현 |
| 계정 | Functions 오류 메시지 변환 | `apps/web/src/lib/account/functionsErrorMessage.ts` | 구현 |
| 칼로리 | 칼로리 프로필 서버 동기화 | `apps/web/src/lib/ride/calorieProfileSync.ts`, `apps/web/src/hooks/useCalorieProfile.ts` | 구현 |
| 칼로리 | 칼로리 프로필 로컬/클라우드 저장소 | `apps/web/src/lib/ride/repo/calorieProfileLocal.ts`, `apps/web/src/lib/ride/repo/calorieProfileCloud.ts` | 구현 |
| 칼로리 | 칼로리 추정(체중×MET×시간) | `apps/web/src/lib/ride/caloriesEstimate.ts` | 구현 |
| 칼로리 | 인터벌 칼로리 보정 | `apps/web/src/lib/ride/intervalRideCalories.ts` | 구현 |

#### 3.E-4 등급·티어·쿼타

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 등급·티어 | 티어 판정(guest/free/paid/admin) | `apps/web/src/lib/account/userTier.ts`, `apps/web/src/hooks/useUserTier.ts` | 구현 |
| 등급·티어 | 사용자 문서 실시간 구독 | `apps/web/src/hooks/useUserTier.ts` | 구현 |
| 등급·티어 | 공개 경로 신청 가능 여부 | `apps/web/src/lib/account/userTier.ts` | 구현 |
| 등급·티어 | 등급별 사용량 쿼터 서버 검증 | `apps/web/src/lib/account/tierQuota.ts`, `apps/web/src/lib/account/repo/tierQuotaApi.ts` | 구현 |
| 등급·티어 | 쿼터 초과 사유 분류 | `apps/web/src/lib/account/tierQuota.ts` | 구현 |
| 등급·티어 | 미완주 슬롯 초과 안내 | `apps/web/src/components/ride/RideSummarySheet.tsx` | 부분(상위 배선 필요) |

#### 3.E-5 토큰·구독·관리자

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 토큰 | 토큰 잔액 실시간 구독 | `apps/web/src/hooks/useRouteTokenBalance.ts`, `apps/web/src/lib/account/repo/firestoreRouteToken.ts` | 구현 |
| 토큰 | 최초 로그인 온보딩 지급(1회) | `apps/web/src/lib/account/repo/firestoreRouteToken.ts` | 구현 |
| 토큰 | 지불 후 잔액 수렴 브리지 | `apps/web/src/lib/account/routeTokenSpendBridge.ts`, `apps/web/src/lib/account/routeTokenSpendState.mjs` | 구현 |
| 토큰 | 잔액 부족 판정 | `apps/web/src/lib/account/routeTokenSpendState.mjs` | 구현 |
| 토큰 | 생성 비용 설정(단일 구독) | `apps/web/src/lib/account/repo/firestoreRouteTokenEconomy.ts` | 구현 |
| 토큰 | 비용 0 = 계량 off | `apps/web/src/lib/account/routeTokenEconomyClient.ts` | 구현 |
| 토큰 | 지도 팝업 잔액·부족·지출 안내 | `apps/web/src/lib/account/mountRouteTokenPopupFeedback.ts` | 구현 |
| 토큰 | 토큰 UI 문구 | `apps/web/src/lib/account/routeTokenUiCopy.ts` | 구현 |
| 구독 | 구독 정보 조회(플랜·만료) | `apps/web/src/lib/account/repo/subscription.ts` | 구현 |
| 구독 | Stripe 결제 시작(checkout URL) | `apps/web/src/lib/account/repo/subscription.ts` | 부분(실제 과금은 서버) |
| 구독 | 구독 관리 포털 | `apps/web/src/lib/account/repo/subscription.ts` | 부분(동일) |
| 구독 | 플랜·상태 한국어 라벨 | `apps/web/src/lib/account/repo/subscription.ts` | 구현 |
| 구독 | 업그레이드·구독관리 단일 액션 | `apps/web/src/components/UserInfoSheet.tsx` | 구현 |
| 관리자 | 관리자 지표 API | `apps/web/src/services/adminDashboardApi.ts` | 부분(서버 권한 필요) |
| 관리자 | 관리자 버튼 노출 판정 | `apps/web/src/components/UserInfoSheet.tsx` | 구현 |
| 관리자 | 관리자 대시보드 시트 | `apps/web/src/components/admin/AdminDashboardSheet.tsx` | 구현 |
| 코치 | 저항값 기반 코칭(규칙 기반, LLM 없음) | `apps/web/src/services/aiCoach.ts` | 구현 |
| 코치 | 예측(구간 선행) 코칭 | `apps/web/src/services/aiCoach.ts` | 구현 |
| 코치 | 코스 브리핑·응원 문구 | `apps/web/src/services/aiCoach.ts` | 구현 |
| 코치 | 코칭 훅 연결 | `apps/web/src/hooks/useRideCoaching.ts` | 구현 |
| 코치 | 코칭 표시 문구(한국어) | `apps/web/src/lib/coach/coachingDisplayKo.ts` | 구현 |
| 코치 | 코스 표고→코칭 입력 | `apps/web/src/lib/coach/coachElevationFromRoute.ts` | 구현 |
| 코치 | 도로형 표고 코칭 | `apps/web/src/services/roadElevationCoach.ts` | 구현 |

#### 3.E-6 표현·날씨(미연결)

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 표현 | 라이브 현재 날씨 조회 | `apps/web/src/lib/weather/openMeteoWeather.ts` | 스텁(소비자 0건) |
| 표현 | WMO 코드 → 렌더 파라미터 | `apps/web/src/lib/weather/openMeteoWeather.ts` | 스텁(미사용) |

---

### 3.F 백엔드·데이터(Cloud Functions)

> 배포 함수 전체 목록의 단일 출처는 `functions/src/index.ts` 의 export(530~575행)다. 배포 상태는 [HANDOFF](ops/HANDOFF.md) 기준이며, 여기서는 "코드가 있는가"만 표기한다.

#### 3.F-1 경로지정(Mapbox Directions)

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 경로지정 | Mapbox Directions 서버 프록시 | `functions/src/index.ts` | 구현 |
| 경로지정 | 요청 본문 검증(start/end/profile/waypoints) | `functions/src/index.ts` | 구현 |
| 경로지정 | 콜드스타트 워밍(사전 기동) | `functions/src/index.ts` | 구현 |
| 경로지정 | 외부 API 실패 시 토큰 환불 | `functions/src/index.ts`, `functions/src/routeTokenCore.ts` | 구현 |
| 경로지정 | 에러 분류(게스트 차단/일시/영구 Auth) | `functions/src/guestLifecycleHttp.ts` | 구현 |
| 경로지정 | 하네스 fake Mapbox 분기 | `functions/src/harnessFakeMapbox.ts` | 테스트 |
| 경로지정 | 경로 핑거프린트(중복 판정) | `functions/src/routeFingerprintCore.ts` | 구현 |

#### 3.F-2 거리 자동경로(서버)

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 거리 자동경로 | HTTP 엔드포인트(getDistanceAutoRoute) | `functions/src/index.ts`, `functions/src/distanceAutoRouteHttp.ts` | 구현 |
| 거리 자동경로 | 요청 파싱(클릭/ready/타깃) | `functions/src/distanceAutoRouteHttp.ts` | 구현 |
| 거리 자동경로 | 실행 조립부(포트 주입) | `functions/src/distanceAutoRouteHttp.ts` | 구현 |
| 거리 자동경로 | 후보 생성(거리배율×방위오프셋) | `functions/src/distanceAutoRouteCore.ts` | 구현 |
| 거리 자동경로 | 거리 오차·초과 점수 | `functions/src/distanceAutoRouteCore.ts` | 구현 |
| 거리 자동경로 | 정확거리 판정(±5m) | `functions/src/distanceAutoRouteCore.ts` | 구현 |
| 거리 자동경로 | 목표거리 경로 절단 | `functions/src/distanceAutoRouteCore.ts` | 구현 |
| 거리 자동경로 | 기하 타당성 검증 | `functions/src/distanceAutoRouteCore.ts` | 구현 |
| 거리 자동경로 | 탐색 오케스트레이터(v5A) | `functions/src/distanceAutoRouteCore.ts` | 구현 |
| 거리 자동경로 | 외부 호출 동시성 제어 | `functions/src/distanceAutoRouteCore.ts` | 구현 |
| 거리 자동경로 | 클릭 의도 진단 | `functions/src/distanceAutoRouteCore.ts` | 구현 |
| 거리 자동경로 | Ready 폐합(왕복) 탐색 | `functions/src/distanceAutoRouteCore.ts` | 구현 |
| 거리 자동경로 | Ready 단순 편도 탐색 | `functions/src/distanceAutoRouteCore.ts` | 구현 |
| 거리 자동경로 | 자기겹침 비율 계산 | `functions/src/distanceAutoRouteCore.ts` | 구현 |
| 거리 자동경로 | 결과 캐시 저장 | `functions/src/distanceAutoRouteHttp.ts` | 구현 |

#### 3.F-3 토큰 경제·쿼타

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 토큰 | 토큰 원장 컬렉션 | `functions/src/routeTokenCore.ts` | 구현 |
| 토큰 | 경제 설정 로드(기본값+오버라이드) | `functions/src/routeTokenCore.ts` | 구현 |
| 토큰 | 최초 온보딩 지급 | `functions/src/routeTokenCore.ts`, `functions/src/routeTokenEnsureOnboarding.ts` | 구현 |
| 토큰 | 토큰 소모(transaction) | `functions/src/routeTokenCore.ts` | 구현 |
| 토큰 | 토큰 환불 | `functions/src/routeTokenCore.ts` | 구현 |
| 토큰 | 완주 보상 + 주행 트리거 | `functions/src/routeTokenCore.ts`, `functions/src/routeTokenOnRideCreated.ts` | 구현 |
| 토큰 | 하네스 전용 토큰 제어 | `functions/src/routeTokenHarnessControl.ts`, `functions/src/index.harness.ts` | 테스트 |
| 쿼타 | 유효 티어 판정·한도 | `functions/src/tierQuotaCore.ts` | 구현 |
| 쿼타 | 월별 사용량 집계(KST 월키) | `functions/src/tierQuotaCore.ts` | 구현 |
| 쿼타 | 쿼타 검증·초과 시 롤백 | `functions/src/tierQuotaCore.ts` | 구현 |
| 쿼타 | 쿼터 검사 HTTP | `functions/src/tierQuotaHttp.ts` | 구현 |
| 쿼타 | 저장경로·공개경로요청 생성 가드 | `functions/src/tierQuotaEnforcement.ts` | 구현 |
| 쿼타 | 사용자 티어 메타 병합 | `functions/src/userTierCore.ts` | 구현 |
| 쿼타 | 티어 사용량 감사 CLI | `functions/src/cliAuditTierQuota.ts` | CLI/도구 |

#### 3.F-4 구독·결제

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 구독 | 구독 상태 조회 HTTP | `functions/src/subscriptionHttp.ts` | 구현 |
| 구독 | Stripe 결제 세션 생성 | `functions/src/subscriptionHttp.ts` | 구현 |
| 구독 | 구독 관리 포털 세션 | `functions/src/subscriptionHttp.ts` | 구현 |
| 구독 | Stripe 웹훅 수신 | `functions/src/stripeWebhookHttp.ts` | 구현 |
| 구독 | 구독 상태 적용·상태 매핑 | `functions/src/subscriptionCore.ts` | 구현 |
| 구독 | 웹훅 중복 방지 | `functions/src/subscriptionCore.ts` | 구현 |
| 구독 | 만료 구독 스윕(매일 19:00 UTC) | `functions/src/subscriptionScheduled.ts` | 구현 |
| 구독 | 개발용 구독 강제 적용 | `functions/src/subscriptionDevHttp.ts` | CLI/도구(운영 노출 위험) |

#### 3.F-5 리더보드(서버)

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 리더보드 | 보드 조회 HTTP | `functions/src/leaderboard.ts` | 구현 |
| 리더보드 | 지역 스코프(world/continent/country) | `functions/src/leaderboard.ts` | 구현 |
| 리더보드 | 보드 스냅샷 계산·레이아웃·렌더 | `functions/src/leaderboardCore.ts` | 구현 |
| 리더보드 | 결과 캐시(TTL 30/60분) | `functions/src/leaderboardCore.ts` | 구현 |
| 리더보드 | 기간 기준(week/month/all) | `functions/src/leaderboardCore.ts` | 구현 |
| 리더보드 | 티어 대상자 필터 | `functions/src/leaderboardCore.ts` | 구현 |
| 리더보드 | 주행→점수 트리거 | `functions/src/leaderboardScoresOnRideWritten.ts` | 구현 |
| 리더보드 | 점수 트랜잭션 저장·회원 승격 | `functions/src/leaderboardScoresStore.ts` | 구현 |
| 리더보드 | 닉네임·발행자 라벨 조회 | `functions/src/leaderboardCore.ts` | 구현 |
| 리더보드 | 점수 백필 CLI | `functions/src/cliBackfillLeaderboardScores.ts` | CLI/도구 |

#### 3.F-6 게스트 생명주기·계정 삭제

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 게스트 | 게스트 비활성 임계(30일)·활동 기록 | `functions/src/guestLifecycleCore.ts` | 구현 |
| 게스트 | Google 연동 링크 임대·완료·취소 | `functions/src/guestLifecycleCore.ts` | 구현 |
| 게스트 | 삭제 스윕 본체·스케줄(매일 03:15 KST) | `functions/src/guestLifecycleCore.ts`, `functions/src/guestLifecycleScheduled.ts` | 구현 |
| 게스트 | 클라이언트 쓰기 차단 가드 | `functions/src/guestLifecycleGuard.ts` | 구현 |
| 게스트 | Admin 토큰 검증 게이트 | `functions/src/guestLifecycleHttp.ts` | 구현 |
| 게스트 | 활동/링크 HTTP | `functions/src/guestLifecycleHttp.ts` | 구현 |
| 게스트 | Admin 어댑터(Store/Auth/RTDB) | `functions/src/guestLifecycleAdmin.ts` | 구현 |
| 게스트 | 게스트 런 보존(90일)·정리 | `functions/src/guestLifecycleAdmin.ts` | 구현 |
| 게스트 | 게스트 완전 삭제(Auth+Firestore) | `functions/src/purgeGuestUsersCore.ts` | CLI/도구 |
| 계정 삭제 | 계정 삭제 HTTP·게스트 초기화 HTTP | `functions/src/accountDeletionHttp.ts` | 구현 |
| 계정 삭제 | 재인증 freshness(5분)·확인 문구 | `functions/src/accountDeletionCore.ts` | 구현 |
| 계정 삭제 | 발행물 익명화·닉네임 반납 | `functions/src/accountDeletionCore.ts` | 구현 |
| 계정 삭제 | 서브컬렉션·RTDB 경로 정리·삭제 실행 | `functions/src/accountDeletionCore.ts` | 구현 |

#### 3.F-7 컨퀘스트(정복) 서버

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 컨퀘스트 | 주행→컨퀘스트 트리거 | `functions/src/conquestOnRideCreated.ts` | 구현 |
| 컨퀘스트 | 클레임 영역 투영·transaction 적용 | `functions/src/conquestOnRideCreated.ts` | 구현 |
| 컨퀘스트 | 신규도로 지역 집계·수 한도 계획 | `functions/src/conquestRegion.ts` | 구현 |
| 컨퀘스트 | 출발점 주변 클레임 읽기 | `functions/src/conquestClaimRead.ts` | 구현 |
| 컨퀘스트 | 셀/타일 ID 산출(z20/z12) | `functions/src/geoTiles.ts` | 구현 |
| 컨퀘스트 | 지역 백필 CLI | `functions/src/cliBackfillConquestRegions.ts` | CLI/도구 |

#### 3.F-8 퍼블리케이션·활동 집계

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 퍼블리케이션 | 발행→목록 투영 트리거 | `functions/src/publicationListingProjection.ts` | 구현 |
| 퍼블리케이션 | 목록 문서 빌드·upsert/제거 | `functions/src/publicationListingCore.ts`, `functions/src/publicationListingStore.ts` | 구현 |
| 퍼블리케이션 | 공개 카탈로그 스냅샷(6시간·80행) | `functions/src/publicCatalogSnapshot.ts` | 구현 |
| 퍼블리케이션 | 공개 트레일 목록 트리거 5종 | `functions/src/openTrailListingProjection.ts` | 구현 |
| 퍼블리케이션 | 트레일 목록 재계산·만료 정리 | `functions/src/openTrailListingCore.ts`, `functions/src/openTrailListingsSweep.ts` | 구현 |
| 활동 집계 | 주행→활동 트리거 | `functions/src/routeActivityOnRideCreated.ts` | 구현 |
| 활동 집계 | 라이브 발행 주행 집계 | `functions/src/routeActivityOnLivePublicationRideWritten.ts` | 구현 |
| 활동 집계 | 코스 라이브 세션·진행률 펄스 | `functions/src/routeActivityAggregateCore.ts` | 구현 |
| 활동 집계 | 월드 하이라이트 갱신 | `functions/src/routeActivityAggregateCore.ts` | 구현 |
| 활동 집계 | 스냅샷 미러 트리거·일일 재구축 | `functions/src/routeActivitySnapshot.ts` | 구현 |
| 활동 집계 | 24시간 주기·주간 히트 조정 | `functions/src/routeActivityScheduledReconcile.ts`, `functions/src/routeActivityHeatReconcile.ts` | 구현 |
| 공개 경로 검수 | 자동검수 HTTP | `functions/src/autoReviewPublicRouteRequest.ts` | 구현 |
| 공개 경로 검수 | 길이·좌표수·밀도·BBox 검증 | `functions/src/publicRouteAutoReviewCore.ts` | 구현 |
| 공개 경로 검수 | 제목·요약 구조·URL 개수 | `functions/src/publicRouteAutoReviewCore.ts` | 구현 |
| 공개 경로 검수 | 금지어·개인정보 탐지 | `functions/src/publicRouteBadWords.ts` | 구현 |
| 공개 경로 검수 | 경험태그 값 검증 | `functions/src/publicRouteAutoReviewCore.ts` | 구현 |
| 공개 경로 검수 | 미주행 발행 상한(무료 3/유료 5) | `functions/src/publicRouteAutoReviewCore.ts` | 구현 |

#### 3.F-9 지오·백필·관리자

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 지오 | 좌표→구역 해석(continent/country/admin1) | `functions/src/geoRegion/geoRegionCore.ts` | 구현 |
| 지오 | 폴리곤 포함 판정 | `functions/src/geoRegion/geoRegionCore.ts` | 구현 |
| 지오 | 구역 데이터셋 로드(gzip) | `functions/src/geoRegion/geoRegionData.ts`, `functions/geo-data/v1` | 구현 |
| 지오 | 지오 데이터 빌드 스크립트 | `functions/scripts/geo-region/build-geo-data.mjs` | CLI/도구 |
| 지오 | 주행 지역별 거리 배분·반영 | `functions/src/rideRegionDistances.ts`, `functions/src/mileageOnRideCreated.ts` | 구현 |
| 백필·CLI | CLI 도구 34종(감사·백필·이관·정리) | `functions/src/cli*.ts` | CLI/도구 |
| 백필·CLI | 루트 `admin:*` npm 스크립트 | `package.json` | CLI/도구 |
| 백필·CLI | 발행 백필 HTTP | `functions/src/backfillRoutePublications.ts` | CLI/도구 |
| 백필·CLI | 마지막 완주시각 백필 HTTP | `functions/src/backfillRouteActivityLastCompletedRideAt.ts` | CLI/도구 |
| 백필·CLI | 발행목록 백필 CLI | `functions/src/cliBackfillPublicationListings.ts` | CLI/도구 |
| 관리자 | 관리자 대시보드 HTTP·베어러 토큰 | `functions/src/adminDashboard.ts` | 구현 |
| 관리자 | 주행 지표 집계·페이로드 조립 | `functions/src/rideMetricsCore.ts` | 구현 |
| 관리자 | 저장경로 공개 승격 | `functions/src/adminPromoteSavedRoute.ts` | 구현 |
| 관리자 | 공개경로 이름 변경 | `functions/src/renamePublicRoute.ts` | 구현 |
| 관리자 | 활성주행 조회 HTTP | `functions/src/activeRide.ts` | 구현 |

---

### 3.G 데이터 규칙·검증·인프라

#### 3.G-1 Firestore 규칙·인덱스

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| Firestore 규칙 | 전체 보안 규칙(34개 match 블록) | `firestore.rules` | 구현 |
| Firestore 규칙 | 게스트 만료 쓰기 차단 | `firestore.rules` | 구현 |
| Firestore 규칙 | 닉네임 예약·변경 쿨다운 | `firestore.rules` | 구현 |
| Firestore 규칙 | 공개경로 요청·검수자 규칙 | `firestore.rules` | 구현 |
| Firestore 규칙 | 복합 인덱스 29개 | `firestore.indexes.json` | 구현 |

#### 3.G-2 RTDB 규칙·배포 설정

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| RTDB 규칙 | 모션 쓰기 검증(rideId·만료) | `database.rules.json` | 구현 |
| RTDB 규칙 | 엄지척 규칙(3초 쿨다운·발신≠수신) | `database.rules.json` | 구현 |
| RTDB 규칙 | activeRides·guestLifecycle 서버 전용 | `database.rules.json` | 구현 |
| 배포 설정 | Firebase 배포(Hosting·Functions·Firestore·RTDB·에뮬레이터 포트) | `firebase.json` | 구현 |

#### 3.G-3 E2E·단위 시험

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| E2E | Playwright 스위트 121종 | `apps/web/e2e/*.spec.ts` | 테스트 |
| E2E | 격리 환경 강제(운영 Firebase 차단) | `apps/web/e2eIsolation.ts` | 테스트 |
| E2E | Playwright 설정(1워커·무재시도) | `apps/web/playwright.config.ts` | 테스트 |
| 단위 시험 | Functions 단위 시험 26종 | `functions/src/*.test.ts`, `functions/src/geoRegion/geoRegion.test.ts` | 테스트 |
| 단위 시험 | 앱 계약 시험(거버넌스·리더보드·카메라·토큰 등) | `apps/web/scripts/**/*.test.ts` | 테스트 |
| 단위 시험 | 모듈 시험(피처별) | `apps/web/scripts/ride-hierarchy`, `apps/web/scripts/ride-result`, `apps/web/scripts/rider-preserve` | 테스트 |

#### 3.G-4 하네스·감사·게이트

| 중분류 | 소분류 | 구현 파일 | 상태 |
|---|---|---|---|
| 하네스 | 진입 읽기 감사(미터·시드·테이블) | `apps/web/scripts/entry-read-audit/*` | 테스트 |
| 하네스 | 토큰경제 하네스 | `apps/web/scripts/route-token/*` | 테스트 |
| 하네스 | 라이더 보존 검증 스위트 | `apps/web/scripts/rider-preserve/*` | 테스트 |
| 하네스 | 인증 계약 시험 묶음 | `apps/web/scripts/identity/*` | 테스트 |
| 하네스 | 계정삭제 에뮬레이터 e2e·재인증 정책 | `apps/web/scripts/account-deletion/*` | 테스트 |
| 하네스 | 거리자동경로 클릭 의도 리플레이 | `apps/web/scripts/distance-auto-route/*` | 테스트 |
| 하네스 | Functions 에뮬레이터 부트스트랩·데드라인 | `apps/web/scripts/e2e/run-with-functions-emulator.mjs`, `apps/web/scripts/e2e/run-with-deadline.mjs` | 테스트 |
| 게이트 | 저장소 공용 게이트(코드 정리·의존방향·Firebase 접근자) | `scripts/check-code-tidy.mjs`, `scripts/check-dep-direction.mjs`, `scripts/check-firebase-accessors.mjs` | CLI/도구 |
| 게이트 | 핸드오프 체크 | `scripts/handoff-check.mjs` | CLI/도구 |
| 게이트 | 게스트 감사 스위프(고아·규칙) | `scripts/guest-orphan-maintenance.mjs`, `scripts/guest-*-supervisor.mjs` | CLI/도구 |
| 게이트 | 커밋·푸시 훅(린트·타입체크) | `githooks/pre-commit`, `githooks/pre-push` | CLI/도구 |

---

## 4. 스텁·미연결 목록 (정리·삭제 여부는 Chief 결정)

| 구현 파일 | 내용 | 소비처 |
|---|---|---|
| `apps/web/src/lib/weather/openMeteoWeather.ts` | Open-Meteo 현재 기상 조회 + WMO → 렌더 파라미터 | 0건(WeatherOverlay는 Phase 2에서 삭제, 문서상 "되살리기를 위해 의도적 보존") |
| `apps/web/src/lib/map/appIntroMapView.ts` | 인트로 맵 카메라 프리셋 | 0건 |
| `apps/web/src/lib/riderPrototype/riderAnthropometry.json` | 인체 측정 기준값 | 0건(`$note`가 "미확정") |
| `apps/web/src/components/ride/RideHistoryPanel.tsx` | 주행 기록 패널 | `apps/web/src/components/ride/index.ts` export만, 렌더 0건 |
| `apps/web/src/components/ride/FirstRideIntroCard.tsx` | 첫 주행 입문 카드 | `apps/web/src/components/ride/index.ts` export만, 렌더 0건 |
| `apps/web/src/lib/route/distanceAutoRoute.ts` | 클라이언트 후보 생성·최적 경로 선택 | 서버 `getDistanceAutoRoute` 로 이관되어 미사용 |
| `apps/web/src/lib/route/distanceAutoRouteEta.ts` | ETA 계산·인터벌 짧음 판정 | 0건 |
| `apps/web/src/lib/ride/liveRideHudSignal.ts` | `publishHasOtherLiveRiders`·`subscribeOtherLiveRiderCount` | 일부만 사용 |
| `apps/web/src/lib/ride/rideSessionPreview.ts` | `buildSessionPreviewPaths`·`formatNewRoadSubtitle` | 스크립트 시험만 참조 |
| `apps/web/src/lib/map/mapGlobeView.ts` | globe 투영(`setProjection("globe")` 호출 없음) | 상수만 사용, 투영은 mercator |

> 중복 정의 1건: `DISTANCE_AUTO_ROUTE_REFERENCE_CIRCLE_HINT` 가 `apps/web/src/lib/route/distanceAutoRoute.ts`와 `apps/web/src/lib/route/distanceAutoRouteErrors.ts`에 각각 있다(단일 진실 필요).

---

## 5. 이 표의 한계와 사용 주의

1. **소스 정적 확인 결과다.** 빌드·실행·e2e·실기기 확인을 포함하지 않는다. "구현"은 파일에 로직이 있고 앱 경로에 배선되어 있다는 뜻이며, 화면 동작·수치·성능이 검증되었다는 뜻이 아니다.
2. **배포 상태는 이 표에 없다.** 12-01 기준 개발 적용·미배포 항목(동행 시계 보정·퍼블릭 이름/닉네임 확대 등)과 실기기 미확인 항목은 [HANDOFF](ops/HANDOFF.md)와 각 작업 묶음 문서를 본다.
3. **실骑行 회귀는 별도 확인 대상이다.** 시작(3·2·1)→running→카메라 선택→일시정지(FPS 0)→재개→종료(idle/결과) 흐름은 핸드오프 규칙상 별도 실기기 확인이 필요하다.
4. **상태 기호 "부분"의 기준** — 로직은 있으나 (a) 앱 배선이 없거나 (b) 서버·관리자 콘솔로만 처리되거나 (c) 기본값이 다른 모드로 묶여 있는 경우.
5. **파일 경로는 조사 시점(2026-12-01) 기준**이다. 이후 리네임·이동 시 본 표는 함께 갱신해야 한다.

## 6. 조사 방법

- 소스 정적 확인: `apps/web/src`(약 500 파일), `apps/web/e2e`(121 스펙), `apps/web/scripts`, `functions/src`(약 170 파일), 저장소 루트 규칙 4종.
- 방법: 파일 열람 → export/심볼 확인 → 호출부(import) grep으로 배선·미연결 판정 → Firestore/RTDB 규칙의 match 블록과 규칙 함수 추출.
- 조사 결과는 5개 영역(주행·지도/3D·경로/트레일·소셜/리더보드·백엔드/인프라)으로 나누어 병렬 수행 후 교차 확인했다.

> 수행 agent: **MiniMax Code(mavis)** · 2026-12-01 · 코드 수정·삭제 없음(문서 신규 작성만).

# 라이더 소통 Step 5 — 계정 옆 말풍선

| 항목 | 값 |
|---|---|
| 문서 유형 | ops 실행 결과 |
| 최초 작성 | 2026-12-04 |
| 상태 | 코드 반영 및 로컬 검증 완료 |
| 독자 | chief · AI |
| 연결 문서 | [계획 v3](01-plan-v3.md) · [Step 4 결과](07-result-step4-inbox.md) · [Step 5 시안](08-step5-preview.html) |

## 구현

- Codex 직접 수행. 기존 왼쪽 메뉴의 주행 설정에서 회원이 만 16세 이상임을 확인하고 소통을 켤 수 있다. 설정이 없는 계정은 기본 꺼짐이다.
- 켜면 주행하지 않을 때만 우측 상단 계정 버튼 바로 왼쪽에 말풍선이 표시된다. 버튼을 직접 누르면 오른쪽 위에 플로팅 창이 뜬다. 지도 쪽을 클릭하거나 Escape로 닫을 수 있다. 전역 배지나 새 소통 안내를 주행 화면에 추가하지 않는다.
- 창에서 알림함, 연결된 라이더, 최근 같이 달린 라이더를 확인한다. 연결 요청·수락, 선택한 공개 코스 초대, 응원, 차단·신고는 이 창에서 시작한다. 같이 달린 목록은 최대 최근 4개 증빙에서 후보를 골라 보여 주고, 실제 발신 시 서버가 5분·30일 자격을 다시 확인한다.
- 소통을 끄면 버튼이 사라지고 알림함을 비운다. 서버는 발신·수신 양쪽의 명시 동의를 확인하며 꺼 둔 계정과 연결 요청·초대·응원·알림 전달을 주고받을 수 없게 한다. 다시 켜도 이전 대기 요청·초대와 알림을 자동으로 되살리지 않는다. 주행 증빙용 별도 상태 신호도 동의한 회원만 보낸다.
- 앱은 기존 왼쪽 메뉴의 톱니바퀴를 사용한다. 시안에서도 같은 위치를 눌러 볼 수 있도록 사용자 제공 화면 캡처를 사용했다.

## 변경 위치

- `C:\20.HDev\boxcycle\apps\web\src\components\social\` · 플로팅 창과 설정 표시
- `C:\20.HDev\boxcycle\apps\web\src\App.tsx`, `C:\20.HDev\boxcycle\apps\web\src\components\maphud\MapHud.tsx`, `C:\20.HDev\boxcycle\apps\web\src\components\ride\RideSettingsSheet.tsx` · 기존 조립부 연결
- `C:\20.HDev\boxcycle\apps\web\src\lib\social\`, `C:\20.HDev\boxcycle\apps\web\src\hooks\useSocialConsent.ts` · 문구, 모델과 앱 동의 상태
- `C:\20.HDev\boxcycle\functions\src\social\`, `C:\20.HDev\boxcycle\functions\src\activeRide.ts`, `C:\20.HDev\boxcycle\firestore.indexes.json` · 양쪽 동의, 증빙, 맞춤 조회와 색인
- `C:\20.HDev\boxcycle\apps\web\e2e\rider-social-launcher.spec.ts`, `C:\20.HDev\boxcycle\functions\scripts\social.emulator.mjs` · UI 및 서버 검증

## 확인 방법

현재 PC에서 별도 준비 없이 [정적 시안](08-step5-preview.html)을 열 수 있다. 실제 동작은 로컬 에뮬레이터에 회원을 만들고 앱에서 켜기·열기·끄기·재접속까지 확인하는 아래 시험으로 재현한다. 작업 폴더는 `C:\20.HDev\boxcycle`이며, 시험이 에뮬레이터를 시작하고 종료한다.

```powershell
npm --prefix "C:\20.HDev\boxcycle" run test:social:server
npm --prefix "C:\20.HDev\boxcycle" run test:social:rules
npm --prefix "C:\20.HDev\boxcycle" run test:social:ui
```

## 검증과 단계

- 800×360 앱 E2E 1건 통과. 설정 켜기, 계정 왼쪽 버튼 위치, 플로팅 창 열기·닫기, 끄기 후 새로고침을 확인했다. 기존 밀집 Trail 주행 흐름 E2E 1건도 통과했다.
- 서버 에뮬레이터의 주행 증빙 3건, 소통 16건, Firestore Rules 6건, Functions 단위 시험 307건을 통과했다.
- 운영 배포와 실제 기기 확인은 별도 단계다.
- 코드와 문서는 미커밋이다.
- 완료 · Step 0~5.
- 이후 · Step 6 통합 검증·계측 → Step 7 배포.

# 라이더 소통 Step 1 — 도메인 기반 결과

| 항목 | 값 |
|---|---|
| 문서 유형 | ops 실행 결과 |
| 최초 작성 | 2026-12-03 |
| 상태 | 코드 반영 완료(2026-12-03, 로컬 작업 트리) |
| 독자 | chief · AI |
| 연결 문서 | [계획 v3 §6](01-plan-v3.md#6-개발-단계-step) · [Step 0 감사·수정안](03-result-step0-audit.md) |

## 구현

- Codex 직접 수행. 연결·Trail 초대·응원·차단·신고·소통 설정·알림함 모델을 추가했다. 고정 초대 문구 ID와 입력 허용 필드, 받을 사람만 응답할 수 있는 상태 전이, 초대 만료 경계를 검증한다. 문구 ID는 3개이며 화면의 문장은 Step 5에서 결정한다.
- Firestore 어댑터는 연결된 라이더와 알림함을 20건 단위로 조회하고, 본인 설정과 미읽음 수를 단발 조회한다. 초대 원본은 Publication 권한을 서버에서 재검사할 수 있도록 서버 경로 전용으로 둔다. 연결 목록의 복합 색인을 추가했다.
- Firestore Rules는 회원 당사자의 연결 조회, 회원 본인의 설정·알림함 조회를 허용한다. Guest에게는 기존 공개 정보가 제공된다. 소통 쓰기와 서버 원본 조회는 서버에서만 가능하다. 기존 도메인의 social 의존 방향은 금지하고 게이트 기준은 위반 0, 순환 0을 유지했다.

| 경로 | 변경 |
|---|---|
| `C:\20.HDev\boxcycle\apps\web\src\lib\social\socialModel.ts`, `C:\20.HDev\boxcycle\apps\web\src\lib\social\socialPolicy.ts` | 모델, 초대 입력 및 응답·만료 규칙 |
| `C:\20.HDev\boxcycle\apps\web\src\lib\social\repo\firestoreSocial.ts` | 단발 조회·커서 페이지 어댑터 |
| `C:\20.HDev\boxcycle\firestore.rules`, `C:\20.HDev\boxcycle\firestore.indexes.json` | 읽기 권한·쓰기 차단·연결 목록 색인 |
| `C:\20.HDev\boxcycle\apps\web\dep-layers.json`, `C:\20.HDev\boxcycle\apps\web\dep-layers.baseline.json` | 도메인, 저장소 등록 및 기준 지문 |
| `C:\20.HDev\boxcycle\apps\web\scripts\social\social.unit.mjs`, `C:\20.HDev\boxcycle\apps\web\scripts\social\social.rules.mjs`, `C:\20.HDev\boxcycle\package.json` | 단위·권한 시험과 실행 명령 |
| `C:\20.HDev\boxcycle\document\260707-RTW-결정-로그.md`, 이 묶음 README·결과서·`C:\20.HDev\boxcycle\document\ops\HANDOFF.md` | 승인과 검증·다음 단계 기록 |

## 재현과 검증

실행 폴더는 `C:\20.HDev\boxcycle`이다. 현재 PC에서 별도 준비 없이 실행했다. 다른 PC에서는 Node 24, 프로젝트 npm 의존성, Firebase CLI와 Java 21이 필요하다. Rules 명령이 Auth·Firestore 에뮬레이터를 시작하고 종료한다. 같은 PC에서 다른 작업이 9099/8080 포트를 쓰는 경우 해당 작업이 끝난 뒤 실행한다. Step 1 확인은 아래 명령으로 하며 앱 접속과 새로고침은 필요 없다.

```powershell
npm --prefix "C:\20.HDev\boxcycle" run test:social
npm --prefix "C:\20.HDev\boxcycle" run test:social:rules
node "C:\20.HDev\boxcycle\scripts\check-dep-direction.mjs" --check
node "C:\20.HDev\boxcycle\node_modules\typescript\bin\tsc" -p "C:\20.HDev\boxcycle\apps\web\tsconfig.app.json" --noEmit
```

- 단위 6/6, 격리 Auth·Firestore Rules 5/5, 구조 게이트 위반·순환 0, 웹 타입 검사와 변경 파일 ESLint 통과. Rules 시험은 비인증·Guest·제3자 거부, Guest 공개 프로필 읽기, 당사자 조회, 페이지 경계, 소통 상태 변조 차단을 확인한다.
- 운영 Firebase 적용, 운영 복합 색인 생성 여부, 실기기와 브라우저 E2E는 미검증이다. 이 단계에서는 화면과 서버 발신 함수가 연결되지 않아 사용자 클릭 시험이 없다. Firestore 에뮬레이터는 운영 색인 필수 여부를 검증하지 않는다.
- 커밋 상태는 미커밋. 푸시와 배포는 하지 않았다.

## 진행 단계와 남은 단계

- 완료 · Step 0 감사, Step 1 도메인 기반.
- 다음 승인 대기 · Step 2 연결 자격·차단·신고. 서버 증빙의 시간·Trail 세대·Guest 판정과 트랜잭션을 구현하고 별도 검증한다.
- 이후 · Step 3 초대·응원, Step 4 알림함, Step 5 화면, Step 6 통합 시험·계측, Step 7 배포.

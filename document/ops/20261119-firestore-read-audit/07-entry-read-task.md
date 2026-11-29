# 07 — 접속 시 read 봉우리: 경로별 실측 + 중복 조회 제거 지시

- 2026-11-30 · Supervisor **Claude Code** / 구현 **MiniMax Code**. 결과는 같은 폴더 `08-entry-read-result.md`에 한국어로 쓴다.
- 근거: `06-entry-spikes.md`(Codex 11-29 코드 조사). Chief 관찰: Firebase 콘솔 60분 그래프의 봉우리 4개 = 라이더 4명이 각자 앱에 접속한 순간. 접속할 때마다 read가 크게 튄다.
- 금지: 커밋·푸시·배포, 운영 Firebase 접속·쓰기(측정은 **에뮬레이터만**), 서버 종료(5000·3000·3001), `git restore/checkout --/clean/stash`·worktree, 타인 미커밋 변경 되돌리기(`MapView.tsx`·`riderPassingMotion.ts`·`riderDenseFormation.ts`·dense 시험·document 다수가 미커밋 상태다. 건드리지 않는다), UI·화면 구성 변경, Firestore Rules·데이터 구조·Functions 변경, 기존 시험 기준 완화.

## A. 먼저 실측 (코드 수정 전)

1. 격리 에뮬레이터(기존 e2e 배선: `apps/web/scripts/e2e/run-with-functions-emulator.mjs`, playwright는 반드시 `npx playwright` — 이 PC에서 맨 `playwright`는 Python 판이라 `unknown command 'test'`)에서 앱 첫 접속 후 60초 동안 Firestore 읽기를 **경로별로** 센다. 방법은 자율: 예) 테스트 전용 계측(getDocs/getDoc/onSnapshot 래핑 후 반환 문서 수 합산, `fromCache` 구분), 또는 에뮬레이터 요청 로그. DEV `window.__rtwReadSubs()`는 일부 구독 현황용이며 과금 장부가 아님에 유의.
2. 조건 4가지를 분리: ① Guest 새 브라우저 첫 접속 ② 같은 브라우저 새로고침 재접속 ③ 기록 있는 로그인 사용자(에뮬레이터 시드: 최근 주행·저장 경로 각 수십 건, 도로망 데이터) 새 브라우저 첫 접속 ④ ③의 재접속.
3. 표로 기록: 경로(06의 표 이름 사용: 최근 주행/저장 경로/TTL 백필/공개 코스/코스 활동/내 도로망/동행·Trail 구독/기타) × 조건별 요청 수·반환 문서 수. **같은 경로가 한 접속에서 두 번 이상 서버 조회되는지**(user 객체·trailId·profile 변경에 따른 effect 재실행, StrictMode는 DEV 전용이라 따로 표기)를 반드시 표시.
4. 측정 도구는 `apps/web/scripts/` 또는 `apps/web/e2e/` 아래 새 파일로 두고 재실행 명령을 결과에 적는다. 출력물은 scratch/임시 폴더나 `.out/`(링크 주의 — 폴더 삭제 금지)로, 커밋된 `document/` 증거를 덮지 않는다.

## B. 중복 조회 제거 (06 절감순서 1번만)

- 같은 uid·같은 조건으로 한 접속 중 서버를 두 번 이상 읽는 경로를 한 번으로 줄인다. 예: 최근 주행·저장 경로 effect가 user **객체**/trailId/profile 변화로 재실행되는 것 → uid 기준 identity + in-flight 공유. 공개 코스·코스 활동의 겹친 요청 공유.
- 보존: 로그인/로그아웃/계정 전환·주행 종료 뒤·저장/삭제 뒤의 정당한 갱신, 첫 지도 재방문 위치 결정(최근 주행 사용), 결과 화면 값. 조회를 몇 초 늦춰 봉우리만 펴는 방식 금지. 결과가 바뀌면 안 된다.
- **하지 말 것(이번 범위 밖, 결과에 제안만)**: TTL 백필(최대 500건 검사)의 흐름 분리, 개인 목록 증분 동기화, 공개 데이터 공통 캐시/CDN, Firestore SDK 영속 캐시 설정. 이것들은 A 실측 수치와 함께 「예상 절감·위험·필요한 데이터 계약」을 적어 Supervisor·Chief 판단으로 넘긴다.
- 더 큰 구조 변경이 필요하다고 판단되면 구현 전에 결과 파일에 적고 멈춘다.

## C. 검증 (순서대로, 모두 apps/web)

```powershell
Set-Location "C:\20.HDev\boxcycle\apps\web"; npx tsc -b --noEmit
Set-Location "C:\20.HDev\boxcycle\apps\web"; npx eslint <변경 파일 절대경로들>
node "C:\20.HDev\boxcycle\scripts\check-dep-direction.mjs" --check
npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:quick
npm --prefix "C:\20.HDev\boxcycle\apps\web" run build
Set-Location "C:\20.HDev\boxcycle\apps\web"; node "C:\20.HDev\boxcycle\apps\web\scripts\e2e\run-with-deadline.mjs" --limit-sec 600 -- node "C:\20.HDev\boxcycle\apps\web\scripts\e2e\run-with-functions-emulator.mjs" "npx playwright test ride-entry -g 카운트다운 --workers=1 --retries=0"
```

- 수정 후 A의 측정을 **같은 조건으로 다시** 돌려 before/after 표를 만든다.
- 바뀐 경로마다 회귀 시험(중복 요청 1회로 줄었는지, 계정 전환 시 다시 읽는지)을 추가한다. 의도적으로 중복 제거를 빼면 그 시험이 실패하는지 확인한다(원본 파일 임시 치환 금지, 주입/복사로).
- `ride-entry` e2e는 종료 후 정착 render 검사가 간헐 실패한 이력이 있다(11-30 1회 FAIL·1회 PASS). 실패하면 1회 재실행하고 두 결과 모두 기록.

## D. 결과 파일 양식 (`08-entry-read-result.md`)

실제 모델명 / 수정·추가 파일 / A 실측 표(before) / 중복 원인 / 수정 내용 / after 표 / 검증 명령·통과·실패·미실행 이유 / 범위 밖 제안(TTL 백필·증분·공통 캐시·SDK 캐시 각각 예상 절감과 위험) / 남은 문제. 모르는 것은 모른다고 쓴다. 종료 전 `git status --short`로 내 변경 외 파일이 바뀌지 않았는지 확인해 적는다.

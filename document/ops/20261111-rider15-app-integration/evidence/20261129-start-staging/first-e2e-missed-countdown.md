# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: ride-entry.spec.ts >> 실주행 진입 시퀀스 >> 출발 3초 카운트다운 뒤 running
- Location: e2e\ride-entry.spec.ts:57:3

# Error details

```
Error: expect(locator).toContainText(expected) failed

Locator: getByRole('status', { name: '출발 카운트다운' })
Expected substring: "3"
Timeout: 20000ms
Error: element(s) not found

Call log:
  - Expect "toContainText" with timeout 20000ms
  - waiting for getByRole('status', { name: '출발 카운트다운' })
    - locator resolved to <div role="status" aria-atomic="true" aria-label="출발 카운트다운" aria-live="assertive" class="ride-start-countdown">…</div>
    - unexpected value "잠시 후 출발2"
    2 × locator resolved to <div role="status" aria-atomic="true" aria-label="출발 카운트다운" aria-live="assertive" class="ride-start-countdown">…</div>
      - unexpected value "잠시 후 출발1"

```

```yaml
- region "Map"
- img "출발 (Start)"
- img "도착 (End)"
- img "내 위치"
- img "Map marker"
- status "카메라 높이(지면 기준)": 높이 1.5 m
- text: 2 m
- link "© Mapbox":
  - /url: https://www.mapbox.com/about/maps
- link "© OpenStreetMap":
  - /url: https://www.openstreetmap.org/copyright/
- link "Improve this map":
  - /url: https://apps.mapbox.com/feedback/?access_token=REDACTED
- link "Mapbox homepage":
  - /url: https://www.mapbox.com/
- region "경로 표고":
  - text: 표고
  - button "표고 접기" [expanded]
  - img "경로 표고 그래프"
  - img "현재 위치 1%"
  - img "표고 출발점"
  - img "표고 도착점"
  - text: 현재 53.6 m
- button "경로 패널 펼치기"
- group "경로 미니맵":
  - img "전체 경로와 현재 위치":
    - img
  - button "미니맵 접기" [expanded]
- button "Trail 메뉴"
- 'button "케이던스 센서: 연결 안 됨"': RPM --
- group "주행 지표":
  - text: 거리 0.00 / 0.41 km 시간 00:03 속도 5 km/h
  - status "이번 주행에서 새로 밟은 도로(이미 내 도로면 0)": 새 도로 +0.00 km
  - text: 평균 4.1 km/h
- group "서비스 기능":
  - button "사용자 정보": ⓖ PkWv
- group "주행 조작":
  - group "Quick Camera":
    - button "카메라 메뉴 · 카메라 2 · 뒤에서"
  - group "맵 제어":
    - button "맵 스타일 Standard 낮, 클릭 시 Standard 해질녘"
    - button "세계 지도 전체보기"
    - button "줌 확대"
    - button "줌 축소"
  - button "순위 열기"
  - group "주행 제어":
    - button "일시정지"
    - button "주행 종료"
- time: 26.11.29 / 15:56:52
- status: 출력을 줄이고 리듬을 찾아요.
- button "메뉴 열기"
```

# Test source

```ts
  1   | import { test, expect } from './open-meteo-stub'
  2   | import { guestStart, prepareManualRideInput } from './rideEntryHelpers'
  3   |
  4   | // 실주행 진입 시퀀스 e2e: 게스트(익명 인증) → 입문 코스 로드 → 주행 시작 → running 확정.
  5   | // 셀렉터는 scripts/ride-verify/entry-contract.mjs 와 동일한 계약을 쓴다 —
  6   | // 둘 중 하나를 바꾸면 다른 하나도 바꾼다(verify-selectors.mjs 가 계약 앵커를 지킨다).
  7   | //
  8   | // ⚠ Firebase 의존: 게스트 진입 = 실제 signInAnonymously, 코스 로드 = 실제 Firestore.
  9   | // 에뮬레이터 배선이 아직 없으므로(HARNESS.md 참고), 이 spec 은 기본 skip 이고
  10  | // RIDE_VERIFY_LIVE=1 일 때만 돈다 — 실 Firebase 프로젝트(익명 인증 허용)나
  11  | // 에뮬레이터가 준비된 환경에서만 켠다.
  12  | const LIVE = process.env.RIDE_VERIFY_LIVE === '1'
  13  |
  14  | /**
  15  |  * 입문 실도로 경로 계약 — `apps/web/src/lib/route/basicIntroHubRouteGeometries.ts` 와 같은 값.
  16  |  * 정적 검증은 `scripts/basic-routes-verify/verify-basic-routes.mjs` 가 하고,
  17  |  * 여기서는 "목록에 정확히 3개가 뜨고 각각 실제로 로드·주행 시작까지 간다"만 본다.
  18  |  */
  19  | const BASIC_INTRO_TITLES = [
  20  |   'Basic 1 · 서울 남산공원길',
  21  |   'Basic 2 · 파리 퐁뇌프',
  22  |   'Basic 3 · 뉴욕 센트럴파크',
  23  |   // 2026-09-27 추가 — 2 km. 앞의 셋이 전부 500 m 미만이라 몇 분짜리 계측이 완주해 버렸다.
  24  |   'Basic 4 · 암스테르담 폰델파크',
  25  | ]
  26  |
  27  | /**
  28  |  * 실패 리소스 로그용 URL 마스킹.
  29  |  * Mapbox 타일·Directions URL 쿼리에는 `access_token=REDACTED 이 실린다 —
  30  |  * 테스트 로그·CI 아티팩트에 토큰이 남지 않도록 쿼리스트링을 통째로 지운다.
  31  |  */
  32  | function redactUrl(url: string): string {
  33  |   const q = url.indexOf('?')
  34  |   return q === -1 ? url : `${url.slice(0, q)}?<redacted>`
  35  | }
  36  |
  37  | /** 앱 소개의 게스트 버튼 → 필요하면 콜로세움 → 인증 완료. 대기 문구는 성공이 아니다. */
  38  | async function enterAsGuest(page: import('@playwright/test').Page) {
  39  |   await page.goto('/')
  40  |   await guestStart(page)
  41  | }
  42  |
  43  | /** RouteDock 지도 핀 → 「내 경로」 창 → 출처 '입문' → 코스 모달 (10-30 Chief: 메뉴의 경로 선택 제거) */
  44  | async function openBasicCourseModal(page: import('@playwright/test').Page) {
  45  |   // Chief 11-02 v4: 경로 목록은 왼쪽 메뉴 머리줄 — 메뉴를 열고 누른다.
  46  |   await page.getByRole('button', { name: '메뉴 열기', exact: true }).click()
  47  |   await page.locator('#menu-panel').getByRole('button', { name: '내 경로 목록', exact: true }).click()
  48  |   await page.getByRole('navigation', { name: '경로 출처' }).getByRole('button', { name: '입문', exact: true }).click()
  49  |   const modal = page.getByRole('dialog').filter({ has: page.locator('#oc-modal-title') })
  50  |   await expect(modal).toBeVisible()
  51  |   return modal
  52  | }
  53  |
  54  | test.describe('실주행 진입 시퀀스', () => {
  55  |   test.skip(!LIVE, 'Firebase 준비 필요 — RIDE_VERIFY_LIVE=1 로 실행')
  56  |
  57  |   test('출발 3초 카운트다운 뒤 running', async ({ page }, testInfo) => {
  58  |     test.setTimeout(60_000) // 익명 인증·경로 준비와 실제 3초 표시를 포함한다.
  59  |     await page.setViewportSize({ width: 800, height: 360 })
  60  |     await enterAsGuest(page)
  61  |     const modal = await openBasicCourseModal(page)
  62  |     await modal.locator('button.oc-modal__item').first().click()
  63  |     const start = page.getByRole('group', { name: '주행 제어' }).getByRole('button', { name: '주행 시작' })
  64  |     await expect(start).toBeEnabled()
  65  |     await start.click()
  66  |     const countdown = page.getByRole('status', { name: '출발 카운트다운' })
> 67  |     await expect(countdown).toContainText('3', { timeout: 20_000 })
      |                             ^ Error: expect(locator).toContainText(expected) failed
  68  |     const camera = page.getByRole('group', { name: 'Quick Camera' }).locator('.camera-view-menu__trigger')
  69  |     await expect(camera.locator('.camera-view-menu__item-num')).toHaveText('2')
  70  |     const distanceLabel = page.getByLabel('주행 누적 거리', { exact: true })
  71  |     const distanceBefore = await distanceLabel.count() ? await distanceLabel.textContent() : null
  72  |     await expect(countdown).toContainText('2')
  73  |     await page.screenshot({ path: testInfo.outputPath('countdown-landscape.png') })
  74  |     await expect(countdown).toContainText('1')
  75  |     if (distanceBefore != null) await expect(page.getByLabel('주행 누적 거리', { exact: true })).toHaveText(distanceBefore)
  76  |     await expect(page.getByRole('button', { name: '일시정지' })).not.toBeVisible()
  77  |     await expect(countdown).toBeHidden()
  78  |     await expect(page.getByRole('button', { name: '주행 종료' })).toBeEnabled()
  79  |     // 시작 준비도 내부적으로는 paused다. 실제 시작→카메라UI→pause/resume을 함께 확인한다.
  80  |     await expect(camera).toBeVisible()
  81  |     await camera.click()
  82  |     const cameraMenu = page.getByRole('menu', { name: '카메라 선택' })
  83  |     await expect(cameraMenu.getByRole('group', { name: '평면 카메라 높이' })).toBeVisible()
  84  |     await expect(cameraMenu.locator('[data-camera-slot]')).toHaveCount(5)
  85  |     await cameraMenu.locator('[data-camera-slot="3"]').click()
  86  |     await expect(camera.locator('.camera-view-menu__item-num')).toHaveText('3')
  87  |     await page.getByRole('button', { name: '일시정지', exact: true }).click()
  88  |     await expect(page.getByRole('button', { name: '재개', exact: true })).toBeVisible()
  89  |     await expect(camera).toBeVisible()
  90  |     await page.screenshot({ path: testInfo.outputPath('paused-camera-ui.png') })
  91  |     await page.getByRole('button', { name: '재개', exact: true }).click()
  92  |     await expect(page.getByRole('button', { name: '일시정지', exact: true })).toBeVisible()
  93  |     await expect(camera.locator('.camera-view-menu__item-num')).toHaveText('3')
  94  |     await page.screenshot({ path: testInfo.outputPath('running-camera-ui.png') })
  95  |   })
  96  |
  97  |   test('게스트 → 주행 입력 준비 → 입문 코스 → 주행 시작 → running', async ({ page }) => {
  98  |     await enterAsGuest(page)
  99  |     await prepareManualRideInput(page)
  100 |
  101 |     // 코스 모달에서 첫 코스 로드 (제목은 런타임 카탈로그라 첫 항목을 집는다)
  102 |     // 헤더 '닫기' 버튼이 DOM 상 리스트보다 앞이라 `.first()` 로 아무 버튼이나 집으면 모달만 닫힌다 —
  103 |     // 반드시 코스 항목(.oc-modal__item) 만 겨냥한다.
  104 |     const modal = await openBasicCourseModal(page)
  105 |     await modal.locator('button.oc-modal__item').first().click()
  106 |
  107 |     // 주행 시작 (RouteDock 'Go' = aria '주행 시작')
  108 |     const start = page.getByRole('group', { name: '주행 제어' }).getByRole('button', { name: '주행 시작' })
  109 |     await expect(start).toBeVisible()
  110 |     await start.click()
  111 |
  112 |     // running 확정 — 주행 지표 그룹 + 주행 종료 버튼
  113 |     await expect(page.getByRole('group', { name: '주행 지표' })).toBeVisible()
  114 |     await expect(page.getByRole('button', { name: '주행 종료' })).toBeEnabled()
  115 |     // 2026-11-03 Chief: 주행이 시작되면 카메라 2(종전 1번 500m 대체).
  116 |     const trigger = page.getByRole('group', { name: 'Quick Camera' }).locator('.camera-view-menu__trigger')
  117 |     await expect(trigger.locator('.camera-view-menu__item-num')).toHaveText('2')
  118 |     await expect(trigger).not.toHaveAttribute('data-camera1-mode', /.+/)
  119 |   })
  120 |
  121 |   // 2026-11-03 Chief 「화면 터치 토글·5초 자동 hide 가 모두 안 된다」 — 원인: 펼친 경로 카드(11-03 줄 띠)가 숨김을 막았다.
  122 |   // 하네스 e2e 는 통과하던 결함이라 폰 가로(699×273)·터치 탭으로 실앱에서 본다.
  123 |   test.describe('실앱 버튼 숨김', () => {
  124 |     test.use({ viewport: { width: 699, height: 273 }, hasTouch: true })
  125 |     test('실앱 주행 중: 5초 뒤 버튼 숨김, 지도 탭으로 보이기↔숨기기, 경로 카드를 펼쳐도 같다', async ({ page }) => {
  126 |       test.setTimeout(120_000)
  127 |       await enterAsGuest(page)
  128 |       await prepareManualRideInput(page)
  129 |       const modal = await openBasicCourseModal(page)
  130 |       await modal.locator('button.oc-modal__item').first().click()
  131 |       await page.getByRole('group', { name: '주행 제어' }).getByRole('button', { name: '주행 시작' }).click()
  132 |       await expect(page.getByRole('button', { name: '주행 종료' })).toBeEnabled()
  133 |
  134 |       const body = page.locator('body')
  135 |       const spot = { x: 350, y: 120 } // 지도 빈 곳(캔버스)
  136 |       const hidden = () => expect(body).toHaveAttribute('data-ride-controls', 'hidden', { timeout: 8_000 })
  137 |       const shown = () => expect(body).not.toHaveAttribute('data-ride-controls', 'hidden')
  138 |       const toggles = async () => {
  139 |         await page.touchscreen.tap(spot.x, spot.y)
  140 |         await shown()
  141 |         await page.touchscreen.tap(spot.x, spot.y)
  142 |         await expect(body).toHaveAttribute('data-ride-controls', 'hidden')
  143 |       }
  144 |
  145 |       await hidden()
  146 |       await toggles()
  147 |
  148 |       // 경로 카드를 펼친 채 — 카드는 그대로, 버튼은 5초 뒤 숨고 탭으로 토글된다.
  149 |       await page.locator('.route-dock__card--handle button').first().tap()
  150 |       await expect(page.locator('.route-dock-anchor--open')).toBeVisible()
  151 |       await shown()
  152 |       await hidden()
  153 |       await expect(page.locator('.route-dock-anchor--open')).toBeVisible()
  154 |       await toggles()
  155 |     })
  156 |   })
  157 |
  158 |   // 0.5km 상한은 폐기(Chief 2026-10-07) — 긴 경로 주행 시험을 위해 입문에 2km 경로를 허용한다.
  159 |   test('입문 목록은 실도로 경로이고 거리가 표시된다', async ({ page }) => {
  160 |     await enterAsGuest(page)
  161 |     const modal = await openBasicCourseModal(page)
  162 |
  163 |     const items = modal.locator('button.oc-modal__item')
  164 |     await expect(items).toHaveCount(BASIC_INTRO_TITLES.length)
  165 |
  166 |     for (let i = 0; i < BASIC_INTRO_TITLES.length; i += 1) {
  167 |       const item = items.nth(i)
```

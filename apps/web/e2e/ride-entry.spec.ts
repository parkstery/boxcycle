import { test, expect } from './open-meteo-stub'
import { guestStart, prepareManualRideInput, setSpeedKmh } from './rideEntryHelpers'

// 실주행 진입 시퀀스 e2e: 게스트(익명 인증) → 입문 코스 로드 → 주행 시작 → running 확정.
// 셀렉터는 scripts/ride-verify/entry-contract.mjs 와 동일한 계약을 쓴다 —
// 둘 중 하나를 바꾸면 다른 하나도 바꾼다(verify-selectors.mjs 가 계약 앵커를 지킨다).
//
// ⚠ Firebase 의존: 게스트 진입 = 실제 signInAnonymously, 코스 로드 = 실제 Firestore.
// 에뮬레이터 배선이 아직 없으므로(HARNESS.md 참고), 이 spec 은 기본 skip 이고
// RIDE_VERIFY_LIVE=1 일 때만 돈다 — 실 Firebase 프로젝트(익명 인증 허용)나
// 에뮬레이터가 준비된 환경에서만 켠다.
const LIVE = process.env.RIDE_VERIFY_LIVE === '1'

/**
 * 입문 실도로 경로 계약 — `apps/web/src/lib/route/basicIntroHubRouteGeometries.ts` 와 같은 값.
 * 정적 검증은 `scripts/basic-routes-verify/verify-basic-routes.mjs` 가 하고,
 * 여기서는 "목록에 정확히 3개가 뜨고 각각 실제로 로드·주행 시작까지 간다"만 본다.
 */
const BASIC_INTRO_TITLES = [
  'Basic 1 · 서울 남산공원길',
  'Basic 2 · 파리 퐁뇌프',
  'Basic 3 · 뉴욕 센트럴파크',
  // 2026-09-27 추가 — 2 km. 앞의 셋이 전부 500 m 미만이라 몇 분짜리 계측이 완주해 버렸다.
  'Basic 4 · 암스테르담 폰델파크',
]

/**
 * 실패 리소스 로그용 URL 마스킹.
 * Mapbox 타일·Directions URL 쿼리에는 `access_token=pk.…` 이 실린다 —
 * 테스트 로그·CI 아티팩트에 토큰이 남지 않도록 쿼리스트링을 통째로 지운다.
 */
function redactUrl(url: string): string {
  const q = url.indexOf('?')
  return q === -1 ? url : `${url.slice(0, q)}?<redacted>`
}

/** 앱 소개의 게스트 버튼 → 필요하면 콜로세움 → 인증 완료. 대기 문구는 성공이 아니다. */
async function enterAsGuest(page: import('@playwright/test').Page) {
  await page.goto('/')
  await guestStart(page)
}

/** RouteDock 지도 핀 → 「내 경로」 창 → 출처 '입문' → 코스 모달 (10-30 Chief: 메뉴의 경로 선택 제거) */
async function openBasicCourseModal(page: import('@playwright/test').Page) {
  // Chief 11-02 v4: 경로 목록은 왼쪽 메뉴 머리줄 — 메뉴를 열고 누른다.
  await page.getByRole('button', { name: '메뉴 열기', exact: true }).click()
  await page.locator('#menu-panel').getByRole('button', { name: '내 경로 목록', exact: true }).click()
  await page.getByRole('navigation', { name: '경로 출처' }).getByRole('button', { name: '입문', exact: true }).click()
  const modal = page.getByRole('dialog').filter({ has: page.locator('#oc-modal-title') })
  await expect(modal).toBeVisible()
  return modal
}

test.describe('실주행 진입 시퀀스', () => {
  test.skip(!LIVE, 'Firebase 준비 필요 — RIDE_VERIFY_LIVE=1 로 실행')

  test('출발 3초 카운트다운 뒤 running', async ({ page }, testInfo) => {
    test.setTimeout(120_000) // 진입·주행 제어·종료 뒤 지도 정착/재개까지 검증한다.
    const pageErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    // LAN HTTP와 같은 조건: 이 API가 없어도 종료 기록 생성과 idle 전환이 성공해야 한다.
    await page.addInitScript(() => Object.defineProperty(Crypto.prototype, 'randomUUID', { value: undefined, configurable: true }))
    await page.setViewportSize({ width: 800, height: 360 })
    await enterAsGuest(page)
    const modal = await openBasicCourseModal(page)
    // 수동 종료 전에 짧은 Basic 1이 자동 완주하지 않도록 기존 2km Basic 4를 쓴다.
    await modal.locator('button.oc-modal__item').filter({ hasText: '암스테르담 폰델파크' }).click()
    const start = page.getByRole('group', { name: '주행 제어' }).getByRole('button', { name: '주행 시작' })
    await expect(start).toBeEnabled()
    // 느린 WebGL에서 click 응답 뒤 polling을 시작하면 첫 1초의 '3'을 놓칠 수 있다.
    // 클릭 전에 실제 DOM 변화를 기록해 3→2→1 및 준비 중 거리/버튼 상태를 검증한다.
    await page.evaluate(() => {
      const samples: { value: string; distance: string | null; pausedButton: boolean; startLocked: boolean }[] = []
      const collect = () => {
        const node = document.querySelector('[aria-label="출발 카운트다운"]')
        const value = node?.textContent?.match(/[321]/)?.[0]
        if (!value || samples.at(-1)?.value === value) return
        const start = document.querySelector<HTMLButtonElement>('.ride-control-bar button[aria-label="주행 시작"]')
        samples.push({
          value,
          distance: document.querySelector('[aria-label="주행 누적 거리"]')?.textContent ?? null,
          pausedButton: document.querySelector('button[aria-label="일시정지"]') != null,
          startLocked: !!start?.disabled && getComputedStyle(start).animationName === 'none',
        })
      }
      const observer = new MutationObserver(collect)
      observer.observe(document.body, { subtree: true, childList: true, characterData: true })
      Object.assign(window, { __rideStartSamples: samples, __stopRideStartObserver: () => observer.disconnect() })
    })
    await start.click()
    await expect(start).toBeDisabled()
    const countdown = page.getByRole('status', { name: '출발 카운트다운' })
    const readSamples = () => page.evaluate(() => (window as unknown as {
      __rideStartSamples: { value: string; distance: string | null; pausedButton: boolean; startLocked: boolean }[]
    }).__rideStartSamples)
    await expect.poll(async () => (await readSamples()).map((s) => s.value), { timeout: 20_000 }).toEqual(['3', '2', '1'])
    const camera = page.getByRole('group', { name: 'Quick Camera' }).locator('.camera-view-menu__trigger')
    await expect(camera.locator('.camera-view-menu__item-num')).toHaveText('2')
    const samples = await readSamples()
    expect(samples.every((s) => !s.pausedButton)).toBe(true)
    expect(samples.map((s) => s.startLocked)).toEqual([true, true, true])
    expect(new Set(samples.map((s) => s.distance)).size).toBe(1)
    await page.evaluate(() => (window as unknown as { __stopRideStartObserver: () => void }).__stopRideStartObserver())
    await expect(countdown).toBeHidden()
    await expect(page.getByRole('button', { name: '주행 종료' })).toBeEnabled()
    await expect(start).toBeHidden()
    // 시작 준비도 내부적으로는 paused다. 실제 시작→카메라UI→pause/resume을 함께 확인한다.
    await expect(camera).toBeVisible()
    await camera.click()
    const cameraMenu = page.getByRole('menu', { name: '카메라 선택' })
    await expect(cameraMenu.getByRole('group', { name: '평면 카메라 높이' })).toBeVisible()
    await expect(cameraMenu.locator('[data-camera-slot]')).toHaveCount(5)
    await cameraMenu.locator('[data-camera-slot="3"]').click()
    await expect(camera.locator('.camera-view-menu__item-num')).toHaveText('3')
    await page.getByRole('button', { name: '일시정지', exact: true }).click()
    await expect(page.getByRole('button', { name: '재개', exact: true })).toBeVisible()
    await expect(camera).toBeVisible()
    const renderedFrames = () => page.evaluate(async () => {
      const map = (window as Window & { __RTW_MAP__?: import('mapbox-gl').Map }).__RTW_MAP__
      if (!map) throw new Error('시험 지도 없음')
      let frames = 0
      const count = () => { frames++ }
      map.on('render', count)
      try {
        await new Promise((resolve) => window.setTimeout(resolve, 1000))
        return frames
      } finally {
        map.off('render', count)
      }
    })
    await expect.poll(renderedFrames, { timeout: 12_000 }).toBe(0)
    await page.screenshot({ path: testInfo.outputPath('paused-camera-ui.png') })
    await page.getByRole('button', { name: '재개', exact: true }).click()
    await expect(page.getByRole('button', { name: '일시정지', exact: true })).toBeVisible()
    await expect(camera.locator('.camera-view-menu__item-num')).toHaveText('3')
    await expect.poll(renderedFrames, { timeout: 12_000 }).toBeGreaterThan(0)
    await page.screenshot({ path: testInfo.outputPath('running-camera-ui.png') })
    await setSpeedKmh(page, 45)
    await expect.poll(async () => Number.parseFloat(await page.getByLabel('주행 누적 거리', { exact: true }).innerText()),
      { timeout: 25_000 }).toBeGreaterThan(0.11)
    // 주행 조작은5초 뒤 자동 숨김된다. 기존 키보드 입력으로 다시 표시한다.
    await page.keyboard.press('Shift')
    const rideEndAt = await page.evaluate(() => Math.round(performance.now()))
    await page.getByRole('button', { name: '주행 종료', exact: true }).click()
    await expect(page.getByRole('region', { name: '주행 결과', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: '일시정지', exact: true })).toBeHidden()
    await expect(page.getByRole('button', { name: '주행 종료', exact: true })).toBeHidden()
    // 결과 표시 중 기존 HUD의 종료 시점 값을 유지한다. HUD를 숨기는 계약으로 바꾸지 않는다.
    const hud = page.getByRole('group', { name: '주행 지표', exact: true })
    const endedTime = (await hud.innerText()).match(/시간\s*([\d:]+)/)?.[1]
    expect(endedTime).toBeTruthy()
    await page.waitForTimeout(1100)
    expect((await hud.innerText()).match(/시간\s*([\d:]+)/)?.[1]).toBe(endedTime)
    await page.screenshot({ path: testInfo.outputPath('ended-result-without-randomuuid.png') })
    // 새 도로 연출(12-17)이 끝난 뒤 결과 카드가 드러난다 — 지도 쉼은 그 뒤에 잰다. 주행 달력은 카드를 닫은 뒤(12-19).
    await expect(page.locator('.new-road-fx')).toHaveCount(0, { timeout: 10_000 })
    await expect(page.getByRole('region', { name: '주행 결과', exact: true })).toHaveCSS('opacity', '1', { timeout: 10_000 })
    await page.waitForTimeout(2500)
    const idleRender = await page.evaluate(async () => {
      const map = (window as Window & { __RTW_MAP__?: {
        on(event: string, callback: () => void): void;
        off(event: string, callback: () => void): void;
        panBy(offset: [number, number], options: { duration: number }): void;
      } }).__RTW_MAP__
      if (!map) throw new Error('시험 지도 없음')
      // 종료 저장 뒤 도착하는 소스 응답까지 정착시킨다. 지속 렌더가 남으면 통과하지 못한다.
      const settle = () => new Promise<void>((resolve, reject) => {
        let quiet = 0
        const sources: string[] = []
        const sourceData = (event?: { sourceId?: string }) => { if (event?.sourceId && sources.length < 20) sources.push(event.sourceId) }
        const cleanup = () => { clearTimeout(quiet); clearTimeout(deadline); map.off('render', arm); map.off('sourcedata', sourceData) }
        const arm = () => {
          clearTimeout(quiet)
          quiet = window.setTimeout(() => { cleanup(); resolve() }, 1000)
        }
        const deadline = window.setTimeout(() => { cleanup(); reject(new Error(`결과 지도 렌더가 정착하지 않음: ${JSON.stringify(sources)}`)) }, 10000)
        map.on('sourcedata', sourceData)
        map.on('render', arm)
        arm()
      })
      // 쉬는 1.5초 동안의 렌더 수와 갱신된 소스. 새 데이터가 도착해(content) 그린 것은 지속 렌더가 아니다 —
      // 주행 직후 활동 표시는 내 주행을 올리려고 잠시 더 자주 읽는다(armPostRideActivityWatch). 그때는 다시 정착시켜 잰다.
      const measureRest = async () => {
        let renders = 0
        const updates: string[] = []
        const originalUpdate = Reflect.get(map, '_update')
        if (typeof originalUpdate === 'function') Reflect.set(map, '_update', function (this: unknown, ...args: unknown[]) {
          if (updates.length < 12) updates.push(new Error().stack ?? '')
          return Reflect.apply(originalUpdate, this, args)
        })
        const restSources: string[] = []
        let contentArrived = false
        const restSource = (event?: { sourceId?: string; sourceDataType?: string }) => {
          if (event?.sourceDataType === 'content') contentArrived = true
          if (event?.sourceId && restSources.length < 20) restSources.push(`${event.sourceId}:${event.sourceDataType ?? ''}@${Math.round(performance.now())}`)
        }
        const note = () => { renders++ }
        map.on('render', note)
        map.on('sourcedata', restSource)
        try {
          await new Promise(resolve => setTimeout(resolve, 1500))
          return { renders, contentArrived, updates: [restSources.join(' '), ...updates.map((u) => u.split('\n').slice(0, 6).join(' | '))] }
        } finally {
          map.off('render', note)
          map.off('sourcedata', restSource)
          if (typeof originalUpdate === 'function') Reflect.set(map, '_update', originalUpdate)
        }
      }
      let rest = { renders: 0, contentArrived: false, updates: [] as string[] }
      const tries: string[] = []
      for (let attempt = 0; attempt < 3; attempt++) {
        await settle()
        rest = await measureRest()
        tries.push(`${rest.renders}${rest.contentArrived ? '+data' : ''}`)
        if (rest.renders === 0 || !rest.contentArrived) break
      }
      let interaction = 0
      const noteInteraction = () => { interaction++ }
      map.on('render', noteInteraction)
      map.panBy([12, 0], { duration: 0 })
      await new Promise(resolve => setTimeout(resolve, 500))
      map.off('render', noteInteraction)
      return { resting: rest.renders, interaction, updates: [`tries=${tries.join(',')}`, ...rest.updates] }
    })
    expect(idleRender.resting, JSON.stringify({ rideEndAt, updates: idleRender.updates })).toBe(0)
    expect(idleRender.interaction).toBeGreaterThan(0)
    expect(pageErrors).toEqual([])
  })

  test('게스트 → 주행 입력 준비 → 입문 코스 → 주행 시작 → running', async ({ page }) => {
    await enterAsGuest(page)
    await prepareManualRideInput(page)

    // 코스 모달에서 첫 코스 로드 (제목은 런타임 카탈로그라 첫 항목을 집는다)
    // 헤더 '닫기' 버튼이 DOM 상 리스트보다 앞이라 `.first()` 로 아무 버튼이나 집으면 모달만 닫힌다 —
    // 반드시 코스 항목(.oc-modal__item) 만 겨냥한다.
    const modal = await openBasicCourseModal(page)
    await modal.locator('button.oc-modal__item').first().click()

    // 주행 시작 (RouteDock 'Go' = aria '주행 시작')
    const start = page.getByRole('group', { name: '주행 제어' }).getByRole('button', { name: '주행 시작' })
    await expect(start).toBeVisible()
    await start.click()

    // running 확정 — 주행 지표 그룹 + 주행 종료 버튼
    await expect(page.getByRole('group', { name: '주행 지표' })).toBeVisible()
    await expect(page.getByRole('button', { name: '주행 종료' })).toBeEnabled()
    // 2026-11-03 Chief: 주행이 시작되면 카메라 2(종전 1번 500m 대체).
    const trigger = page.getByRole('group', { name: 'Quick Camera' }).locator('.camera-view-menu__trigger')
    await expect(trigger.locator('.camera-view-menu__item-num')).toHaveText('2')
    await expect(trigger).not.toHaveAttribute('data-camera1-mode', /.+/)
  })

  // 2026-11-03 Chief 「화면 터치 토글·5초 자동 hide 가 모두 안 된다」 — 원인: 펼친 경로 카드(11-03 줄 띠)가 숨김을 막았다.
  // 하네스 e2e 는 통과하던 결함이라 폰 가로(699×273)·터치 탭으로 실앱에서 본다.
  test.describe('실앱 버튼 숨김', () => {
    test.use({ viewport: { width: 699, height: 273 }, hasTouch: true })
    test('실앱 주행 중: 5초 뒤 버튼 숨김, 지도 탭으로 보이기↔숨기기, 경로 카드를 펼쳐도 같다', async ({ page }) => {
      test.setTimeout(120_000)
      await enterAsGuest(page)
      await prepareManualRideInput(page)
      const modal = await openBasicCourseModal(page)
      await modal.locator('button.oc-modal__item').first().click()
      await page.getByRole('group', { name: '주행 제어' }).getByRole('button', { name: '주행 시작' }).click()
      await expect(page.getByRole('button', { name: '주행 종료' })).toBeEnabled()

      const body = page.locator('body')
      const spot = { x: 350, y: 120 } // 지도 빈 곳(캔버스)
      const hidden = () => expect(body).toHaveAttribute('data-ride-controls', 'hidden', { timeout: 8_000 })
      const shown = () => expect(body).not.toHaveAttribute('data-ride-controls', 'hidden')
      const toggles = async () => {
        await page.touchscreen.tap(spot.x, spot.y)
        await shown()
        await page.touchscreen.tap(spot.x, spot.y)
        await expect(body).toHaveAttribute('data-ride-controls', 'hidden')
      }

      await hidden()
      await toggles()

      // 경로 카드를 펼친 채 — 카드는 그대로, 버튼은 5초 뒤 숨고 탭으로 토글된다.
      await page.locator('.route-dock__card--handle button').first().tap()
      await expect(page.locator('.route-dock-anchor--open')).toBeVisible()
      await shown()
      await hidden()
      await expect(page.locator('.route-dock-anchor--open')).toBeVisible()
      await toggles()
    })
  })

  // 0.5km 상한은 폐기(Chief 2026-10-07) — 긴 경로 주행 시험을 위해 입문에 2km 경로를 허용한다.
  test('입문 목록은 실도로 경로이고 거리가 표시된다', async ({ page }) => {
    await enterAsGuest(page)
    const modal = await openBasicCourseModal(page)

    const items = modal.locator('button.oc-modal__item')
    await expect(items).toHaveCount(BASIC_INTRO_TITLES.length)

    for (let i = 0; i < BASIC_INTRO_TITLES.length; i += 1) {
      const item = items.nth(i)
      const originalTitle = BASIC_INTRO_TITLES[i]!
      await expect(item.locator('.oc-modal__item-name')).toHaveText(originalTitle.replace(/^Basic\s+\d+\s*·\s*/i, ''))
      await expect(item.locator('.oc-modal__item-name')).toHaveAttribute('title', originalTitle)

      // 시안 07에서는 거리가 오른쪽 전용 열로 이동했다. 같은 양수 거리 계약을 확인한다.
      const sub = (await item.locator('.oc-modal__item-distance').innerText()).trim()
      const km = Number(sub.match(/([\d.]+)\s*km/)?.[1])
      expect(Number.isFinite(km), `거리 파싱 실패: ${sub}`).toBe(true)
      expect(km).toBeGreaterThan(0)
    }
  })

  // 결정 로그 2026-09-28: 입력 기본값 「센서 없음」 — 센서 시트를 열지 않아도 Go 가 열린다.
  test('센서 설정 없이도 경로를 고르면 Go 가 열린다', async ({ page }) => {
    await enterAsGuest(page)
    const modal = await openBasicCourseModal(page)
    await modal.locator('button.oc-modal__item').first().click()

    const start = page.getByRole('button', { name: '주행 시작' })
    await expect(start).toBeVisible()
    await expect(start).toBeEnabled()
  })

  // 2026-12-16 Chief: 센서 없이 주행 → 종료 → 센서 연결 → 경로 재설정 후 Go 가 꺼진 채였다.
  // 시작 버튼의 비활성 조건은 「클릭 후 3·2·1 끝까지」 하나다 — 센서가 첫 페달 신호 전이어도 열린다.
  test('센서 없이 주행·종료 뒤 센서 모드(페달 신호 전)에서도 Go 가 열리고 전체 흐름이 돈다', async ({ page }) => {
    test.setTimeout(150_000)
    await page.setViewportSize({ width: 800, height: 360 })
    await enterAsGuest(page)
    const start = page.getByRole('group', { name: '주행 제어' }).getByRole('button', { name: '주행 시작' })
    const end = page.getByRole('button', { name: '주행 종료', exact: true })
    const loadCourse = async () => {
      const modal = await openBasicCourseModal(page)
      await modal.locator('button.oc-modal__item').filter({ hasText: '암스테르담 폰델파크' }).click()
    }

    // 1) 센서 없이(기본 「센서 없음」) 주행 → 종료
    await loadCourse()
    await expect(start).toBeEnabled()
    await start.click()
    await expect(end).toBeEnabled({ timeout: 25_000 })
    await page.keyboard.press('Shift')
    await end.click()
    const summary = page.getByRole('region', { name: '주행 결과', exact: true })
    // 아주 짧은 주행은 결과 없이 바로 대기 화면으로 돌아온다 — 결과가 뜨면 닫는다.
    await expect(summary.or(start)).toBeVisible()
    if (await summary.isVisible()) {
      await summary.locator('.ride-summary__close')
        .or(summary.getByRole('button', { name: '저장 안 함', exact: true })).first().click({ timeout: 12_000 })
      await expect(summary).toBeHidden()
    }
    await expect(end).toBeHidden()

    // 2) 센서 연결 = 입력이 센서 모드로 바뀌고, 아직 페달 신호는 없다
    await page.evaluate(() => {
      const w = window as unknown as { __rtwSetRideInputMode?: (m: 'manual' | 'cadence') => void }
      if (!w.__rtwSetRideInputMode) throw new Error('__rtwSetRideInputMode 없음(DEV 전용)')
      w.__rtwSetRideInputMode('cadence')
    })

    // 3) 경로 재설정 → Go 가 열린다 → 클릭하면 3·2·1 동안만 잠긴다
    await loadCourse()
    await expect(start).toBeEnabled()
    await start.click()
    await expect(start).toBeDisabled()
    await expect(end).toBeEnabled({ timeout: 30_000 })
    await expect(page.getByRole('status', { name: '출발 카운트다운' })).toBeHidden()

    // 4) 카메라 선택 → 일시정지 → 재개 → 종료(결과)
    const camera = page.getByRole('group', { name: 'Quick Camera' }).locator('.camera-view-menu__trigger')
    await camera.click()
    await page.getByRole('menu', { name: '카메라 선택' }).locator('[data-camera-slot="3"]').click()
    await expect(camera.locator('.camera-view-menu__item-num')).toHaveText('3')
    // 페달 신호가 없으면 앞으로 가지 않는다
    expect(Number.parseFloat(await page.getByLabel('주행 누적 거리', { exact: true }).innerText())).toBe(0)
    await page.getByRole('button', { name: '일시정지', exact: true }).click()
    await page.getByRole('button', { name: '재개', exact: true }).click()
    await expect(page.getByRole('button', { name: '일시정지', exact: true })).toBeVisible()
    await page.keyboard.press('Shift')
    await end.click()
    await expect(end).toBeHidden()
    await expect(summary.or(start)).toBeVisible()
  })

  for (const [index, title] of BASIC_INTRO_TITLES.entries()) {
    test(`입문 ${index + 1} '${title}' 로드 → 주행 시작 → running`, async ({ page }) => {
      // 스크립트 예외(pageerror)와 "리소스 로드 실패가 아닌" 콘솔 오류만 회귀로 본다.
      // 에뮬레이터 환경에서는 앱과 무관한 404/401 리소스 응답이 상시 섞인다 — 대신
      // 실패한 리소스 URL 을 모아 두고, 경로 로드에 필요한 것이 아닌지 따로 확인한다.
      const pageErrors: string[] = []
      const consoleErrors: string[] = []
      const failedResources: string[] = []
      page.on('console', (msg) => {
        const text = msg.text()
        if (msg.type() !== 'error') return
        if (text.includes('Failed to load resource')) return
        consoleErrors.push(text)
      })
      page.on('pageerror', (err) => pageErrors.push(String(err)))
      page.on('response', (res) => {
        // ⚠ 쿼리스트링에 Mapbox access_token 이 실려 온다 — 로그에 절대 남기지 않는다.
        if (res.status() >= 400) failedResources.push(`${res.status()} ${redactUrl(res.url())}`)
      })

      await enterAsGuest(page)
      await prepareManualRideInput(page)
      const modal = await openBasicCourseModal(page)
      await modal.locator('button.oc-modal__item').nth(index).click()

      const start = page.getByRole('group', { name: '주행 제어' }).getByRole('button', { name: '주행 시작' })
      await expect(start).toBeVisible()
      await start.click()

      const countdown = page.getByRole('status', { name: '출발 카운트다운' })
      await expect(countdown).toContainText('3')
      await expect(countdown).toContainText('2')
      await expect(countdown).toContainText('1')
      await expect(page.getByRole('button', { name: '일시정지' })).not.toBeVisible()
      await expect(countdown).toBeHidden()
      await expect(page.getByRole('group', { name: '주행 지표' })).toBeVisible()
      await expect(page.getByRole('button', { name: '주행 종료' })).toBeEnabled()

      expect(pageErrors, `스크립트 예외: ${pageErrors.join(' | ')}`).toEqual([])
      expect(consoleErrors, `콘솔 오류: ${consoleErrors.join(' | ')}`).toEqual([])

      // 경로 자체(Directions·타일·seed)를 못 불러온 실패는 없어야 한다.
      const routeCritical = failedResources.filter((r) => /directions|routePublications/i.test(r))
      expect(routeCritical, `경로 리소스 실패: ${routeCritical.join(' | ')}`).toEqual([])
      if (failedResources.length > 0) {
        console.info(`[ride-entry] 환경성 리소스 실패(회귀 아님): ${failedResources.join(' | ')}`)
      }
    })
  }
})

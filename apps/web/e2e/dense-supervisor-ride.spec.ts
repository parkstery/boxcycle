import { test, expect } from './open-meteo-stub'
import { guestStart, setSpeedKmh } from './rideEntryHelpers'

// 실주행 진입 시퀀스 e2e: 게스트(익명 인증) → 입문 코스 로드 → 주행 시작 → running 확정.
// 셀렉터는 scripts/ride-verify/entry-contract.mjs 와 동일한 계약을 쓴다 —
// 둘 중 하나를 바꾸면 다른 하나도 바꾼다(verify-selectors.mjs 가 계약 앵커를 지킨다).
//
// ⚠ Firebase 의존: 게스트 진입 = 실제 signInAnonymously, 코스 로드 = 실제 Firestore.
// 에뮬레이터 배선이 아직 없으므로(HARNESS.md 참고), 이 spec 은 기본 skip 이고
// RIDE_VERIFY_LIVE=1 일 때만 돈다 — 실 Firebase 프로젝트(익명 인증 허용)나
// 에뮬레이터가 준비된 환경에서만 켠다.
const LIVE = process.env.RIDE_VERIFY_LIVE === '1'

/** 앱 소개의 게스트 버튼 → 필요하면 콜로세움 → 인증 완료. 대기 문구는 성공이 아니다. */
async function enterAsGuest(page: import('@playwright/test').Page) {
  await page.goto('/?fps=1')
  // 11-30 Supervisor: 800x360에서 FPS 계측 패널이 진입 버튼을 덮는다. 시험에서만 터치를 통과시킨다(표시·값 읽기는 유지, 앱 UI 불변).
  await page.addStyleTag({ content: '.fps-panel { pointer-events: none !important; }' })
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

  test('dense-supervisor-lifecycle', async ({ page }, testInfo) => {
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
      const samples: { value: string; distance: string | null; pausedButton: boolean }[] = []
      const collect = () => {
        const node = document.querySelector('[aria-label="출발 카운트다운"]')
        const value = node?.textContent?.match(/[321]/)?.[0]
        if (!value || samples.at(-1)?.value === value) return
        samples.push({ value, distance: document.querySelector('[aria-label="주행 누적 거리"]')?.textContent ?? null,
          pausedButton: document.querySelector('button[aria-label="일시정지"]') != null })
      }
      const observer = new MutationObserver(collect)
      observer.observe(document.body, { subtree: true, childList: true, characterData: true })
      Object.assign(window, { __rideStartSamples: samples, __stopRideStartObserver: () => observer.disconnect() })
    })
    await start.click()
    const countdown = page.getByRole('status', { name: '출발 카운트다운' })
    const readSamples = () => page.evaluate(() => (window as unknown as {
      __rideStartSamples: { value: string; distance: string | null; pausedButton: boolean }[]
    }).__rideStartSamples)
    await expect.poll(async () => (await readSamples()).map((s) => s.value), { timeout: 20_000 }).toEqual(['3', '2', '1'])
    const camera = page.getByRole('group', { name: 'Quick Camera' }).locator('.camera-view-menu__trigger')
    await expect(camera.locator('.camera-view-menu__item-num')).toHaveText('2')
    const samples = await readSamples()
    expect(samples.every((s) => !s.pausedButton)).toBe(true)
    expect(new Set(samples.map((s) => s.distance)).size).toBe(1)
    await page.evaluate(() => (window as unknown as { __stopRideStartObserver: () => void }).__stopRideStartObserver())
    await expect(countdown).toBeHidden()
    await expect(page.getByRole('button', { name: '주행 종료' })).toBeEnabled()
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
    await expect(page.locator(".fps-panel__value")).toHaveText("정지", { timeout: 15000 })
    await page.screenshot({ path: testInfo.outputPath("paused-fps-zero.png") })
    await page.getByRole('button', { name: '재개', exact: true }).click()
    await expect(page.getByRole('button', { name: '일시정지', exact: true })).toBeVisible()
    await expect(camera.locator('.camera-view-menu__item-num')).toHaveText('3')
    await expect.poll(async () => Number.parseFloat(await page.locator(".fps-panel__value").innerText()) || 0,
      { timeout: 15000 }).toBeGreaterThan(0)
    await page.screenshot({ path: testInfo.outputPath("running-fps-resumed.png") })
    await setSpeedKmh(page, 45)
    await expect.poll(async () => Number.parseFloat(await page.getByLabel('주행 누적 거리', { exact: true }).innerText()),
      { timeout: 25_000 }).toBeGreaterThan(0.11)
    // 주행 조작은5초 뒤 자동 숨김된다. 기존 키보드 입력으로 다시 표시한다.
    await page.keyboard.press('Shift')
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
    await page.waitForTimeout(2500)
    const idleRender = await page.evaluate(async () => {
      const map = (window as Window & { __RTW_MAP__?: {
        on(event: string, callback: () => void): void;
        off(event: string, callback: () => void): void;
        panBy(offset: [number, number], options: { duration: number }): void;
      } }).__RTW_MAP__
      if (!map) throw new Error('시험 지도 없음')
      // 종료 저장 뒤 도착하는 소스 응답까지 정착시킨다. 지속 렌더가 남으면 통과하지 못한다.
      await new Promise<void>((resolve, reject) => {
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
      let renders = 0
      const updates: string[] = []
      const originalUpdate = Reflect.get(map, '_update')
      if (typeof originalUpdate === 'function') Reflect.set(map, '_update', function (this: unknown, ...args: unknown[]) {
        if (updates.length < 12) updates.push(new Error().stack ?? '')
        return Reflect.apply(originalUpdate, this, args)
      })
      const note = () => { renders++ }
      map.on('render', note)
      try {
        await new Promise(resolve => setTimeout(resolve, 1500))
        const resting = renders
        map.panBy([12, 0], { duration: 0 })
        await new Promise(resolve => setTimeout(resolve, 500))
        return { resting, interaction: renders - resting, updates }
      } finally {
        map.off('render', note)
        if (typeof originalUpdate === 'function') Reflect.set(map, '_update', originalUpdate)
      }
    })
    expect(idleRender.resting, JSON.stringify(idleRender.updates)).toBe(0)
    expect(idleRender.interaction).toBeGreaterThan(0)
    expect(pageErrors).toEqual([])
  })

})

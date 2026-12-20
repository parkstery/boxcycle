import { expect, test, type Page } from './open-meteo-stub'
import { readGuestUid } from './readGuestUid'
import { chooseColosseumIfNeeded, closeCadenceSheet, ensureRideInputReady, guestStart, loadIntroCourse, openCadenceSheet, prepareManualRideInput, setSpeedKmh } from './rideEntryHelpers'

/**
 * Chief 2026-12-19 「시안대로 진행」 고스트(지난번의 나) — 실제 앱(짧은 코스), 시안 1Azu7o4s.
 *  1번째 주행(25 km/h) → rides 문서에 ghostKey·ghostTrack(50 m 마다 초) 저장 →
 *  2번째 주행: 느리게(10 km/h) → 분홍 칩 「늦어요 · 앞」, 지도에 「지난번」, 고도 막대·미니맵 동그라미 →
 *  일시정지 동안 고스트도 멈춤 → 빠르게(50 km/h) 앞지르면 파란 칩 「빨라요 · 뒤」, 고스트는 뒤에서 계속 그린다(12-20) →
 *  새로고침(메모리 비움) 뒤 3번째 주행은 서버 조회로 다시 고스트 → 설정 「고스트」 끄면 칩 사라짐.
 */
const FS_HOST = process.env.FIRESTORE_EMULATOR_HOST?.trim() ?? ''
const DOCS = `http://${FS_HOST}/v1/projects/boxcycle-dc2df/databases/(default)/documents`
const ADMIN = { Authorization: 'Bearer owner' }

type Value = { stringValue?: string; doubleValue?: number; integerValue?: string; arrayValue?: { values?: Value[] }; mapValue?: { fields?: Record<string, Value> } }

async function readGhostRides(uid: string, opts: { unkeyed?: boolean } = {}): Promise<{ key: string; secs: number[]; startM: number }[]> {
  const res = await fetch(`${DOCS}/rides?pageSize=300`, { headers: ADMIN })
  if (res.status !== 200) return []
  const json = (await res.json()) as { documents?: { fields?: Record<string, Value> }[] }
  return (json.documents ?? [])
    .map((d) => d.fields ?? {})
    .filter((f) => f.userId?.stringValue === uid && (opts.unkeyed ? !f.ghostKey && f.ghostTrack : f.ghostKey?.stringValue))
    .map((f) => {
      const t = f.ghostTrack?.mapValue?.fields ?? {}
      const n = (v: Value | undefined) => Number(v?.doubleValue ?? v?.integerValue ?? NaN)
      return { key: f.ghostKey?.stringValue ?? '', startM: n(t.startM), secs: (t.secs?.arrayValue?.values ?? []).map(n) }
    })
}

const chip = (page: Page) => page.getByTestId('ghost-gap-chip')
const ghostTag = (page: Page) => page.locator('.map-view__glb-nametag-host--ghost')

async function startRide(page: Page) {
  const start = page.getByRole('group', { name: '주행 제어' }).getByRole('button', { name: '주행 시작' })
  await expect(start).toBeEnabled({ timeout: 30_000 })
  await start.click()
  await expect(page.getByRole('button', { name: '주행 종료', exact: true })).toBeEnabled({ timeout: 30_000 })
}

async function rideUntilKm(page: Page, km: number) {
  await expect.poll(async () => Number.parseFloat(await page.getByLabel('주행 누적 거리', { exact: true }).innerText()),
    { timeout: 90_000 }).toBeGreaterThan(km)
}

async function endRide(page: Page) {
  await page.keyboard.press('Shift')
  await page.getByRole('button', { name: '주행 종료', exact: true }).click()
  // 아주 짧은 주행은 기록이 버려져 결과 창 없이 바로 준비 상태로 돌아온다
  const result = page.getByRole('dialog', { name: '주행 결과', exact: true })
  const close = result.getByRole('button', { name: '저장 안 함', exact: true })
    .or(result.getByRole('button', { name: '닫기', exact: true })).first()
  const start = page.getByRole('group', { name: '주행 제어' }).getByRole('button', { name: '주행 시작' })
  await expect(close.or(start).first()).toBeVisible({ timeout: 30_000 })
  if (await close.isVisible().catch(() => false)) await close.click({ timeout: 30_000 })
  const fx = page.getByTestId('ride-calendar-fx')
  if (await fx.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await fx.locator('.ride-cal__close').click({ timeout: 10_000 })
  }
  await expect(fx).toHaveCount(0)
  // 주행이 끝나면 지도에 고스트·페이서가 남지 않는다
  await expect(ghostTag(page)).toHaveCount(0, { timeout: 5_000 })
  await expect(page.locator('.map-view__glb-nametag-host--pacer')).toHaveCount(0)
}

async function ghostDistanceM(page: Page): Promise<number> {
  const text = await chip(page).locator('.hud-ghost-gap__distance').innerText()
  const n = Number.parseFloat(text.replace(/[^0-9.]/g, ''))
  return text.includes('km') ? n * 1000 : n
}

test('지난번 기록 저장 → 같은 코스에서 고스트 · 칩 · 동그라미 · 일시정지 · 앞지르기 → 새로고침 뒤 서버에서 다시', async ({ page }, testInfo) => {
  test.setTimeout(420_000)
  test.skip(!FS_HOST, 'Firestore 에뮬레이터 필요')
  await page.setViewportSize({ width: 800, height: 360 })
  await page.goto('/')
  await guestStart(page)
  await chooseColosseumIfNeeded(page, true)
  await prepareManualRideInput(page)
  await loadIntroCourse(page, { pick: 'shortest' })
  const uid = await readGuestUid(page)

  // 1) 첫 주행 — 고스트 없음, 끝나면 rides 문서에 기록
  await startRide(page)
  await setSpeedKmh(page, 25)
  await page.waitForTimeout(2_000)
  await expect(chip(page)).toHaveCount(0)
  await rideUntilKm(page, 0.35)
  await endRide(page)
  let rides: Awaited<ReturnType<typeof readGhostRides>> = []
  await expect.poll(async () => (rides = await readGhostRides(uid)).length, { timeout: 20_000 }).toBe(1)
  expect(rides[0]!.key).toMatch(/^p:/)
  expect(rides[0]!.startM).toBe(0)
  expect(rides[0]!.secs.length).toBeGreaterThanOrEqual(8)
  expect(rides[0]!.secs[0]).toBe(0)
  // 25 km/h ≈ 6.9 m/s → 50 m 에 약 7초(가속 구간 제외)
  const lap = rides[0]!.secs[6]! - rides[0]!.secs[5]!
  expect(lap).toBeGreaterThan(6)
  expect(lap).toBeLessThan(8.5)

  // 2) 두 번째 주행(같은 코스를 다시 고른다) — 느리게: 지난번이 앞에
  await loadIntroCourse(page, { pick: 'shortest' })
  await startRide(page)
  await setSpeedKmh(page, 10)
  await expect(chip(page)).toBeVisible({ timeout: 15_000 })
  await expect(chip(page)).toHaveClass(/hud-ghost-gap--behind/, { timeout: 15_000 })
  await expect(chip(page).locator('.hud-ghost-gap__text')).toHaveText(/^지난번보다 \d+초 늦어요$/)
  await expect(chip(page).locator('.hud-ghost-gap__distance')).toHaveText(/^앞 \d+ m$/)
  await expect(ghostTag(page)).toBeVisible({ timeout: 10_000 })
  await expect(ghostTag(page)).toHaveText('지난번')
  await expect(page.getByTestId('ghost-elevation-dot')).toBeVisible()
  await expect(page.getByTestId('ghost-minimap-dot')).toHaveCount(1)
  await expect.poll(() => ghostDistanceM(page), { timeout: 20_000 }).toBeGreaterThanOrEqual(25)
  const c = (await chip(page).boundingBox())!
  expect(c.height).toBeLessThanOrEqual(31)
  expect(c.y).toBeGreaterThan(30)
  expect(c.y + c.height).toBeLessThan(120)
  await page.screenshot({ path: testInfo.outputPath('ghost-ahead.png') })

  // 일시정지 — 고스트도 멈춘다
  await page.keyboard.press('Shift')
  await page.getByRole('button', { name: '일시정지', exact: true }).click()
  await expect(page.getByText('잠깐 멈췄어요')).toBeVisible({ timeout: 10_000 })
  const pausedGap = await ghostDistanceM(page)
  await page.waitForTimeout(2_500)
  expect(await ghostDistanceM(page)).toBe(pausedGap)
  await page.keyboard.press('Shift')
  await page.getByRole('button', { name: '재개', exact: true }).click()
  await expect(page.getByText('잠깐 멈췄어요')).toHaveCount(0, { timeout: 10_000 })

  // 빠르게 — 앞지르면 파란 칩. 고스트는 뒤에서 계속 따라온다(12-20 Chief: 앞지르면 사라지던 것 고침)
  await setSpeedKmh(page, 50)
  await expect(chip(page)).toHaveClass(/hud-ghost-gap--ahead/, { timeout: 30_000 })
  await expect(chip(page).locator('.hud-ghost-gap__text')).toHaveText(/^지난번보다 \d+초 빨라요$/)
  await expect(chip(page).locator('.hud-ghost-gap__distance')).toHaveText(/^뒤 \d+ m$/)
  await expect(ghostTag(page)).toHaveCount(1)
  await page.waitForTimeout(1_500)
  await expect(ghostTag(page)).toHaveCount(1)
  await page.screenshot({ path: testInfo.outputPath('ghost-behind.png') })
  await endRide(page)
  await expect.poll(async () => (await readGhostRides(uid)).length, { timeout: 20_000 }).toBe(2)

  // 3) 새로고침(메모리 비움) — 서버 조회로 바로 지난번(2번째 주행) 고스트
  await page.reload()
  await guestStart(page)
  await chooseColosseumIfNeeded(page, true)
  await prepareManualRideInput(page)
  await loadIntroCourse(page, { pick: 'shortest' })
  expect(await readGuestUid(page)).toBe(uid)
  await startRide(page)
  await setSpeedKmh(page, 10)
  await expect(chip(page)).toBeVisible({ timeout: 20_000 })
  await expect(chip(page)).toHaveClass(/hud-ghost-gap--behind/, { timeout: 15_000 })

  await endRide(page)

  // 설정 「고스트」 끄기 — 다음 주행에는 칩·지도·동그라미가 없다
  await page.getByRole('button', { name: '메뉴 열기', exact: true }).click()
  await page.locator('#menu-panel').getByRole('button', { name: '주행 설정', exact: true }).click()
  const settings = page.getByRole('dialog', { name: '주행 설정', exact: true })
  const toggle = settings.getByRole('switch', { name: '고스트', exact: true })
  await expect(toggle).toBeChecked()
  const tb = (await toggle.locator('xpath=ancestor::label[1]').boundingBox())!
  expect(tb.y + tb.height).toBeLessThanOrEqual(361)
  await toggle.uncheck()
  await expect(toggle).not.toBeChecked()
  await settings.getByRole('button', { name: '주행 설정 닫기', exact: true }).click()
  await page.keyboard.press('Escape')
  await loadIntroCourse(page, { pick: 'shortest' })
  await startRide(page)
  await setSpeedKmh(page, 10)
  await page.waitForTimeout(5_000)
  await expect(chip(page)).toHaveCount(0)
  await expect(ghostTag(page)).toHaveCount(0)
  await expect(page.getByTestId('ghost-elevation-dot')).toHaveCount(0)
  await endRide(page)
})

/**
 * 12-20 Chief 「1회 주행 기록이 안 된다」 — 저장하지 않은 경로의 첫 주행도 기록을 남기고,
 * 결과 카드에서 「내 경로로 저장」하면 그 경로의 다음 주행에 고스트로 나온다(새로고침 뒤 서버 조회).
 * 간편 인터벌 경로(달린 만큼 잘라 저장)로 확인한다.
 */
test('저장 전 경로 첫 주행 → 결과 카드에서 저장 → 새로고침 → 내 경로 열기 → 첫 주행이 고스트', async ({ page }) => {
  test.setTimeout(300_000)
  test.skip(!FS_HOST, 'Firestore 에뮬레이터 필요')
  await page.setViewportSize({ width: 800, height: 360 })
  await page.route(/\/getDistanceAutoRoute(?:\?|$)/, async (route) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const input = route.request().postDataJSON()?.data
    if (!input?.targetRoadPoint) return route.fulfill({ json: { result: {} }, headers: cors })
    const start: [number, number] = input.start
    const end: [number, number] = [start[0] + 0.02, start[1]]
    return route.fulfill({ headers: cors, json: { result: {
      status: 'found', outcome: 'exact', end, distance: 1200, duration: 180, routeTokenBalance: 99,
      targetDistanceMeters: input.targetDistanceMeters,
      geometry: { type: 'LineString', coordinates: [start, end] }, summary: '고스트 저장 전 경로 검수',
    } } })
  })
  await page.goto('/')
  await guestStart(page)
  await chooseColosseumIfNeeded(page, false)
  await expect(page.locator('.mapboxgl-canvas').first()).toBeVisible()
  const uid = await readGuestUid(page)

  // 1) 간편 인터벌(저장 안 된 경로) — 20초 프로그램이 끝나면 주행도 끝난다
  await page.getByRole('button', { name: '인터벌 운동 설정', exact: true }).click()
  const settings = page.getByRole('dialog', { name: '인터벌 운동 설정', exact: true })
  await settings.getByRole('button', { name: '직접 조절', exact: true }).click()
  for (const [name, value] of [
    ['고강도 시간 초', '25'], ['저강도 시간 초', '5'], ['반복 수', '1'],
    ['라운드 수', '1'], ['라운드 사이 휴식 시간 초', '0'], ['준비 시간 초', '0'], ['마무리 시간 초', '0'],
  ]) await settings.getByRole('spinbutton', { name, exact: true }).fill(value)
  await settings.getByRole('button', { name: '접기', exact: true }).click()
  await settings.getByRole('button', { name: '간편 인터벌 주행', exact: true }).click()
  const status = page.locator('[data-quick-interval-status]')
  const pickPrompt = '출발 위치를 맵에서 클릭하세요'
  const canvas = page.locator('.mapboxgl-canvas').first()
  await expect(status).toHaveText(pickPrompt)
  await expect(async () => {
    if ((await status.textContent({ timeout: 500 }).catch(() => null)) === pickPrompt) {
      await canvas.click({ position: { x: 450, y: 175 }, timeout: 1500 })
    }
    await expect.poll(() => status.textContent({ timeout: 500 }).catch(() => null), { timeout: 1600 }).not.toBe(pickPrompt)
  }).toPass({ timeout: 15_000 })
  await ensureRideInputReady(page)
  const sensor = await openCadenceSheet(page)
  await sensor.getByRole('slider', { name: '세션 속도 km/h' }).fill('40')
  await closeCadenceSheet(page)
  await startRide(page)
  await expect(chip(page)).toHaveCount(0)
  const summary = page.getByRole('region', { name: '주행 결과' })
  const save = summary.getByRole('button', { name: '내 경로로 저장', exact: true })
  await expect(save).toBeVisible({ timeout: 60_000 })
  // 키 없이 기록만 남는다(아직 저장 경로가 아니다)
  let unkeyed: Awaited<ReturnType<typeof readGhostRides>> = []
  await expect.poll(async () => (unkeyed = await readGhostRides(uid, { unkeyed: true })).length, { timeout: 20_000 }).toBe(1)
  expect(unkeyed[0]!.secs.length).toBeGreaterThanOrEqual(4)
  const name = `고스트 첫 주행 ${Date.now()}`
  await summary.getByRole('textbox', { name: '저장할 경로 이름' }).fill(name)
  await save.click()
  await expect(save).toHaveCount(0, { timeout: 25_000 })
  await expect.poll(async () => {
    const res = await fetch(`${DOCS}/savedRoutes?pageSize=300`, { headers: ADMIN })
    const json = (await res.json()) as { documents?: { fields?: Record<string, Value> }[] }
    return json.documents?.some((d) => d.fields?.name?.stringValue === name && d.fields?.lastRideId?.stringValue) ?? false
  }, { timeout: 25_000 }).toBe(true)

  // 2) 새로고침(메모리 비움) → 내 경로에서 연다 → 서버(저장 경로의 lastRideId)에서 첫 주행을 고스트로
  await page.reload()
  await guestStart(page)
  await chooseColosseumIfNeeded(page, true)
  await prepareManualRideInput(page)
  const result = page.getByRole('region', { name: '주행 결과' })
  if (await result.isVisible({ timeout: 2_000 }).catch(() => false)) {
    await result.getByRole('button', { name: '닫기', exact: true }).click()
  }
  await page.getByRole('button', { name: '메뉴 열기', exact: true }).click()
  await page.locator('#menu-panel').getByRole('button', { name: '내 경로 목록', exact: true }).click()
  const savedDialog = page.getByRole('dialog', { name: '내 경로' })
  await expect(savedDialog).toBeVisible({ timeout: 20_000 })
  await savedDialog.getByRole('option').filter({ hasText: name }).click()
  await savedDialog.getByRole('toolbar', { name: '선택한 경로 작업' }).getByRole('button', { name: /^(열기|이어 달리기)$/ }).click()
  await expect(savedDialog).toBeHidden({ timeout: 20_000 })
  await startRide(page)
  await setSpeedKmh(page, 10)
  await expect(chip(page)).toHaveClass(/hud-ghost-gap--behind/, { timeout: 20_000 })
  await expect(ghostTag(page)).toHaveCount(1, { timeout: 10_000 })
  await endRide(page)
})

import { expect, test, type Page } from './open-meteo-stub'
import { readGuestUid } from './readGuestUid'
import { chooseColosseumIfNeeded, guestStart, loadIntroCourse, prepareManualRideInput, setSpeedKmh } from './rideEntryHelpers'

/**
 * Chief 2026-12-19 「시안대로 진행」 고스트(지난번의 나) — 실제 앱(짧은 코스), 시안 1Azu7o4s.
 *  1번째 주행(25 km/h) → rides 문서에 ghostKey·ghostTrack(50 m 마다 초) 저장 →
 *  2번째 주행: 느리게(10 km/h) → 분홍 칩 「늦어요 · 앞」, 지도에 「지난번」, 고도 막대·미니맵 동그라미 →
 *  일시정지 동안 고스트도 멈춤 → 빠르게(50 km/h) 앞지르면 파란 칩 「빨라요 · 뒤」, 지도 고스트 숨김 →
 *  새로고침(메모리 비움) 뒤 3번째 주행은 서버 조회로 다시 고스트 → 설정 「고스트」 끄면 칩 사라짐.
 */
const FS_HOST = process.env.FIRESTORE_EMULATOR_HOST?.trim() ?? ''
const DOCS = `http://${FS_HOST}/v1/projects/boxcycle-dc2df/databases/(default)/documents`
const ADMIN = { Authorization: 'Bearer owner' }

type Value = { stringValue?: string; doubleValue?: number; integerValue?: string; arrayValue?: { values?: Value[] }; mapValue?: { fields?: Record<string, Value> } }

async function readGhostRides(uid: string): Promise<{ key: string; secs: number[]; startM: number }[]> {
  const res = await fetch(`${DOCS}/rides?pageSize=300`, { headers: ADMIN })
  if (res.status !== 200) return []
  const json = (await res.json()) as { documents?: { fields?: Record<string, Value> }[] }
  return (json.documents ?? [])
    .map((d) => d.fields ?? {})
    .filter((f) => f.userId?.stringValue === uid && f.ghostKey?.stringValue)
    .map((f) => {
      const t = f.ghostTrack?.mapValue?.fields ?? {}
      const n = (v: Value | undefined) => Number(v?.doubleValue ?? v?.integerValue ?? NaN)
      return { key: f.ghostKey!.stringValue!, startM: n(t.startM), secs: (t.secs?.arrayValue?.values ?? []).map(n) }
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

  // 빠르게 — 앞지르면 파란 칩, 지도 고스트는 카메라 뒤라 숨김
  await setSpeedKmh(page, 50)
  await expect(chip(page)).toHaveClass(/hud-ghost-gap--ahead/, { timeout: 30_000 })
  await expect(chip(page).locator('.hud-ghost-gap__text')).toHaveText(/^지난번보다 \d+초 빨라요$/)
  await expect(chip(page).locator('.hud-ghost-gap__distance')).toHaveText(/^뒤 \d+ m$/)
  await expect(ghostTag(page)).toHaveCount(0, { timeout: 5_000 })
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

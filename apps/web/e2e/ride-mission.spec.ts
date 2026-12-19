import { expect, test, type Page } from './open-meteo-stub'
import { readGuestUid } from './readGuestUid'
import { chooseColosseumIfNeeded, guestStart, loadIntroCourse, prepareManualRideInput, setSpeedKmh } from './rideEntryHelpers'

/**
 * Chief 2026-12-19 「시안대로 진행」 주행 미션 — 실제 앱(짧은 코스), 시안 YWARtg8w.
 *  사용자 정보 → 「미션」 → 「이번 주 5일 달리기」·「이번 주 거리 20 km(쉬움)」 시작 → 계정(userPrivate)에 저장 →
 *  (짧은 주행으로 완수를 보려고 시험만 서버에서 목표를 0.1 km 로 낮춤 — 다른 기기에서 바꾼 것과 같은 길) →
 *  주행 → 결과 카드를 닫으면 달력 아래 미션 줄 → 완수 띠·오늘 칸 깃발 → 서버에 깃발 저장 → 미션 창·주행 달력에 깃발.
 */
const FS_HOST = process.env.FIRESTORE_EMULATOR_HOST?.trim() ?? ''
const DOCS = `http://${FS_HOST}/v1/projects/boxcycle-dc2df/databases/(default)/documents`
/** 에뮬레이터 관리자 토큰 — 규칙을 건너뛰고 서버 문서를 직접 본다 */
const ADMIN = { Authorization: 'Bearer owner' }

type Fields = Record<string, { stringValue?: string; doubleValue?: number; integerValue?: string; arrayValue?: { values?: { mapValue?: { fields?: Fields } }[] }; mapValue?: { fields?: Fields } }>

async function readMissions(uid: string): Promise<{ active: Fields[]; flags: Fields[] } | null> {
  const res = await fetch(`${DOCS}/userPrivate/${uid}`, { headers: ADMIN })
  if (res.status !== 200) return null
  const json = (await res.json()) as { fields?: Fields }
  const m = json.fields?.rideMissions?.mapValue?.fields
  if (!m) return null
  const list = (k: string) => (m[k]?.arrayValue?.values ?? []).map((v) => v.mapValue?.fields ?? {})
  return { active: list('active'), flags: list('flags') }
}

function num(f: Fields[string] | undefined): number {
  return Number(f?.doubleValue ?? f?.integerValue ?? NaN)
}

async function closeTopSheet(page: Page) {
  await page.keyboard.press('Escape')
}

test('미션 고르기 → 계정 저장 → 주행 → 달력 아래 진행 · 완수 깃발 → 미션 창·달력에 깃발', async ({ page }, testInfo) => {
  test.setTimeout(300_000)
  test.skip(!FS_HOST, 'Firestore 에뮬레이터 필요')
  await page.setViewportSize({ width: 800, height: 360 })
  await page.goto('/')
  await guestStart(page)
  await chooseColosseumIfNeeded(page, true)
  await prepareManualRideInput(page)
  await loadIntroCourse(page, { pick: 'shortest' })
  const uid = await readGuestUid(page)

  // 1) 사용자 정보 → 미션 창
  await page.getByRole('button', { name: '사용자 정보', exact: true }).click()
  const userInfo = page.locator('.user-info-sheet-root.is-open')
  const missionButton = userInfo.getByRole('button', { name: '미션', exact: true })
  await expect(missionButton).toBeVisible({ timeout: 10_000 })
  const mb = (await missionButton.boundingBox())!
  expect(mb.y + mb.height).toBeLessThanOrEqual(361)
  await missionButton.click()
  const sheet = page.getByRole('dialog', { name: '미션', exact: true })
  await expect(sheet).toBeVisible()
  await expect(sheet.locator('.ride-mission__row')).toHaveCount(4, { timeout: 15_000 })
  // 기록이 없는 새 게스트 → 기본 추천(20 · 30 · 50 km)
  const weekRow = sheet.locator('.ride-mission__row[data-kind="weekKm"]')
  await expect(weekRow.locator('.ride-mission__chip')).toHaveText(['20쉬움', '30추천', '50도전'])
  await expect(weekRow.getByRole('button', { name: '30 km 추천' })).toHaveAttribute('aria-pressed', 'true')
  await weekRow.getByRole('button', { name: '20 km' }).click()
  await weekRow.getByRole('button', { name: '이번 주 20 km 시작' }).click()
  await sheet.getByRole('button', { name: '이번 주 5일 달리기 시작' }).click()
  await expect(sheet.locator('.ride-mission__card')).toHaveCount(2)
  await expect(sheet.locator('.ride-mission__card[data-kind="weekKm"] .ride-mission__card-title')).toHaveText('이번 주 20 km')
  await expect(weekRow.locator('.ride-mission__row-state')).toHaveText('진행 중')
  const box = (await sheet.locator('.ride-mission').boundingBox())!
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.y + box.height).toBeLessThanOrEqual(361)
  // 보상 안내는 한 줄로 창 안에(800×360)
  const reward = (await sheet.locator('.ride-mission__reward').boundingBox())!
  expect(reward.height).toBeLessThanOrEqual(22)
  expect(reward.y + reward.height).toBeLessThanOrEqual(box.y + box.height)
  await page.screenshot({ path: testInfo.outputPath('mission-sheet.png') })

  // 2) 계정에 저장됐다 — 시험만 목표를 0.1 km 로 낮춘다(다른 기기에서 바꾼 것처럼 서버에서)
  let saved: Awaited<ReturnType<typeof readMissions>> = null
  await expect.poll(async () => (saved = await readMissions(uid))?.active.length ?? 0, { timeout: 15_000 }).toBe(2)
  const lowered = saved!.active.map((m) => ({ mapValue: { fields: m.kind?.stringValue === 'weekKm' ? { ...m, target: { doubleValue: 0.1 } } : m } }))
  const patch = await fetch(`${DOCS}/userPrivate/${uid}?updateMask.fieldPaths=rideMissions`, {
    method: 'PATCH',
    headers: { ...ADMIN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { rideMissions: { mapValue: { fields: { v: { integerValue: '1' }, active: { arrayValue: { values: lowered } }, flags: { arrayValue: { values: [] } } } } } } }),
  })
  expect(patch.status, await patch.text()).toBe(200)
  await expect(sheet.locator('.ride-mission__card[data-kind="weekKm"] .ride-mission__card-title')).toHaveText('이번 주 0.1 km', { timeout: 10_000 })
  await closeTopSheet(page)
  await expect(sheet).toHaveCount(0)
  await expect(missionButton).toBeVisible()
  await closeTopSheet(page)
  await expect(userInfo).toHaveCount(0)

  // 3) 주행
  const start = page.getByRole('group', { name: '주행 제어' }).getByRole('button', { name: '주행 시작' })
  await expect(start).toBeEnabled({ timeout: 30_000 })
  await start.click()
  await expect(page.getByRole('button', { name: '주행 종료', exact: true })).toBeEnabled({ timeout: 30_000 })
  await setSpeedKmh(page, 45)
  await expect.poll(async () => Number.parseFloat(await page.getByLabel('주행 누적 거리', { exact: true }).innerText()),
    { timeout: 40_000 }).toBeGreaterThan(0.15)
  await page.keyboard.press('Shift')
  await page.getByRole('button', { name: '주행 종료', exact: true }).click()
  await expect(page.locator('.new-road-fx')).toBeVisible({ timeout: 10_000 })
  await expect(page.locator('.new-road-fx')).toBeHidden({ timeout: 10_000 })
  const result = page.getByRole('dialog', { name: '주행 결과', exact: true })
  await result.getByRole('button', { name: '저장 안 함', exact: true })
    .or(result.getByRole('button', { name: '닫기', exact: true })).first().click()

  // 4) 달력 아래 미션 줄 → 완수 띠 · 오늘 칸 깃발
  const fx = page.getByTestId('ride-calendar-fx')
  await expect(fx).toBeVisible({ timeout: 5_000 })
  // 진행 줄은 약 2초 뒤 완수 띠로 바뀐다 — 느린 기계에서도 놓치지 않게 바뀌기 전이든 뒤든 하나는 보인다
  await expect(fx.getByTestId('ride-mission-strip').or(fx.getByTestId('ride-mission-done'))).toBeVisible()
  const done = fx.getByTestId('ride-mission-done')
  await expect(done).toBeVisible({ timeout: 5_000 })
  await expect(done).toContainText('미션 완수')
  await expect(done).toContainText('이번 주 0.1 km')
  await expect(done.locator('.ride-mission-done__count b')).toHaveText('1')
  const today = new Date().getDate()
  await expect(fx.locator(`.ride-cal__cell[data-day="${today}"]`)).toHaveAttribute('data-flag', '1')
  const panel = (await fx.locator('.ride-cal-box').boundingBox())!
  expect(panel.y).toBeGreaterThanOrEqual(0)
  expect(panel.y + panel.height).toBeLessThanOrEqual(361)
  await page.screenshot({ path: testInfo.outputPath('mission-done.png') })
  await fx.locator('.ride-cal__close').click()
  await expect(fx).toHaveCount(0)

  // 5) 서버에 깃발 하나
  await expect.poll(async () => (await readMissions(uid))?.flags.length ?? 0, { timeout: 15_000 }).toBe(1)
  const flag = (await readMissions(uid))!.flags[0]
  expect(flag.kind?.stringValue).toBe('weekKm')
  expect(num(flag.target)).toBe(0.1)

  // 6) 미션 창: 깃발 1 · 이번 기간 완수 / 주행 달력: 오늘 칸 깃발
  await page.getByRole('button', { name: '사용자 정보', exact: true }).click()
  await missionButton.click()
  await expect(sheet.getByTestId('ride-mission-flag-count')).toHaveText('1')
  await expect(sheet.locator('.ride-mission__card[data-kind="weekKm"]')).toContainText('이번 기간 완수')
  await expect(sheet.locator('.ride-mission__card[data-kind="weekDays"] .ride-mission__card-val')).toHaveText('1')
  await closeTopSheet(page)
  await userInfo.getByRole('button', { name: '주행 달력', exact: true }).click()
  const now = new Date()
  const cal = page.getByRole('dialog', { name: `${now.getFullYear()}년 ${now.getMonth() + 1}월`, exact: true })
  await expect(cal.locator(`.ride-cal__cell[data-day="${today}"]`)).toHaveAttribute('data-flag', '1', { timeout: 10_000 })
  await closeTopSheet(page)
  await expect(cal).toBeHidden()
})

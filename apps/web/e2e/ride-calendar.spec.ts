import { expect, test } from './open-meteo-stub'
import { chooseColosseumIfNeeded, guestStart, loadIntroCourse, prepareManualRideInput, setSpeedKmh } from './rideEntryHelpers'

/**
 * Chief 2026-12-19 주행 달력 — 실제 앱(짧은 코스). 같은 날 순서 변경: 결과 먼저 → 닫으면 달력.
 *  게스트 첫 주행 → 종료하면 새 도로 연출 → 결과 카드(달력 없음) → 카드를 닫으면 이번 달 달력이 뜨고
 *  오늘 칸에 도장이 찍힘 → 사용자가 닫을 때까지 머묾 → 「사용자 정보」의 「주행 달력」으로 같은 달력을 다시 연다.
 *  기록이 남지 않는 짧은 주행(100 m 이하)은 달력이 없다.
 */
test('주행 종료 → 결과 카드 → 닫으면 주행 달력 도장 → 사용자 정보에서 다시 보기', async ({ page }, testInfo) => {
  test.setTimeout(240_000)
  await page.setViewportSize({ width: 800, height: 360 })
  await page.goto('/')
  await guestStart(page)
  await chooseColosseumIfNeeded(page, true)
  await prepareManualRideInput(page)
  await loadIntroCourse(page, { pick: 'shortest' })

  const start = page.getByRole('group', { name: '주행 제어' }).getByRole('button', { name: '주행 시작' })
  await expect(start).toBeEnabled({ timeout: 30_000 })
  await start.click()
  await expect(page.getByRole('button', { name: '주행 종료', exact: true })).toBeEnabled({ timeout: 30_000 })
  await setSpeedKmh(page, 45)
  await expect.poll(async () => Number.parseFloat(await page.getByLabel('주행 누적 거리', { exact: true }).innerText()),
    { timeout: 40_000 }).toBeGreaterThan(0.15)
  await page.keyboard.press('Shift')
  await page.getByRole('button', { name: '주행 종료', exact: true }).click()

  // 첫 주행이 모두 새 도로라 새 도로 연출이 먼저 — 끝나면 결과 카드, 달력은 아직 없다
  await expect(page.locator('.new-road-fx')).toBeVisible({ timeout: 10_000 })
  await expect(page.locator('.new-road-fx')).toBeHidden({ timeout: 10_000 })
  const region = page.getByRole('region', { name: '주행 결과', exact: true })
  await expect(region).toHaveCSS('opacity', '1')
  const fx = page.getByTestId('ride-calendar-fx')
  await expect(fx).toHaveCount(0)
  const sheet = page.getByRole('dialog', { name: '주행 결과', exact: true })
  // 경로를 저장할 수 있는 주행이면 「저장 안 함」, 아니면 「닫기」가 있다
  await sheet.getByRole('button', { name: '저장 안 함', exact: true })
    .or(sheet.getByRole('button', { name: '닫기', exact: true })).first().click()
  await expect(sheet).toBeHidden()
  await expect(fx).toBeVisible({ timeout: 5_000 })

  const now = new Date()
  const today = now.getDate()
  // 도장이 찍힌 순간의 화면을 한 번에 읽는다
  const snap = await page.waitForFunction((day) => {
    const root = document.querySelector('[data-testid="ride-calendar-fx"]')
    const cell = root?.querySelector<HTMLElement>(`.ride-cal__cell[data-day="${day}"]`)
    if (!root || !cell?.querySelector('.ride-cal__stamp--drop')) return null
    const days = root.querySelector('[data-testid="ride-calendar-days"]')?.textContent ?? ''
    if (!days.includes('1일')) return null
    const rect = root.querySelector('.ride-cal')!.getBoundingClientRect()
    return {
      title: root.querySelector('.ride-cal__title')?.textContent ?? '',
      today: cell.classList.contains('ride-cal__cell--today'),
      stamp: cell.dataset.stamp, star: cell.dataset.star, days,
      total: root.querySelector('[data-testid="ride-calendar-total"]')?.textContent ?? '',
      top: rect.top, bottom: rect.bottom, right: rect.right,
    }
  }, today, { timeout: 4_000, polling: 50 }).then((handle) => handle.jsonValue())
  await page.screenshot({ path: testInfo.outputPath('ride-calendar-fx.png') }).catch(() => {})
  expect(snap!.title).toBe(`${now.getFullYear()}년 ${now.getMonth() + 1}월`)
  expect(snap!.today).toBe(true)
  // 첫 주행 = 기준 없음 → 그날 거리가 기준 → 땀 도장, 새 도로라 분홍 별
  expect(snap!.stamp).toBe('sweat')
  expect(snap!.star).toBe('1')
  expect(snap!.days).toContain('1일 달림')
  expect(snap!.total).toMatch(/\d/)
  expect(snap!.top).toBeGreaterThanOrEqual(0)
  expect(snap!.bottom).toBeLessThanOrEqual(361)
  expect(snap!.right).toBeLessThanOrEqual(801)

  // 저절로 내려가지 않는다 — 사용자가 닫는다(✕)
  await page.waitForTimeout(4_500)
  await expect(fx).toBeVisible()
  await fx.locator('.ride-cal__close').click()
  await expect(fx).toHaveCount(0)
  await expect(region).toHaveCount(0)

  // 메뉴 머리줄에는 달력 버튼이 없다(12-19 사용자 정보로 옮김)
  await page.getByRole('button', { name: '메뉴 열기', exact: true }).click()
  await expect(page.locator('#menu-panel').getByRole('button', { name: '주행 달력', exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')

  // 사용자 정보 → 주행 달력: 같은 달력, 오늘 도장이 남아 있다(움직임 없음)
  await page.getByRole('button', { name: '사용자 정보', exact: true }).click()
  const userInfo = page.locator('.user-info-sheet-root.is-open')
  const calButton = userInfo.getByRole('button', { name: '주행 달력', exact: true })
  await expect(calButton).toBeVisible({ timeout: 10_000 })
  const btnBox = (await calButton.boundingBox())!
  expect(btnBox.y + btnBox.height).toBeLessThanOrEqual(361)
  await calButton.click()
  const cal = page.getByRole('dialog', { name: `${now.getFullYear()}년 ${now.getMonth() + 1}월`, exact: true })
  await expect(cal).toBeVisible({ timeout: 10_000 })
  const cell = cal.locator(`.ride-cal__cell[data-day="${today}"]`)
  await expect(cell).toHaveAttribute('data-stamp', 'sweat')
  await expect(cell.locator('.ride-cal__stamp--drop')).toHaveCount(0)
  await expect(cal.getByTestId('ride-calendar-days')).toContainText('1일 달림')
  await page.screenshot({ path: testInfo.outputPath('ride-calendar-sheet.png') })
  // Esc 는 달력만 닫고 사용자 정보는 남는다
  await page.keyboard.press('Escape')
  await expect(cal).toBeHidden()
  await expect(calButton).toBeVisible()
})

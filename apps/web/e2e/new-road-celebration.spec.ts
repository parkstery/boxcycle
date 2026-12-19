import { expect, test } from './open-meteo-stub'
import { chooseColosseumIfNeeded, guestStart, loadIntroCourse, prepareManualRideInput, setSpeedKmh } from './rideEntryHelpers'

/**
 * Chief 2026-12-17 승인 시안 A v2 — 새 도로 연출을 실제 앱에서 확인한다(짧은 코스).
 *  게스트 첫 주행 → 달린 길이 모두 새 도로 → 종료하면
 *  · 지도 위 연출: 「+0.xx km」·「내 도로」 도장·내 도로망 합계/다음 이정표, 효과음을 켜면 소리 동반
 *  · 연출 동안 결과 카드는 열려 있으나 투명, 연출이 끝나면 드러남
 *  · 결과 카드: 큰 +km·「내 도로」·시간·평균, 문장 줄 없음
 *  · 화면을 누르면 건너뛴다(두 번째 주행)
 */
test('새 도로 연출 → 숫자 결과 카드', async ({ page }, testInfo) => {
  test.setTimeout(240_000)
  await page.addInitScript(() => {
    const w = window as unknown as { __celebrationTones: number }
    w.__celebrationTones = 0
    const start = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (...args: Parameters<typeof start>) {
      w.__celebrationTones += 1
      return start.apply(this, args)
    }
  })
  await page.setViewportSize({ width: 800, height: 360 })
  await page.goto('/')
  await guestStart(page)
  await chooseColosseumIfNeeded(page, true)
  await prepareManualRideInput(page)
  await loadIntroCourse(page, { pick: 'shortest' })
  // 연출 소리는 주행 설정 「효과음」(기본 꺼짐)을 따른다(Chief 12-18) — 켜고 달린다.
  await page.getByRole('button', { name: '메뉴 열기', exact: true }).click()
  await page.locator('#menu-panel').getByRole('button', { name: '주행 설정', exact: true }).click()
  const settings = page.getByRole('dialog', { name: '주행 설정', exact: true })
  await expect(settings).toBeVisible()
  const soundSwitch = settings.getByRole('switch', { name: '효과음', exact: true })
  await expect(soundSwitch).not.toBeChecked()
  await soundSwitch.check()
  await settings.getByRole('button', { name: '주행 설정 닫기', exact: true }).click()
  await expect(settings).toBeHidden()
  const menuClose = page.getByRole('button', { name: '메뉴 닫기', exact: true })
  if (await menuClose.isVisible().catch(() => false)) await menuClose.click()

  const start = page.getByRole('group', { name: '주행 제어' }).getByRole('button', { name: '주행 시작' })
  await expect(start).toBeEnabled({ timeout: 30_000 })
  await start.click()
  await expect(page.getByRole('button', { name: '주행 종료', exact: true })).toBeEnabled({ timeout: 30_000 })
  await setSpeedKmh(page, 45)
  await expect.poll(async () => Number.parseFloat(await page.getByLabel('주행 누적 거리', { exact: true }).innerText()),
    { timeout: 40_000 }).toBeGreaterThan(0.12)
  const tonesBefore = await page.evaluate(() => (window as unknown as { __celebrationTones: number }).__celebrationTones)
  await page.keyboard.press('Shift')
  await page.getByRole('button', { name: '주행 종료', exact: true }).click()

  const fx = page.locator('.new-road-fx')
  await expect(fx).toBeVisible({ timeout: 10_000 })
  const region = page.getByRole('region', { name: '주행 결과', exact: true })
  await expect(region).toHaveCSS('opacity', '0')
  await expect(fx.locator('.new-road-fx__stamp')).toBeVisible()
  await expect(fx.locator('.new-road-fx__total-line')).toContainText(/내 도로망 \d+\.\d\d km/)
  await expect(fx.locator('.new-road-fx__next')).toContainText(/km 까지 \d+\.\d\d km/)
  // 혜성이 새 도로를 따라 분홍 빛을 붙인다(지도 좌표 → 화면 투영)
  const pinkPixels = () => page.locator('.new-road-fx__canvas').evaluate((el) => {
    const c = el as HTMLCanvasElement
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
    let pink = 0
    for (let i = 0; i < d.length; i += 16) if (d[i] > 200 && d[i + 1] < 140 && d[i + 2] > 150 && d[i + 3] > 200) pink++
    return pink
  })
  await expect.poll(pinkPixels, { timeout: 4_000, intervals: [150] }).toBeGreaterThan(30)
  await page.screenshot({ path: testInfo.outputPath('new-road-fx-road.png') })
  // 숫자가 다 올라가고 도장이 찍힌 뒤 — 숫자 묶음이 빛나는 도로를 가리지 않는다
  await page.waitForTimeout(1_600)
  await page.screenshot({ path: testInfo.outputPath('new-road-fx-stamp.png') })
  expect(await fx.getAttribute('data-spot')).not.toBe('center')
  const fxNum = (await fx.locator('.new-road-fx__num').innerText()).trim()
  expect(fxNum).toMatch(/^\+0\.\d\d$/)
  expect(fxNum).not.toBe('+0.00')
  const tones = await page.evaluate(() => (window as unknown as { __celebrationTones: number }).__celebrationTones)
  expect(tones - tonesBefore, '연출 소리(발진기) 수 — 휙·쾅·똑딱 10·쿵·차임 4').toBeGreaterThanOrEqual(17)

  await expect(fx).toBeHidden({ timeout: 6_000 })
  await expect(region).toHaveCSS('opacity', '1')
  // 주행 달력은 결과 카드를 닫은 뒤에 뜬다(Chief 12-19 순서 변경)
  const calendar = page.getByTestId('ride-calendar-fx')
  await expect(calendar).toHaveCount(0)
  const sheet = page.getByRole('dialog', { name: '주행 결과', exact: true })
  await expect(sheet.locator('.ride-summary__hero-num')).toHaveText(fxNum)
  await expect(sheet.locator('.ride-summary__hero-pill')).toHaveText('내 도로')
  await expect(sheet.locator('.ride-summary__stats')).toContainText('시간')
  await expect(sheet.locator('.ride-summary__stats')).toContainText('평균')
  await expect(sheet.getByText(/늘어났어요/)).toHaveCount(0)
  await sheet.screenshot({ path: testInfo.outputPath('result-card.png') })
  const box = (await sheet.boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(361)
  await sheet.getByRole('button', { name: '저장 안 함', exact: true }).click()
  await expect(sheet).toBeHidden()
  await expect(calendar).toBeVisible({ timeout: 5_000 })
  await calendar.locator('.ride-cal__close').click()
  await expect(calendar).toHaveCount(0)
})

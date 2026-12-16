import { expect, test } from './open-meteo-stub'
import { chooseColosseumIfNeeded, guestStart, prepareManualRideInput, setSpeedKmh } from './rideEntryHelpers'

/**
 * Chief 2026-12-16: 「다음 주행」 카드는 지도 마커 + 「이어서 달려볼까요?」 예/아니요만.
 * 실제 앱 — Guest 주행 → 종료 → 새로고침 → 카드·마커 → 예(경로 설정이 열리거나 경로가 실린다).
 */
test('다음 주행 카드는 마커와 「이어서 달려볼까요?」 예/아니요만 보인다', async ({ page }) => {
  test.setTimeout(240_000)
  test.skip(process.env.RTW_E2E_WITH_FUNCTIONS !== '1', 'Functions emulator required')
  await page.setViewportSize({ width: 800, height: 360 })
  await page.goto('/')
  await guestStart(page)
  await chooseColosseumIfNeeded(page, true)
  await prepareManualRideInput(page)

  await page.getByRole('button', { name: '메뉴 열기', exact: true }).click()
  await page.locator('#menu-panel').getByRole('button', { name: '내 경로 목록', exact: true }).click()
  await page.getByRole('navigation', { name: '경로 출처' }).getByRole('button', { name: '입문', exact: true }).click()
  const modal = page.getByRole('dialog').filter({ has: page.locator('#oc-modal-title') })
  await modal.locator('button.oc-modal__item').filter({ hasText: '암스테르담 폰델파크' }).click()

  const start = page.getByRole('group', { name: '주행 제어' }).getByRole('button', { name: '주행 시작' })
  const end = page.getByRole('button', { name: '주행 종료', exact: true })
  await expect(start).toBeEnabled({ timeout: 30_000 })
  await start.click()
  await expect(end).toBeEnabled({ timeout: 30_000 })
  await setSpeedKmh(page, 45)
  await expect.poll(async () => Number.parseFloat(await page.getByLabel('주행 누적 거리', { exact: true }).innerText()),
    { timeout: 40_000 }).toBeGreaterThan(0.12)
  await page.keyboard.press('Shift')
  await end.click()
  const summary = page.getByRole('region', { name: '주행 결과', exact: true })
  await expect(summary).toBeVisible({ timeout: 20_000 })
  await summary.locator('.ride-summary__close')
    .or(summary.getByRole('button', { name: '저장 안 함', exact: true })).first().click({ timeout: 15_000 })
  await expect(summary).toBeHidden()

  await page.reload()
  await chooseColosseumIfNeeded(page, true)
  const card = page.getByRole('group', { name: '다음 주행' })
  await expect(card).toBeVisible({ timeout: 30_000 })
  await expect(card).toHaveText('이어서 달려볼까요?예아니요')
  await expect(page.locator('.map-view__pin-marker--place-search')).toHaveCount(1)
  const box = await card.boundingBox()
  expect(box!.height).toBeLessThanOrEqual(52)
  // Chief 12-17: 카드는 마커 오른쪽 — 왼쪽 끝이 핀 오른쪽 끝 뒤, 세로 가운데가 핀 높이 안
  const pin = await page.locator('.map-view__pin-marker--place-search').boundingBox()
  expect(box!.x).toBeGreaterThanOrEqual(pin!.x + pin!.width)
  expect(box!.x - (pin!.x + pin!.width)).toBeLessThanOrEqual(16)
  const cardMidY = box!.y + box!.height / 2
  expect(cardMidY).toBeGreaterThanOrEqual(pin!.y)
  expect(cardMidY).toBeLessThanOrEqual(pin!.y + pin!.height)
  await page.screenshot({ path: 'test-results/next-ride-card-yes-no.png' })

  await card.getByRole('button', { name: '예', exact: true }).click()
  await expect(card).toBeHidden({ timeout: 20_000 })
  const pick = page.locator('.map-view__pick-dock-panel, .map-view__pick-popup').last()
  await expect(pick.or(start)).toBeVisible({ timeout: 30_000 })
})

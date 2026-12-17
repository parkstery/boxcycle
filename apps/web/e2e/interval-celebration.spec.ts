import { expect, test } from './open-meteo-stub'
import { chooseColosseumIfNeeded, guestStart, loadIntroCourse, prepareManualRideInput, setSpeedKmh } from './rideEntryHelpers'

/**
 * Chief 2026-12-17 승인 시안 B — 인터벌 성취 연출을 실제 앱에서 확인한다.
 * 5초 운동·5초 회복·2회(준비·마무리 0) = 20초 프로그램:
 *  · 첫 사이클을 마치면 패널 오른쪽에 「1/2회 완료」 칩
 *  · 끝나면 화면 위층에 「인터벌 완주」 + 사실 한 줄(「20초 · 2회 · 고강도 합계 10초」), 5초 남짓 뒤 사라짐
 * 그 뒤 주행은 자유 주행으로 계속(고정 40) — 일시정지·종료 버튼 유지.
 */
test('인터벌 반복 완료 칩과 완주 연출', async ({ page }) => {
  test.setTimeout(240_000)
  // 효과음 기본 꺼짐 — 연출은 나오되 소리(발진기)는 하나도 울리지 않아야 한다(Chief 12-18).
  await page.addInitScript(() => {
    const w = window as unknown as { __tones: number }
    w.__tones = 0
    const start = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (...args: Parameters<typeof start>) {
      w.__tones += 1
      return start.apply(this, args)
    }
  })
  await page.setViewportSize({ width: 800, height: 360 })
  await page.goto('/')
  await guestStart(page)
  await chooseColosseumIfNeeded(page, true)
  await prepareManualRideInput(page)
  await loadIntroCourse(page, { pick: 'shortest' })

  await page.getByRole('button', { name: '인터벌 운동 설정', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '인터벌 운동 설정', exact: true })
  await expect(editor).toBeVisible()
  const toggle = editor.getByRole('button', { name: '직접 조절', exact: true })
  if (await toggle.count()) await toggle.click()
  const fill = async (name: string, value: string) => {
    const input = editor.getByRole('spinbutton', { name, exact: true })
    await input.fill(value)
    await expect(input).toHaveValue(value)
  }
  await fill('고강도 시간 초', '5')
  await fill('저강도 시간 초', '5')
  await fill('반복 수', '2')
  const rounds = editor.getByRole('spinbutton', { name: '라운드 수', exact: true })
  if (await rounds.count()) {
    await rounds.fill('1')
    await editor.getByRole('spinbutton', { name: '라운드 사이 휴식 시간 초', exact: true }).fill('0')
  }
  await fill('준비 시간 초', '0')
  await fill('마무리 시간 초', '0')
  const sw = editor.getByRole('switch', { name: /^인터벌/ })
  if (!(await sw.isChecked())) await sw.check()
  await editor.getByRole('button', { name: '설정 적용', exact: true }).click()
  await expect(editor).toBeHidden()

  const start = page.getByRole('group', { name: '주행 제어' }).getByRole('button', { name: '주행 시작' })
  await expect(start).toBeEnabled({ timeout: 30_000 })
  await start.click()
  // 경로가 인터벌보다 짧다는 확인창(고정 48)이 뜨면 그대로 시작
  const confirmStart = page.getByRole('dialog').getByRole('button', { name: '주행 시작', exact: true })
  if (await confirmStart.isVisible({ timeout: 2_000 }).catch(() => false)) await confirmStart.click()
  const end = page.getByRole('button', { name: '주행 종료', exact: true })
  await expect(end).toBeEnabled({ timeout: 30_000 })
  await setSpeedKmh(page, 12)

  const hud = page.getByRole('group', { name: '인터벌 안내' })
  await expect(hud).toBeVisible({ timeout: 20_000 })
  const chip = page.locator('.ride-interval-hud__cheer-chip')
  await expect(chip).toHaveText('1/2회 완료', { timeout: 20_000 })
  await expect(hud).toHaveAttribute('data-cheer', 'repeat')
  const box = { hud: await hud.boundingBox(), chip: await chip.boundingBox() }
  expect(box.chip!.x).toBeGreaterThanOrEqual(box.hud!.x + box.hud!.width)
  await page.screenshot({ path: 'test-results/interval-celebration-repeat.png' })

  const fx = page.locator('.interval-complete-fx')
  await expect(fx).toBeVisible({ timeout: 20_000 })
  await expect(fx.locator('.interval-complete-fx__title')).toHaveText('인터벌 완주')
  await expect(fx.locator('.interval-complete-fx__facts')).toHaveText('20초 · 2회 · 고강도 합계 10초')
  expect(await fx.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none')
  await page.waitForTimeout(1_200)
  await page.screenshot({ path: 'test-results/interval-celebration-complete.png' })
  await expect(fx).toHaveCount(0, { timeout: 8_000 })

  // 완주 뒤 자유 주행 계속 — 주행 제어 유지, 다시 터지지 않는다
  await expect(hud).toContainText('완료')
  // 주행 중 버튼은 5초 뒤 자동으로 빠진다(고정 66) — 주행이 이어지는지는 인터벌 패널·결과 창 부재로 본다
  await expect(hud).toBeVisible()
  await expect(page.getByRole('region', { name: '주행 결과', exact: true })).toHaveCount(0)
  await page.waitForTimeout(2_000)
  await expect(fx).toHaveCount(0)
  expect(await page.evaluate(() => (window as unknown as { __tones: number }).__tones), '효과음 꺼짐 — 소리 없음').toBe(0)
})

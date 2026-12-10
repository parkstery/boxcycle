import { randomUUID } from 'node:crypto'
import { expect, test } from './open-meteo-stub'
import { chooseColosseumIfNeeded, guestStart, loadIntroCourse, prepareManualRideInput } from './rideEntryHelpers'
import { readGuestUid } from './readGuestUid'
import { stubMapboxStyle } from './mapbox-stub'

const project = 'boxcycle-dc2df'
const owner = { Authorization: 'Bearer owner' }
const auth = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? ''
const firestore = process.env.FIRESTORE_EMULATOR_HOST ?? ''
const database = process.env.FIREBASE_DATABASE_EMULATOR_HOST ?? ''
const functions = process.env.RTW_E2E_WITH_FUNCTIONS === '1'
const local = (host: string) => /^127\.0\.0\.1:\d+$/.test(host)

test.skip(!functions || ![auth, firestore, database].every(local), '격리 Firebase 에뮬레이터 필요')

test('동시 시작, 정상 종료, 만료 후 재시작과 이전 세션의 지연 요청 @ride-lease', async ({ request }) => {
  const signedIn = await request.post(
    `http://${auth}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`,
    { data: { returnSecureToken: true } },
  )
  expect(signedIn.ok()).toBe(true)
  const { idToken, localId: uid } = await signedIn.json()
  const headers = { Authorization: `Bearer ${idToken}` }
  const trailId = randomUUID()
  const otherTrailId = randomUUID()
  const call = (action: string, rideId: string) => request.post(
    `http://127.0.0.1:5001/${project}/asia-northeast3/activeRide`, { headers, data: { action, rideId, trailId } },
  )
  const documents = `http://${firestore}/v1/projects/${project}/databases/(default)/documents`
  const createRecord = (rideId: string) => request.post(`${documents}/rides?documentId=${rideId}`, {
    headers, data: { fields: { userId: { stringValue: uid } } },
  })
  const trailFields = {
    visibility: { stringValue: "open" },
    status: { stringValue: "open" },
    publicationId: { stringValue: "test" },
  }
  for (const id of [trailId, otherTrailId]) {
    expect((await request.patch(`${documents}/trails/${id}`, { headers: owner, data: { fields: trailFields } })).ok()).toBe(true)
  }
  const motion = (id: string, trail = trailId) => `http://${database}/trails/${trail}/motion/${uid}/${id}.json?ns=${project}-default-rtdb&auth=${encodeURIComponent(idToken)}`
  const writeMotion = (id: string, trail = trailId) => request.put(motion(id, trail), {
    data: { p: 'test', d: 20, v: 5, ph: 'live', t: Date.now(), tSrv: Date.now() },
  })
  const writeFirestoreMotion = (id: string, trail: string) => request.patch(
    `${documents}/trails/${trail}/livePublicationRides/${uid}`,
    { headers, data: { fields: {
      activeRideId: { stringValue: id },
      publicationId: { stringValue: 'test' },
      progressRatio: { doubleValue: 0.1 },
      lastSeenAt: { timestampValue: new Date().toISOString() },
    } } },
  )

  const ids = [randomUUID(), randomUUID()]
  const requests = await Promise.all(ids.map((id) => call('acquire', id)))
  expect(requests.map((r) => r.status()).sort()).toEqual([200, 409])
  const granted = requests.findIndex((r) => r.ok())
  const first = ids[granted]
  const second = ids[1 - granted]
  const firstMotion = (await requests[granted].json()).motionId as string
  expect(firstMotion).not.toBe(first)
  expect((await call('renew', first)).ok()).toBe(true)
  expect((await createRecord(second)).status()).toBe(403)
  expect((await writeMotion(firstMotion)).ok()).toBe(true)
  expect((await writeMotion(firstMotion, otherTrailId)).ok()).toBe(false)
  expect((await writeFirestoreMotion(firstMotion, trailId)).ok()).toBe(true)
  expect((await writeFirestoreMotion(firstMotion, otherTrailId)).status()).toBe(403)
  expect((await writeMotion(second)).ok()).toBe(false)
  expect((await createRecord(firstMotion)).status()).toBe(403)
  expect((await createRecord(first)).ok()).toBe(true)
  expect((await createRecord(first)).status()).toBe(409)
  expect((await call('release', first)).ok()).toBe(true)
  const next = await call('acquire', second)
  expect(next.ok()).toBe(true)
  const secondMotion = (await next.json()).motionId as string
  expect((await writeMotion(secondMotion)).ok()).toBe(true)
  expect((await request.delete(motion(firstMotion))).ok()).toBe(true)
  expect(await (await request.get(motion(secondMotion))).json()).toMatchObject({ p: 'test' })

  // Advance the abandoned ride's expiry without making the suite wait 90 seconds.
  const patched = await request.patch(`${documents}/activeRides/${uid}?updateMask.fieldPaths=expiresAtMs`, {
    headers: owner, data: { fields: { expiresAtMs: { integerValue: '0' } } },
  })
  expect(patched.ok()).toBe(true)
  const third = randomUUID()
  const restart = await call('acquire', third)
  expect(restart.ok()).toBe(true)
  const thirdMotion = (await restart.json()).motionId as string
  expect((await call('renew', second)).ok()).toBe(false)
  expect((await call('release', second)).ok()).toBe(true)
  expect((await call('acquire', randomUUID())).status()).toBe(409)
  expect((await createRecord(second)).status()).toBe(403)
  expect((await writeMotion(secondMotion)).ok()).toBe(false)
  expect((await writeMotion(thirdMotion)).ok()).toBe(true)
  expect((await call('release', third)).ok()).toBe(true)
})

test('같은 계정의 다른 브라우저에서 일시정지 중 시작을 막고 종료 후 허용 @ride-lease', async ({ page, browser }, testInfo) => {
  test.setTimeout(150_000)
  await page.setViewportSize({ width: 800, height: 360 })
  page.setDefaultTimeout(25_000)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await guestStart(page)
  const uid = await readGuestUid(page)
  expect(uid).toBeTruthy()
  const storageState = await page.context().storageState({ indexedDB: true })
  const go = (tab: typeof page) => tab.getByRole('group', { name: '주행 제어' }).getByRole('button', { name: '주행 시작' })
  const pause = (tab: typeof page) => tab.getByRole('button', { name: '일시정지', exact: true })
  const end = (tab: typeof page) => tab.getByRole('button', { name: '주행 종료', exact: true })
  const resume = page.getByRole('button', { name: '재개', exact: true })
  await test.step('첫 브라우저에서 주행을 시작하고 일시정지', async () => {
    await loadIntroCourse(page)
    await go(page).click()
    await expect(pause(page)).toBeVisible({ timeout: 25_000 })
    await pause(page).click()
    await expect(resume).toBeVisible()
  })
  const second = await browser.newContext({
    baseURL: testInfo.project.use.baseURL,
    storageState,
    viewport: { width: 800, height: 360 },
  })
  try {
    const other = await second.newPage()
    other.setDefaultTimeout(25_000)
    await test.step('두 번째 브라우저의 같은 계정은 주행 시작이 차단됨', async () => {
      await other.goto('/', { waitUntil: 'domcontentloaded' })
      await guestStart(other)
      await chooseColosseumIfNeeded(other, false)
      await expect(other.getByRole('button', { name: '사용자 정보', exact: true })).toBeVisible({ timeout: 30_000 })
      expect(await readGuestUid(other)).toBe(uid)
      if (!(await go(other).isVisible())) {
        await loadIntroCourse(other, { hudMenu: true }).catch(async (error: unknown) => {
          await testInfo.attach('second-browser-controls', {
            body: await other.getByRole('button').evaluateAll((buttons) =>
              buttons.map((button) => button.getAttribute('aria-label') ?? button.textContent).join('\n')),
            contentType: 'text/plain',
          })
          throw error
        })
      }
      await go(other).click()
      await expect(other.getByRole('status').filter({ hasText: '다른 기기에서 주행 중입니다' })).toBeVisible({ timeout: 20_000 })
      await expect(end(other)).toBeHidden()
    })
    await test.step('첫 주행 종료 뒤 두 번째 브라우저에서 주행을 시작', async () => {
      await page.bringToFront()
      await expect(resume).toBeVisible()
      const released = page.waitForResponse((response) => response.url().endsWith('/activeRide') &&
        response.request().method() === 'POST' && response.request().postDataJSON()?.action === 'release')
      await end(page).click()
      expect((await released).ok()).toBe(true)
      await page.close()
      await other.bringToFront()
      await go(other).click()
      await expect(pause(other)).toBeVisible({ timeout: 25_000 })
    })
  } finally {
    await second.close().catch(() => {})
  }
})

test('공개 Trail 40명 동시 요청과 만석 후 다른 Trail 선택 @ride-lease', async ({ page, request }) => {
  test.setTimeout(150_000)
  const trailId = randomUUID()
  const alternative = randomUUID()
  const different = randomUUID()
  const publicationId = 'basic-intro-seoul-namsan'
  const documents = `projects/${project}/databases/(default)/documents`
  const base = `http://${firestore}/v1/${documents}`
  const text = (stringValue: string) => ({ stringValue })
  const integer = (value: number) => ({ integerValue: String(value) })
  const expires = Date.now() + 10 * 60_000
  const updatedAt = { timestampValue: new Date().toISOString() }
  const commit = await request.post(`${base}:commit`, { headers: owner, data: { writes: [
    ...[trailId, alternative, different].flatMap((id, i) => {
      const fields = {
        publicationId: text(id === different ? 'another-course' : publicationId),
        hostUid: text('fixture-host'),
        displayNumber: integer(341 + i),
        regionLabel: text('서울'),
        status: text('open'),
        visibility: text('open'),
      }
      return [
        { update: { name: `${documents}/trails/${id}`, fields } },
        { update: { name: `${documents}/openTrailListings/${id}`, fields: {
          ...fields, updatedAt, riderCount: integer(1),
        } } },
        { update: { name: `${documents}/trails/${id}/livePublicationRides/fixture-host`, fields: {
          publicationId: fields.publicationId, progressRatio: { doubleValue: 0.1 }, lastSeenAt: updatedAt,
        } } },
      ]
    }),
    { update: { name: `${documents}/trails/${trailId}/admissionSeats/capacity`, fields: { allocated: integer(38) } } },
    ...Array.from({ length: 38 }, (_, i) => ({ update: {
      name: `${documents}/trails/${trailId}/admissionSeats/${i}`,
      fields: { motionId: text(randomUUID()), expiresAtMs: integer(expires) },
    } })),
  ] } })
  expect(commit.ok()).toBe(true)

  const contenders = await Promise.all(Array.from({ length: 6 }, async () => {
    const signup = await request.post(`http://${auth}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`, {
      data: { returnSecureToken: true },
    })
    expect(signup.ok()).toBe(true)
    return { token: (await signup.json()).idToken as string, rideId: randomUUID() }
  }))
  const call = (rider: typeof contenders[number], action = 'acquire', selected = trailId) => request.post(
    `http://127.0.0.1:5001/${project}/asia-northeast3/activeRide`, {
      headers: { Authorization: `Bearer ${rider.token}` },
      data: { action, rideId: rider.rideId, trailId: selected },
    },
  )
  const decisions = await Promise.all(contenders.map((rider) => call(rider)))
  expect(decisions.map((response) => response.status()).sort()).toEqual([200, 200, 429, 429, 429, 429])
  const winner = contenders[decisions.findIndex((response) => response.ok())]
  const deniedIndex = decisions.findIndex((response) => response.status() === 429)
  expect((await decisions[deniedIndex].json()).error.details.reason).toBe('trail-full')
  expect((await call(winner)).status()).toBe(200)
  expect((await call(winner, 'acquire', alternative)).status()).toBe(409)

  await page.setViewportSize({ width: 800, height: 360 })
  await stubMapboxStyle(page)
  await page.goto(`/?trail=${trailId}`)
  await guestStart(page)
  await prepareManualRideInput(page)
  const start = page.getByRole('group', { name: '주행 제어' }).getByRole('button', { name: '주행 시작' })
  await start.click()
  const dialog = page.getByRole('dialog', { name: '이 Trail은 40명으로 만석입니다' })
  await expect(dialog).toBeVisible()
  expect(new URL(page.url()).searchParams.get('trail')).toBe(trailId)
  const option = dialog.getByRole('button', { name: 'Trail 342 선택' })
  await expect(option).toBeVisible({ timeout: 12_000 })
  await expect(dialog.getByRole('button', { name: /Trail 343/ })).toHaveCount(0)
  await option.click()
  await expect.poll(() => new URL(page.url()).searchParams.get('trail')).toBe(alternative)
  await expect(page.getByRole('button', { name: '일시정지', exact: true })).toHaveCount(0)
  await start.click()
  await expect(page.getByRole('button', { name: '일시정지', exact: true })).toBeVisible({ timeout: 25_000 })
  await page.getByRole('button', { name: '주행 종료', exact: true }).click()

  const denied = contenders.filter((_, i) => decisions[i].status() === 429)
  expect((await call(winner, 'release')).status()).toBe(200)
  const expire = await request.patch(`${base}/trails/${trailId}/admissionSeats/0?updateMask.fieldPaths=expiresAtMs`, {
    headers: owner, data: { fields: { expiresAtMs: integer(0) } },
  })
  expect(expire.ok()).toBe(true)
  const reclaimed = await Promise.all(denied.map((rider) => call(rider)))
  expect(reclaimed.map((response) => response.status()).sort()).toEqual([200, 200, 429, 429])
})

test('창 닫기·새로고침 해제 비콘은 text/plain 본문 토큰으로 release 만 받는다 @ride-lease', async ({ request }) => {
  const signedIn = await request.post(
    `http://${auth}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`,
    { data: { returnSecureToken: true } },
  )
  const { idToken } = await signedIn.json()
  const trailId = randomUUID()
  const documents = `http://${firestore}/v1/projects/${project}/databases/(default)/documents`
  expect((await request.patch(`${documents}/trails/${trailId}`, { headers: owner, data: { fields: {
    visibility: { stringValue: 'open' }, status: { stringValue: 'open' }, publicationId: { stringValue: 'test' },
  } } })).ok()).toBe(true)
  const url = `http://127.0.0.1:5001/${project}/asia-northeast3/activeRide`
  const beacon = (data: object) => request.post(url, {
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, data: JSON.stringify(data),
  })
  const first = randomUUID()
  expect((await request.post(url, { headers: { Authorization: `Bearer ${idToken}` },
    data: { action: 'acquire', rideId: first, trailId } })).ok()).toBe(true)
  expect((await beacon({ action: 'acquire', rideId: randomUUID(), trailId, idToken })).status()).toBe(400)
  expect((await beacon({ action: 'release', rideId: first })).status()).toBe(401)
  const blocked = await request.post(url, { headers: { Authorization: `Bearer ${idToken}` },
    data: { action: 'acquire', rideId: randomUUID(), trailId } })
  expect(blocked.status()).toBe(409)
  expect((await beacon({ action: 'release', rideId: first, idToken })).ok()).toBe(true)
  const next = randomUUID()
  expect((await request.post(url, { headers: { Authorization: `Bearer ${idToken}` },
    data: { action: 'acquire', rideId: next, trailId } })).ok()).toBe(true)
  expect((await request.post(url, { headers: { Authorization: `Bearer ${idToken}` },
    data: { action: 'release', rideId: next } })).ok()).toBe(true)
})

test('주행 중 새로고침하면 잠금이 풀려 바로 다시 시작된다 @ride-lease', async ({ page }) => {
  test.setTimeout(150_000)
  await page.setViewportSize({ width: 800, height: 360 })
  page.setDefaultTimeout(25_000)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await guestStart(page)
  await loadIntroCourse(page)
  const go = page.getByRole('group', { name: '주행 제어' }).getByRole('button', { name: '주행 시작' })
  const pause = page.getByRole('button', { name: '일시정지', exact: true })
  await go.click()
  await expect(pause).toBeVisible({ timeout: 25_000 })
  const beacon = page.waitForRequest((item) => item.url().endsWith('/activeRide') &&
    item.postData()?.includes('"action":"release"') === true && !item.headers()['authorization'])
  await page.reload({ waitUntil: 'domcontentloaded' })
  await beacon
  const startedAt = Date.now()
  await chooseColosseumIfNeeded(page, false)
  if (!(await go.isVisible().catch(() => false))) await loadIntroCourse(page, { hudMenu: true })
  await prepareManualRideInput(page).catch(() => {})
  await go.click()
  await expect(pause).toBeVisible({ timeout: 25_000 })
  await expect(page.getByRole('status').filter({ hasText: '다른 기기에서 주행 중입니다' })).toHaveCount(0)
  expect(Date.now() - startedAt, '90초 만료를 기다리지 않았다').toBeLessThan(80_000)
  await page.keyboard.press('Shift')
  await page.getByRole('button', { name: '주행 종료', exact: true }).click()
})

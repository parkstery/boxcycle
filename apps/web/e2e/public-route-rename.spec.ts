import { randomUUID } from 'node:crypto'
import type { APIRequestContext } from '@playwright/test'
import { test, expect } from './open-meteo-stub'
import { chooseColosseumIfNeeded } from './rideEntryHelpers'

const project = process.env.GCLOUD_PROJECT || 'boxcycle-dc2df'
const auth = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1'
const firestore = `http://127.0.0.1:8080/v1/projects/${project}/databases/(default)/documents`
const functionUrl = `http://127.0.0.1:5001/${project}/asia-northeast3/renamePublicRoute`
const headers = { Authorization: 'Bearer owner' }
const str = (stringValue: string) => ({ stringValue })

async function makeAccount(request: APIRequestContext, nickname: string) {
  const email = `${nickname}.${randomUUID()}@example.test`
  const res = await request.post(`${auth}/accounts:signUp?key=fake-api-key-for-emulator`, {
    data: { email, password: 'fixture-only-123', returnSecureToken: true },
  })
  expect(res.ok()).toBeTruthy()
  const { localId, idToken } = await res.json()
  const profile = await request.post(`${auth}/accounts:update?key=fake-api-key-for-emulator`, {
    data: { idToken, displayName: nickname, returnSecureToken: true },
  })
  expect(profile.ok()).toBeTruthy()
  const signIn = await request.post(`${auth}/accounts:signInWithPassword?key=fake-api-key-for-emulator`, {
    data: { email, password: 'fixture-only-123', returnSecureToken: true },
  })
  expect(signIn.ok()).toBeTruthy()
  const token = await signIn.json()
  const userDoc = await request.patch(`${firestore}/users/${localId}`, {
    headers, data: { fields: { nickname: str(nickname), tier: str('registered_free'), homeCountry: str('KR') } },
  })
  expect(userDoc.ok()).toBeTruthy()
  return { uid: localId as string, email, nickname, idToken: token.idToken as string,
    refreshToken: token.refreshToken as string }
}

test('퍼블릭 상세는 등록자를 표시하고 등록자·관리자만 공개 이름을 변경한다', async ({ page, request }) => {
  test.setTimeout(100_000)
  page.setDefaultTimeout(15_000)
  const [owner, other, reviewer] = await Promise.all([
    makeAccount(request, 'RouteOwner'),
    makeAccount(request, 'OtherRider'),
    makeAccount(request, 'RouteAdmin'),
  ])
  const reviewConfig = await request.patch(`${firestore}/config/routeReviewers`, {
    headers, data: { fields: { uids: { arrayValue: { values: [str(reviewer.uid)] } } } },
  })
  expect(reviewConfig.ok()).toBeTruthy()
  const publicationId = `rename-${randomUUID()}`
  const original = '서버 이름 수정 시험'
  const coordinates = JSON.stringify([[126.9896, 37.5569], [126.9922, 37.5574]])
  const seed = await request.patch(`${firestore}/routePublications/${publicationId}`, {
    headers,
    data: {
      fields: {
        publicTitle: str(original), routeId: str('rename-route-fixture'), status: str('published'),
        applicantUid: str(owner.uid), geometryCoordsJson: str(coordinates),
        snapshotProfile: str('cycling'), snapshotDistanceMeters: { doubleValue: 242 },
        createdAt: { timestampValue: new Date().toISOString() },
      },
    },
  })
  expect(seed.ok()).toBeTruthy()

  const rename = (token: string | null, expectedTitle: string, title: string) => request.post(functionUrl, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    data: { data: { publicationId, expectedTitle, title } },
  })
  await expect.poll(async () => {
    const catalog = await request.get(`${firestore}/catalogSnapshots/publicationListings`)
    return catalog.ok() && (await catalog.text()).includes(publicationId)
  }, { timeout: 30_000 }).toBe(true)
  expect((await rename(null, original, '로그인 없음')).status()).toBe(401)
  expect((await rename(other.idToken, original, '권한 없음')).status()).toBe(403)
  expect((await rename(owner.idToken, original, 'test@example.test')).status()).toBe(400)

  // Auth Emulator에서 발급한 실제 로그인 상태를 브라우저의 Firebase 영속 저장소로 복원한다.
  await page.addInitScript((account) => {
    localStorage.setItem('firebase:authUser:fake-api-key-for-emulator:[DEFAULT]', JSON.stringify({
      uid: account.uid, email: account.email, displayName: account.nickname, emailVerified: false,
      isAnonymous: false, apiKey: 'fake-api-key-for-emulator', appName: '[DEFAULT]',
      providerData: [{ uid: account.email, email: account.email, providerId: 'password' }],
      stsTokenManager: { accessToken: account.idToken, refreshToken: account.refreshToken,
        expirationTime: Date.now() + 3600_000 },
    }))
  }, owner)
  await page.setViewportSize({ width: 800, height: 360 })
  await page.goto('/')
  await expect(page.getByRole('button', { name: '사용자 정보' })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('dialog', { name: '인증', exact: true })).toBeHidden()
  await chooseColosseumIfNeeded(page, true)
  await page.getByRole('button', { name: 'Trail 메뉴', exact: true }).press('Enter', { timeout: 15_000 })
  await page.locator('#menu-panel').getByRole('button', { name: '퍼블릭 경로 목록' }).click()
  const list = page.getByRole('dialog', { name: '퍼블릭 경로', exact: true })
  const row = list.locator('button.oc-modal__item').filter({ hasText: original })
  await expect(row.getByText(owner.nickname, { exact: true })).toBeVisible()
  await list.getByRole('button', { name: `${original} 상세` }).click()
  const detail = page.getByRole('dialog', { name: '퍼블릭 경로 상세' })
  await expect(detail.getByText(owner.nickname, { exact: true })).toBeVisible()
  await expect(detail.getByText('0.24 km')).toBeVisible()
  await detail.getByRole('button', { name: '공개 이름 수정' }).click()
  await detail.getByRole('textbox', { name: '공개 이름' }).fill('등록자가 수정한 이름')
  await detail.getByRole('button', { name: '저장', exact: true }).click()
  await expect(detail.getByRole('status')).toHaveText('공개 이름을 저장했어요.')
  await expect(detail.getByRole('heading', { name: '등록자가 수정한 이름' })).toBeVisible()
  await detail.getByRole('button', { name: '목록으로' }).click()
  await expect(list.locator('button.oc-modal__item').filter({ hasText: '등록자가 수정한 이름' })).toBeVisible()

  const stale = await rename(reviewer.idToken, original, '오래된 수정')
  expect(stale.status()).toBe(409)
  expect((await stale.json()).error.details.currentTitle).toBe('등록자가 수정한 이름')
  expect((await rename(reviewer.idToken, '등록자가 수정한 이름', '관리자가 수정한 이름')).status()).toBe(200)
  expect((await rename(reviewer.idToken, '등록자가 수정한 이름', '관리자가 수정한 이름')).status()).toBe(200)
  await expect.poll(async () => {
    const catalog = await request.get(`${firestore}/catalogSnapshots/publicationListings`)
    return catalog.ok() && (await catalog.text()).includes('관리자가 수정한 이름')
  }, { timeout: 30_000 }).toBe(true)
  const source = await request.get(`${firestore}/routePublications/${publicationId}`)
  expect((await source.json()).fields).toMatchObject({
    publicTitle: str('관리자가 수정한 이름'), geometryCoordsJson: str(coordinates),
    routeId: str('rename-route-fixture'), applicantUid: str(owner.uid),
  })
  const historyPath = `${firestore}/routePublications/${publicationId}/titleHistory`
  const history = await request.get(historyPath, { headers })
  expect((await history.json()).documents).toHaveLength(2)
  const publicHistory = await request.get(historyPath)
  expect(publicHistory.status()).toBe(403)
})

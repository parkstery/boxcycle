import { randomUUID } from "node:crypto";
import type { APIRequestContext, Page } from "@playwright/test";
import { expect, test } from "./open-meteo-stub";
import { str } from "../scripts/entry-read-audit/seed-emulator";
import { chooseColosseumIfNeeded } from "./rideEntryHelpers";

/**
 * 생년월일 필수(Chief 2026-12-16): 가입 카드와 기존 회원 확인 카드.
 * 만 16세 미만은 서버·화면 모두 거절, 저장 뒤 소통 설정에 생년월일과 채팅 쓰기 여부가 남는다.
 */
const authUrl = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1";
const password = "birth-date-demo-only";
const year = new Date().getUTCFullYear();

async function member(request: APIRequestContext, withNickname: boolean) {
  const nickname = `birth${randomUUID().slice(0, 8)}`;
  const email = `${nickname}@example.test`;
  const signedUp = await request.post(`${authUrl}/accounts:signUp?key=fake-api-key`, {
    data: { email, password, returnSecureToken: true },
  });
  expect(signedUp.ok()).toBe(true);
  const { localId: uid, idToken } = await signedUp.json();
  if (withNickname) {
    expect((await request.post(`${authUrl}/accounts:update?key=fake-api-key`, {
      data: { idToken, displayName: nickname },
    })).ok()).toBe(true);
    const firestoreUrl = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/boxcycle-dc2df/databases/(default)/documents`;
    const headers = { Authorization: "Bearer owner" };
    expect((await request.patch(`${firestoreUrl}/nicknames/${nickname}`, {
      headers, data: { fields: { ownerUid: str(uid) } },
    })).ok()).toBe(true);
    expect((await request.patch(`${firestoreUrl}/users/${uid}`, {
      headers,
      data: { fields: { nickname: str(nickname), nicknameKey: str(nickname), tier: str("registered_free"), homeCountry: str("KR") } },
    })).ok()).toBe(true);
  }
  return { uid, email, nickname };
}

async function signIn(page: Page, email: string) {
  await page.setViewportSize({ width: 800, height: 360 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.evaluate(async ({ email, password }) => {
    const auth = await import("/scripts/entry-read-audit/page-signin.ts");
    return auth.signInWithEmail(email, password);
  }, { email, password });
}

async function settings(page: Page) {
  return page.evaluate(async () => {
    const { getFirebaseAuth } = await import("/src/lib/firebase/app.ts");
    const { sendSocialCommand } = await import("/src/lib/social/repo/socialActionsApi.ts");
    return sendSocialCommand(getFirebaseAuth().currentUser!, { action: "getSocialSettings" });
  });
}

test.beforeEach(() => {
  expect(process.env.FIRESTORE_EMULATOR_HOST).toMatch(/^(127\.0\.0\.1|localhost):\d+$/);
  test.skip(process.env.RTW_E2E_WITH_FUNCTIONS !== "1", "Functions emulator required");
});

test("가입 카드는 생년월일을 필수로 받고 만 16세 미만을 거절한다", async ({ page, request }) => {
  test.setTimeout(90_000);
  const rider = await member(request, false);
  await signIn(page, rider.email);
  // 출발 위치 고르기가 닉네임 카드보다 먼저 뜬다(로그인 확인 뒤라 2.5초보다 늦을 수 있다)
  await page.getByRole("dialog", { name: "어디에서 시작할까요?" }).waitFor({ timeout: 20_000 });
  await chooseColosseumIfNeeded(page, false);
  const card = page.getByRole("region", { name: "닉네임 설정" });
  await expect(card).toBeVisible({ timeout: 20_000 });
  await card.getByRole("textbox", { name: "닉네임" }).fill(rider.nickname);
  await card.getByRole("combobox", { name: "국가" }).selectOption("KR");
  const submit = card.getByRole("button", { name: "가입 완료" });
  await submit.click();
  await expect(card.getByRole("alert")).toHaveText("생년월일을 입력해 주세요.");
  const birth = card.getByLabel("생년월일");
  await birth.fill(`${year - 15}-01-01`);
  await submit.click();
  await expect(card.getByRole("alert")).toHaveText("만 16세 이상부터 가입할 수 있습니다.");
  await birth.fill(`${year - 17}-01-01`);
  await submit.click();
  await expect(card).toBeHidden({ timeout: 20_000 });
  expect(await settings(page)).toEqual({ enabled: false, birthDate: `${year - 17}-01-01`, chatWriter: false });
});

test("생년월일 없는 기존 회원은 한 번 입력하고, 저장 뒤 다시 묻지 않는다", async ({ page, request }) => {
  test.setTimeout(90_000);
  const rider = await member(request, true);
  await signIn(page, rider.email);
  const card = page.getByRole("dialog", { name: "인증", exact: true });
  await expect(card.getByRole("heading", { name: "생년월일 확인" })).toBeVisible({ timeout: 20_000 });
  const birth = card.getByLabel("생년월일");
  await birth.fill(`${year - 10}-06-01`);
  await card.getByRole("button", { name: "확인", exact: true }).click();
  await expect(card.getByRole("alert")).toHaveText("만 16세 이상부터 가입할 수 있습니다.");
  await birth.fill("1990-06-01");
  await card.getByRole("button", { name: "확인", exact: true }).click();
  await expect(card.getByRole("heading", { name: "생년월일 확인" })).toBeHidden({ timeout: 20_000 });
  expect(await settings(page)).toEqual({ enabled: false, birthDate: "1990-06-01", chatWriter: true });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByRole("button", { name: "사용자 정보", exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "생년월일 확인" })).toHaveCount(0);
});

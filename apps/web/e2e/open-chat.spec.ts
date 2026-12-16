import { randomUUID } from "node:crypto";
import { hostFor } from "../../../scripts/emulatorPorts.mjs";
import { str } from "../scripts/entry-read-audit/seed-emulator";
import { expect, test } from "./open-meteo-stub";
import { chooseColosseumIfNeeded, ensureRideInputReady, loadIntroCourse, setSpeedKmh } from "./rideEntryHelpers";

test("Public Trail Open Chat streams messages and follows the last ride release", async ({ page, request }) => {
  test.setTimeout(150_000);
  const firestore = process.env.FIRESTORE_EMULATOR_HOST;
  test.skip(!firestore || process.env.RTW_E2E_WITH_FUNCTIONS !== "1", "Firebase emulators required");
  expect(firestore).toMatch(/^(127\.0\.0\.1|localhost):\d+$/);
  const project = process.env.GCLOUD_PROJECT || "boxcycle-dc2df";
  const docs = `http://${firestore}/v1/projects/${project}/databases/(default)/documents`;
  const auth = `http://${hostFor("auth")}/identitytoolkit.googleapis.com/v1`;
  const endpoint = `http://${hostFor("functions")}/${project}/asia-northeast3/rideChat`;
  const password = "isolated-chat-test-only";

  async function seed(path: string, fields: object) {
    const result = await request.patch(`${docs}/${path}`, { headers: { Authorization: "Bearer owner" }, data: { fields } });
    expect(result.ok(), path).toBe(true);
  }

  async function signUp(member: boolean, socialEnabled = true, birthDate = "1990-01-01") {
    const nickname = `chat${randomUUID().slice(0, 8)}`;
    const email = `${nickname}@example.test`;
    const response = await request.post(`${auth}/accounts:signUp?key=fake-api-key`, {
      data: member ? { email, password, returnSecureToken: true } : { returnSecureToken: true },
    });
    expect(response.ok()).toBe(true);
    const { localId: uid, idToken } = await response.json();
    if (member) {
      const profile = await request.post(`${auth}/accounts:update?key=fake-api-key`, { data: { idToken, displayName: nickname } });
      expect(profile.ok()).toBe(true);
      await Promise.all([
        seed(`nicknames/${nickname}`, { ownerUid: str(uid) }),
        seed(`users/${uid}`, { nickname: str(nickname), nicknameKey: str(nickname), tier: str("registered_free") }),
        seed(`socialSettings/${uid}`, {
          enabled: { booleanValue: socialEnabled }, birthDate: str(birthDate), updatedAt: { timestampValue: new Date().toISOString() },
        }),
      ]);
    }
    return { uid, idToken, email };
  }

  // 만 17세 회원 — 채팅은 보기만(Chief 12-16: 쓰기는 만 19세 이상)
  const teenBirth = `${new Date().getUTCFullYear() - 17}-01-01`;
  const [rider, second, guest, teen] = await Promise.all([
    signUp(true, false), signUp(true), signUp(false), signUp(true, true, teenBirth),
  ]);
  const act = (idToken: string, data: object) => request.post(endpoint, { headers: { Authorization: `Bearer ${idToken}` }, data });
  await page.setViewportSize({ width: 800, height: 360 });
  await page.goto("/?fps=1", { waitUntil: "domcontentloaded" });
  await page.addStyleTag({ content: ".fps-panel { pointer-events: none !important; }" });
  await page.evaluate(async ({ email, password }) => {
    const auth = await import("/scripts/entry-read-audit/page-signin.ts");
    return auth.signInWithEmail(email, password);
  }, { email: rider.email, password });
  const country = page.getByRole("dialog", { name: "인증", exact: true });
  await expect(country.getByRole("heading", { name: "국가 확인" })).toBeVisible({ timeout: 20_000 });
  await country.getByRole("combobox", { name: "국가" }).selectOption("KR");
  await country.getByRole("button", { name: "확인", exact: true }).click();
  await chooseColosseumIfNeeded(page, true);
  await expect(page.getByRole("button", { name: "Open Chat", exact: true })).toBeVisible({ timeout: 15_000 });
  await loadIntroCourse(page, { hudMenu: true });
  await ensureRideInputReady(page);
  await page.evaluate(() => {
    const values: string[] = [];
    const observer = new MutationObserver(() => {
      const value = document.querySelector('[aria-label="출발 카운트다운"]')?.textContent?.match(/[321]/)?.[0];
      if (value && value !== values.at(-1)) values.push(value);
      if (values.length === 3) observer.disconnect();
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    Object.assign(window, { rideChatCountdown: values });
  });
  const acquired = page.waitForRequest((item) => item.url().endsWith("/activeRide") && item.postDataJSON()?.action === "acquire");
  await page.getByRole("button", { name: "주행 시작", exact: true }).click();
  const { trailId, rideObservationEnabled } = (await acquired).postDataJSON();
  expect(rideObservationEnabled).toBe(false);
  await expect.poll(() => page.evaluate(() => (window as Window & { rideChatCountdown: string[] }).rideChatCountdown),
    { timeout: 25_000 }).toEqual(["3", "2", "1"]);
  await expect(page.getByRole("button", { name: "일시정지", exact: true })).toBeVisible({ timeout: 25_000 });

  const elevationGraph = page.getByRole("img", { name: "경로 표고 그래프", exact: true });
  await expect(elevationGraph).toBeVisible({ timeout: 20_000 });
  // 메뉴의 기존 경로 조작은 running·paused 어느 상태에서도 사라지면 안 된다.
  async function checkRouteSources() {
    await page.getByRole("button", { name: "Trail 메뉴", exact: true }).press("Enter");
    const menu = page.locator("#menu-panel");
    for (const [name, label] of [
      ["내 경로 목록", "내 경로"], ["퍼블릭 경로 목록", "퍼블릭"], ["입문 경로 목록", "입문"],
    ]) {
      const button = menu.getByRole("button", { name, exact: true });
      await expect(button).toBeVisible();
      const box = await button.boundingBox();
      expect(box!.y + box!.height).toBeLessThanOrEqual(360);
      await button.click();
      const modal = page.locator(".oc-modal");
      await expect(modal).toBeVisible();
      await expect(modal.getByRole("navigation", { name: "경로 출처" })
        .getByRole("button", { name: label, exact: true })).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press("Escape");
      await expect(modal).toBeHidden();
    }
    await menu.getByRole("button", { name: "메뉴 닫기", exact: true }).click();
    await expect(elevationGraph).toBeVisible();
  }
  await checkRouteSources();
  await page.getByRole("button", { name: "일시정지", exact: true }).click();
  await expect(page.locator(".fps-panel__value")).toHaveText("정지", { timeout: 10_000 });
  await checkRouteSources();
  await expect(page.locator(".fps-panel__value")).toHaveText("정지");
  await expect(elevationGraph).toBeVisible();
  await page.getByRole("button", { name: "재개", exact: true }).click();
  await expect(page.getByRole("button", { name: "일시정지", exact: true })).toBeVisible();

  const opened = page.getByRole("button", { name: "Open Chat", exact: true });
  await expect(opened).toBeVisible();
  await page.getByRole("button", { name: "Trail 메뉴", exact: true }).press("Enter");
  const trailMenu = page.locator("#menu-panel");
  await expect(trailMenu).toBeVisible();
  await trailMenu.getByRole("button", { name: "Open Chat", exact: true }).click();
  const chat = page.getByRole("dialog", { name: "Open Chat" });
  await chat.getByRole("button", { name: "주행 설정", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "주행 설정", exact: true });
  const consent = settings.getByRole("switch", { name: "라이더 소통" });
  await expect(consent).toBeEnabled();
  await expect(consent).not.toBeChecked();
  await consent.click();
  await settings.getByRole("button", { name: "라이더 소통 켜기", exact: true }).click();
  await expect(consent).toBeChecked({ timeout: 20_000 });
  await settings.getByRole("button", { name: "주행 설정 닫기" }).click();
  const armed = page.waitForResponse(async (response) => response.url().endsWith("/rideChat")
    && response.request().postDataJSON()?.action === "arm" && response.ok() && (await response.json()).armed === true);
  const joined = page.waitForResponse((response) => response.url().endsWith("/rideChat")
    && response.request().postDataJSON()?.action === "join");
  await chat.getByRole("button", { name: "Online", exact: true }).click();
  const joinResponse = await joined;
  expect(joinResponse.ok(), await joinResponse.text()).toBe(true);
  const message = chat.getByRole("textbox", { name: "메시지 입력" });
  await expect(message).toBeVisible({ timeout: 15_000 });
  await armed;
  await message.fill("먼저 출발합니다");
  await chat.getByRole("button", { name: "보내기" }).click();
  await expect(chat.getByText("먼저 출발합니다")).toBeVisible();
  const secondSession = randomUUID();
  const guestSession = randomUUID();
  const secondJoin = await act(second.idToken, { action: "join", trailId, sessionId: secondSession, mode: "online" });
  expect(secondJoin.ok()).toBe(true);
  const { room } = await secondJoin.json();
  const observerJoin = await act(guest.idToken, { action: "join", trailId, sessionId: guestSession, mode: "offline" });
  expect(observerJoin.ok()).toBe(true);
  expect((await observerJoin.json()).room).toEqual(room);
  const observed = await act(guest.idToken, { action: "history", room, sessionId: guestSession, before: 1 });
  expect(observed.ok()).toBe(true);
  expect((await observed.json()).messages).toEqual([expect.objectContaining({ text: "먼저 출발합니다" })]);
  expect((await act(guest.idToken, { action: "send", room, sessionId: guestSession, requestId: randomUUID(), body: "관전 발신" })).status()).toBe(400);
  const teenSession = randomUUID();
  const teenOnline = await act(teen.idToken, { action: "join", trailId, sessionId: teenSession, mode: "online" });
  expect(teenOnline.status()).toBe(403);
  expect(await teenOnline.text()).toContain("만 19세 이상");
  const teenJoin = await act(teen.idToken, { action: "join", trailId, sessionId: teenSession, mode: "offline" });
  expect(teenJoin.ok()).toBe(true);
  const teenRead = await act(teen.idToken, { action: "history", room, sessionId: teenSession, before: 1 });
  expect((await teenRead.json()).messages).toEqual([expect.objectContaining({ text: "먼저 출발합니다" })]);
  const teenSend = { action: "send", room, sessionId: teenSession, requestId: randomUUID(), body: "미성년 발신" };
  expect((await act(teen.idToken, teenSend)).status()).toBe(400);
  expect((await act(teen.idToken, { action: "mode", room, sessionId: teenSession, mode: "online" })).ok()).toBe(false);
  expect(await (await act(teen.idToken, { action: "listInvites", sessionId: teenSession })).json()).toEqual({ invites: [] });
  const reply = await act(second.idToken, { action: "send", room, sessionId: secondSession, requestId: randomUUID(), body: "잘 보입니다" });
  expect(reply.ok()).toBe(true);
  await expect(chat.getByText("잘 보입니다")).toBeVisible();
  const chatSize = await chat.boundingBox();
  expect(chatSize?.width).toBeLessThanOrEqual(270);
  expect(chatSize?.height).toBeLessThanOrEqual(178);
  const rows = chat.getByRole("listitem");
  for (const row of await rows.all()) {
    expect((await row.boundingBox())?.height).toBeLessThanOrEqual(26);
  }
  for (const action of ["Online", "Offline 관전", "채팅 초대", "방 종료", "닫기"]) {
    await chat.getByRole("button", { name: action, exact: true }).click({ trial: true });
  }

  const camera = page.getByRole("group", { name: "Quick Camera" }).locator(".camera-view-menu__trigger");
  await camera.click();
  await page.getByRole("menu", { name: "카메라 선택" }).locator('[data-camera-slot="3"]').click();
  await expect(camera.locator(".camera-view-menu__item-num")).toHaveText("3");
  await page.keyboard.press("Shift");
  await page.getByRole("button", { name: "일시정지", exact: true }).click();
  await expect(page.locator(".fps-panel__value")).toHaveText("정지", { timeout: 10_000 });
  await page.getByRole("button", { name: "재개", exact: true }).click();
  await expect(page.getByRole("button", { name: "일시정지", exact: true })).toBeVisible();
  await setSpeedKmh(page, 45);
  await expect.poll(async () => Number.parseFloat(await page.getByLabel("주행 누적 거리", { exact: true }).innerText()),
    { timeout: 25_000 }).toBeGreaterThan(0.11);
  await page.keyboard.press("Shift");
  await page.getByRole("button", { name: "주행 종료", exact: true }).click();
  const summary = page.getByRole("region", { name: "주행 결과", exact: true });
  await expect(summary).toBeVisible();
  // As the result settles it can switch from the header close button to the unsaved-route actions.
  const resultAction = summary.locator(".ride-summary__close")
    .or(summary.getByRole("button", { name: "저장 안 함", exact: true })).first();
  await Promise.all([
    resultAction.click({ trial: true, timeout: 12_000 }),
    expect(chat.getByText(/초 뒤 퇴장/)).toBeVisible({ timeout: 25_000 }),
  ]);
  await expect(chat.getByRole("button", { name: "남기" })).toBeVisible();
  await expect(chat.getByText("채팅 참여가 종료되었습니다.")).toBeVisible({ timeout: 15_000 });
  await expect(chat.getByText("잘 보입니다")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "주행 종료", exact: true })).toBeHidden();
});

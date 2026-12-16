import { randomUUID } from "node:crypto";
import { expect, test } from "./open-meteo-stub";
import { str } from "../scripts/entry-read-audit/seed-emulator";
import { chooseColosseumIfNeeded, ensureRideInputReady, loadIntroCourse, setSpeedKmh } from "./rideEntryHelpers";

test("registered rider opts in from settings, opens the floating window beside account, then rides with social off", async ({ page, request }, testInfo) => {
  test.setTimeout(120_000);
  expect(process.env.FIRESTORE_EMULATOR_HOST).toMatch(/^(127\.0\.0\.1|localhost):\d+$/);
  const settingsTargets: number[] = [];
  const inboxTargets: number[] = [];
  const connectionsTargets: number[] = [];
  const removedTargets = new Set<number>();
  const socialCommands: string[] = [];
  const leases: { action: string; rideObservationEnabled?: boolean; rideObservation?: unknown; at: number }[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (request.method() !== "POST") return;
    if (url.pathname.endsWith("/riderSocial")) socialCommands.push(request.postDataJSON().data.action);
    if (url.pathname.endsWith("/activeRide")) leases.push({ ...request.postDataJSON(), at: Date.now() });
    if (!url.pathname.endsWith("/Listen/channel")) return;
    // The Firestore Web SDK uses temporary Listen targets for getDoc/getDocs.
    for (const [key, value] of new URLSearchParams(request.postData() ?? "")) {
      if (!/^req\d+___data__$/.test(key)) continue;
      const frame = JSON.parse(value);
      if (typeof frame.removeTarget === "number") removedTargets.add(frame.removeTarget);
      const target = frame.addTarget;
      if (!target) continue;
      if (value.includes("/socialSettings/")) settingsTargets.push(target.targetId);
      if (value.includes("/socialInbox/")) inboxTargets.push(target.targetId);
      if (value.includes('"collectionId":"socialConnections"')) connectionsTargets.push(target.targetId);
    }
  });
  const nickname = `social${randomUUID().slice(0, 8)}`;
  const email = `${nickname}@example.test`;
  const password = "social-demo-only-password";
  const authUrl = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1";
  const signedUp = await request.post(`${authUrl}/accounts:signUp?key=fake-api-key`, {
    data: { email, password, returnSecureToken: true },
  });
  expect(signedUp.ok()).toBe(true);
  const { localId: uid, idToken } = await signedUp.json();
  const profile = await request.post(`${authUrl}/accounts:update?key=fake-api-key`, {
    data: { idToken, displayName: nickname },
  });
  expect(profile.ok()).toBe(true);
  const firestoreUrl = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/boxcycle-dc2df/databases/(default)/documents`;
  const headers = { Authorization: "Bearer owner" };
  const reserved = await request.patch(`${firestoreUrl}/nicknames/${nickname}`, {
    headers, data: { fields: { ownerUid: str(uid) } },
  });
  expect(reserved.ok()).toBe(true);
  const member = await request.patch(`${firestoreUrl}/users/${uid}`, {
    headers, data: { fields: { nickname: str(nickname), nicknameKey: str(nickname), tier: str("registered_free") } },
  });
  expect(member.ok()).toBe(true);
  // 가입 때 넣은 생년월일(Chief 12-16) — 소통은 아직 꺼진 상태
  const birth = await request.patch(`${firestoreUrl}/socialSettings/${uid}`, {
    headers, data: { fields: { birthDate: str("1990-01-01") } },
  });
  expect(birth.ok()).toBe(true);

  await page.setViewportSize({ width: 800, height: 360 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const signedIn = await page.evaluate(async ({ email, password }) => {
    const auth = await import("/scripts/entry-read-audit/page-signin.ts");
    return auth.signInWithEmail(email, password);
  }, { email, password });
  expect(signedIn).toBe(uid);
  const country = page.getByRole("dialog", { name: "인증", exact: true });
  await expect(country.getByRole("heading", { name: "국가 확인" })).toBeVisible({ timeout: 20_000 });
  await country.getByRole("combobox", { name: "국가" }).selectOption("KR");
  await country.getByRole("button", { name: "확인", exact: true }).click();
  await expect(country).toBeHidden();
  await chooseColosseumIfNeeded(page, true);
  const account = page.getByRole("button", { name: "사용자 정보", exact: true });
  const launcher = page.getByRole("button", { name: "라이더 소통", exact: true });
  const window = page.getByRole("dialog", { name: "라이더 소통", exact: true });
  await expect(account).toBeVisible();
  await expect(launcher).toHaveCount(0);
  await page.getByRole("button", { name: "Open Chat", exact: true }).click();
  const chatSetup = page.getByRole("dialog", { name: "Open Chat", exact: true });
  await expect(chatSetup.getByText("주행 설정에서 라이더 소통을 켜 주세요.")).toBeVisible();
  await chatSetup.getByRole("button", { name: "닫기", exact: true }).click();
  const accountLayout = () => account.evaluate((button) => {
    const rect = button.getBoundingClientRect();
    const style = getComputedStyle(button);
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height,
      radius: style.borderRadius, mask: getComputedStyle(button, "::before").maskImage };
  });
  const originalAccount = await accountLayout();
  expect(originalAccount).toMatchObject({ y: 0, height: 32 });
  expect(originalAccount.x + originalAccount.width).toBe(800);
  expect(originalAccount.mask).toContain("data:image/svg+xml");
  const settings = page.getByRole("dialog", { name: "주행 설정", exact: true });
  const socialSwitch = settings.getByRole("switch", { name: "라이더 소통", exact: true });
  async function openSettings() {
    const menu = page.locator("#menu-panel");
    const settingsButton = menu.getByRole("button", { name: "주행 설정", exact: true });
    if (!(await settingsButton.isVisible())) await page.getByRole("button", { name: "메뉴 열기", exact: true }).click();
    await expect(menu.getByRole("button", { name: "내 경로 목록", exact: true })).toBeVisible();
    await expect(menu.getByRole("button", { name: "라이더 소통", exact: true })).toHaveCount(0);
    const trailhead = menu.getByRole("region", { name: "Trailhead · Trail", exact: true });
    await expect(trailhead.locator(".trail-hub__context").getByText("Trailhead", { exact: true })).toBeVisible();
    await settingsButton.click();
    await expect(settings).toBeVisible();
  }
  await openSettings();
  const panel = settings.locator(".settings-surface__panel");
  const controls = ["코칭 문구", "페이서", "음성 안내", "효과음", "배경 음악", "라이더 소통"];
  for (const name of controls) await expect(settings.getByRole("switch", { name, exact: true })).toBeInViewport();
  await expect(socialSwitch).toBeEnabled();
  await expect(socialSwitch).not.toBeChecked();
  const settingsSize = await panel.evaluate((element) => [element.offsetWidth, element.offsetHeight]);
  expect(settingsSize[0]).toBe(276);
  expect(settingsSize[1]).toBeLessThan(180);
  expect(settingsTargets).toHaveLength(1);
  expect(inboxTargets).toEqual([]);
  expect(connectionsTargets).toEqual([]);
  expect(socialCommands).toEqual([]);
  await socialSwitch.click();
  expect(await panel.evaluate((element) => [element.offsetWidth, element.offsetHeight])).toEqual(settingsSize);
  await settings.getByRole("button", { name: "라이더 소통 켜기", exact: true }).click();
  await expect(socialSwitch).toBeChecked({ timeout: 18_000 });
  await settings.getByRole("button", { name: "주행 설정 닫기" }).click();
  await expect(launcher).toBeVisible();
  await expect(launcher).toHaveCSS("border-radius", "50%");
  expect(await accountLayout()).toEqual(originalAccount);
  await expect(window).toHaveCount(0);
  expect(inboxTargets).toEqual([]);
  const accountBox = await account.boundingBox();
  const launcherBox = await launcher.boundingBox();
  expect(accountBox && launcherBox && launcherBox.x + launcherBox.width <= accountBox.x).toBeTruthy();
  await launcher.click();
  await expect(window.getByText("받은 소식이 없습니다.")).toBeVisible();
  const tabs = window.getByRole("navigation", { name: "라이더 소통" });
  await expect(tabs.getByRole("button", { name: "알림함" })).toHaveAttribute("aria-pressed", "true");
  await expect(tabs.getByRole("button", { name: "연결된 라이더" })).toBeVisible();
  await expect(tabs.getByRole("button", { name: "같이 달린 라이더" })).toBeVisible();
  expect(inboxTargets).toHaveLength(1);
  await expect.poll(() => removedTargets.has(inboxTargets[0])).toBe(true);
  const box = await window.boundingBox();
  expect(box && box.width < 400 && box.height <= 80 && box.y >= 0 && box.y + box.height <= 360).toBeTruthy();
  await page.keyboard.press("Escape");
  await expect(window).toHaveCount(0);
  await expect(launcher).toBeFocused();
  await openSettings();
  await socialSwitch.click();
  await expect(socialSwitch).not.toBeChecked({ timeout: 18_000 });
  await settings.getByRole("button", { name: "주행 설정 닫기" }).click();
  await expect(launcher).toHaveCount(0);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(account).toBeVisible();
  await chooseColosseumIfNeeded(page, true);
  await expect.poll(() => settingsTargets.length).toBe(2);
  await expect(launcher).toHaveCount(0);
  // The visible edge tab may disappear when idle HUD settles after reload.
  await loadIntroCourse(page, { pick: "longest", hudMenu: true });
  await chooseColosseumIfNeeded(page, true);
  await ensureRideInputReady(page);
  await page.getByRole("button", { name: "주행 시작", exact: true }).click();
  const pause = page.getByRole("button", { name: "일시정지", exact: true });
  await expect(pause).toBeVisible({ timeout: 30_000 });
  await expect(launcher).toHaveCount(0);
  await pause.click();
  await page.getByRole("button", { name: "재개", exact: true }).click();
  await expect(pause).toBeVisible();
  await setSpeedKmh(page, 45);
  await expect.poll(async () => Number.parseFloat(await page.getByLabel("주행 누적 거리", { exact: true }).innerText()),
    { timeout: 20_000 }).toBeGreaterThan(0.11);
  await page.keyboard.press("Shift");
  await page.getByRole("button", { name: "주행 종료", exact: true }).press("Enter", { timeout: 10_000 });
  await expect(page.getByRole("region", { name: "주행 결과", exact: true })).toBeVisible();
  await expect.poll(() => leases.some((lease) => lease.action === "release")).toBe(true);
  await expect(launcher).toHaveCount(0);
  expect(settingsTargets).toHaveLength(2);
  expect(inboxTargets).toHaveLength(1);
  expect(connectionsTargets).toEqual([]);
  expect(socialCommands).toEqual(["setSocialEnabled", "setSocialEnabled"]);
  expect(leases.filter(({ action }) => action !== "renew").map(({ action }) => action)).toEqual(["acquire", "release"]);
  expect(leases.every((lease, index) => lease.action !== "renew" || lease.at - leases[index - 1].at >= 24_000)).toBe(true);
  expect(leases.every((lease) => lease.rideObservationEnabled !== true && lease.rideObservation === undefined)).toBe(true);
  await testInfo.attach("social-traffic", {
    contentType: "application/json",
    body: JSON.stringify({
      settingsTargets: settingsTargets.length,
      inboxTargets: inboxTargets.length,
      connectionsTargets: connectionsTargets.length,
      inboxTargetReleased: removedTargets.has(inboxTargets[0]),
      socialCommands,
      activeRideActions: leases.map(({ action }) => action),
    }),
  });
});

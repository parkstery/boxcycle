import { createHash, randomUUID } from "node:crypto";
import { hostFor } from "../../../scripts/emulatorPorts.mjs";
import { str } from "../scripts/entry-read-audit/seed-emulator";
import { expect, test } from "./open-meteo-stub";
import { chooseColosseumIfNeeded, guestStart } from "./rideEntryHelpers";

test("independent Open Chat, block changes, and consented Private Chat", async ({ page, browser, request }) => {
  test.setTimeout(140_000);
  const firestore = process.env.FIRESTORE_EMULATOR_HOST;
  test.skip(!firestore || process.env.RTW_E2E_WITH_FUNCTIONS !== "1", "Firebase emulators required");
  expect(firestore).toMatch(/^(127\.0\.0\.1|localhost):\d+$/);
  const project = process.env.GCLOUD_PROJECT || "boxcycle-dc2df";
  const docs = `http://${firestore}/v1/projects/${project}/databases/(default)/documents`;
  const auth = `http://${hostFor("auth")}/identitytoolkit.googleapis.com/v1`;
  const api = `http://${hostFor("functions")}/${project}/asia-northeast3`;
  const db = `http://${hostFor("database")}`;
  const password = "isolated-chat-test-only";
  const timestamp = () => ({ timestampValue: new Date().toISOString() });
  const enabled = { booleanValue: true };
  type Account = { uid: string; idToken: string; email: string; nickname: string };

  async function put(path: string, fields: object) {
    const result = await request.patch(`${docs}/${path}`, { headers: { Authorization: "Bearer owner" }, data: { fields } });
    expect(result.ok(), path).toBe(true);
  }

  async function account(member: boolean): Promise<Account> {
    const nickname = `rooms${randomUUID().slice(0, 8)}`;
    const email = `${nickname}@example.test`;
    const result = await request.post(`${auth}/accounts:signUp?key=fake-api-key`, {
      data: member ? { email, password, returnSecureToken: true } : { returnSecureToken: true },
    });
    expect(result.ok()).toBe(true);
    const { localId: uid, idToken } = await result.json();
    if (member) {
      const profile = await request.post(`${auth}/accounts:update?key=fake-api-key`, { data: { idToken, displayName: nickname } });
      expect(profile.ok()).toBe(true);
      await Promise.all([
        put(`nicknames/${nickname}`, { ownerUid: str(uid) }),
        put(`users/${uid}`, { nickname: str(nickname), nicknameKey: str(nickname), tier: str("registered_free") }),
        put(`socialSettings/${uid}`, { enabled, birthDate: str("1990-01-01"), updatedAt: timestamp() }),
      ]);
    }
    return { uid, idToken, email, nickname };
  }

  async function connect(first: Account, second: Account) {
    const uids = [first.uid, second.uid].sort();
    const id = createHash("sha256").update(JSON.stringify(uids)).digest("hex");
    await put(`socialConnections/${id}`, {
      participantUids: { arrayValue: { values: uids.map(str) } },
      requesterUid: str(first.uid), recipientUid: str(second.uid),
      status: str("accepted"), requestId: str(randomUUID()), updatedAt: timestamp(),
    });
  }

  const [alice, bob, carol, guest] = await Promise.all([account(true), account(true), account(true), account(false)]);
  await Promise.all([connect(alice, bob), connect(alice, carol)]);
  const bobSession = randomUUID();
  const carolSession = randomUUID();
  const guestSession = randomUUID();
  const act = (actor: Account, data: object) => request.post(`${api}/rideChat`, {
    headers: { Authorization: `Bearer ${actor.idToken}` }, data,
  });
  const send = (actor: Account, sessionId: string, room: object, body: string) =>
    act(actor, { action: "send", room, sessionId, requestId: randomUUID(), body });
  async function history(actor: Account, sessionId: string, room: object) {
    const result = await act(actor, { action: "history", room, sessionId, before: Number.MAX_SAFE_INTEGER });
    expect(result.ok()).toBe(true);
    const { messages } = await result.json();
    return messages.map((message: { text: string }) => message.text) as string[];
  }
  async function invites(actor: Account, sessionId: string) {
    const result = await act(actor, { action: "listInvites", sessionId });
    expect(result.ok()).toBe(true);
    return (await result.json()).invites as { id: string; kind: string }[];
  }
  async function block(actor: Account, target: Account) {
    const result = await request.post(`${api}/riderSocial`, {
      headers: { Authorization: `Bearer ${actor.idToken}` },
      data: { data: { action: "setUserBlock", targetUid: target.uid, blocked: true, requestId: randomUUID() } },
    });
    expect(result.ok()).toBe(true);
  }

  await page.setViewportSize({ width: 800, height: 360 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.evaluate(async ({ email, password }) => {
    const auth = await import("/scripts/entry-read-audit/page-signin.ts");
    return auth.signInWithEmail(email, password);
  }, { email: alice.email, password });
  const country = page.getByRole("dialog", { name: "인증", exact: true });
  await expect(country.getByRole("heading", { name: "국가 확인" })).toBeVisible({ timeout: 20_000 });
  await country.getByRole("combobox", { name: "국가" }).selectOption("KR");
  await country.getByRole("button", { name: "확인", exact: true }).click();
  await chooseColosseumIfNeeded(page, true);
  const toolbar = page.getByRole("button", { name: "라이더 소통", exact: true });
  await toolbar.click();
  await page.getByRole("button", { name: "새 채팅방" }).click();
  const open = page.getByRole("dialog", { name: "Open Chat" });
  const created = page.waitForResponse((result) => result.url().endsWith("/rideChat")
    && result.request().postDataJSON()?.action === "createOpen");
  await open.getByRole("button", { name: "방 열기" }).click();
  const result = await created;
  expect(result.ok()).toBe(true);
  const { room } = await result.json();
  const aliceSession = result.request().postDataJSON().sessionId;
  await open.getByRole("button", { name: "공개 채팅 링크" }).click();
  await expect(open.getByRole("textbox", { name: "공개 채팅 링크" })).toHaveValue(new RegExp(`openChat=${room.id}\\.`));
  const chatLink = await open.getByRole("textbox", { name: "공개 채팅 링크" }).inputValue();
  await open.getByRole("button", { name: "공개 채팅 링크" }).click();
  await open.getByRole("button", { name: "채팅 초대" }).click();
  await open.getByRole("combobox", { name: "연결된 라이더 선택" }).selectOption(bob.uid);
  await open.getByRole("button", { name: "보내기", exact: true }).last().click();
  await expect(open.getByText("채팅 초대를 보냈습니다.")).toBeVisible();
  const [invitation] = await invites(bob, bobSession);
  expect(invitation.kind).toBe("open");
  expect(await invites(carol, carolSession)).toEqual([]);
  expect((await act(carol, { action: "respondInvite", invitationId: invitation.id, sessionId: carolSession, response: "accept" })).ok()).toBe(false);
  expect((await act(bob, { action: "respondInvite", invitationId: invitation.id, sessionId: bobSession, response: "accept" })).ok()).toBe(true);
  expect((await send(alice, aliceSession, room, "차단 앞 회원 메시지")).ok()).toBe(true);
  expect((await send(bob, bobSession, room, "차단 대상 이전 메시지")).ok()).toBe(true);
  await expect(open.getByText("차단 대상 이전 메시지")).toBeVisible();
  expect((await act(guest, { action: "joinOpenRoom", sessionId: guestSession, room, mode: "online" })).ok()).toBe(false);
  expect((await act(guest, { action: "joinOpenRoom", sessionId: guestSession, room, mode: "offline" })).ok()).toBe(true);
  expect(await history(guest, guestSession, room)).toContain("차단 대상 이전 메시지");
  const guestPage = await browser.newPage({ viewport: { width: 800, height: 360 } });
  try {
    await guestPage.goto(chatLink, { waitUntil: "domcontentloaded" });
    await guestStart(guestPage);
    const observing = guestPage.getByRole("dialog", { name: "Open Chat" });
    await observing.getByRole("button", { name: "Offline 관전" }).click();
    await expect(observing.getByText("차단 대상 이전 메시지")).toBeVisible();
    await observing.getByRole("button", { name: "대화 참여" }).click();
    await expect(observing.getByText("대화에 참여하려면 아이디 등록이 필요합니다.", { exact: true })).toBeVisible();
    await expect(observing.getByRole("button", { name: "아이디 등록", exact: true })).toBeVisible();
    await expect(observing.getByRole("textbox", { name: "메시지 입력" })).toHaveCount(0);
    await observing.getByRole("button", { name: "취소" }).click();
    await expect(observing.getByText("차단 대상 이전 메시지")).toBeVisible();
  } finally {
    await guestPage.close();
  }
  await open.getByRole("button", { name: `${bob.nickname} 라이더 옵션` }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await open.getByRole("button", { name: "차단", exact: true }).click();
  await expect(open.getByText("차단 대상 이전 메시지")).toHaveCount(0);
  expect((await send(bob, bobSession, room, "차단 대상 이후 메시지")).ok()).toBe(true);
  expect(await history(alice, aliceSession, room)).toEqual(["차단 앞 회원 메시지"]);
  expect(await history(bob, bobSession, room)).not.toContain("차단 앞 회원 메시지");
  await expect(open.getByText("차단 대상 이후 메시지")).toHaveCount(0);
  await open.getByRole("button", { name: "닫기" }).click();

  const privateRoom = await act(carol, { action: "createPrivate", sessionId: carolSession, requestId: randomUUID(), targetUid: alice.uid });
  expect(privateRoom.ok(), await privateRoom.text()).toBe(true);
  const { room: direct } = await privateRoom.json();
  expect((await send(carol, carolSession, direct, "수락 전 메시지")).ok()).toBe(false);
  expect((await act(guest, { action: "joinOpenRoom", sessionId: guestSession, room: direct, mode: "offline" })).ok()).toBe(false);
  await toolbar.click();
  const inbox = page.getByRole("dialog", { name: "라이더 소통" });
  const accepted = page.waitForResponse((reply) => reply.url().endsWith("/rideChat")
    && reply.request().postDataJSON()?.action === "respondInvite");
  await inbox.locator(".social-chat-invites").getByRole("button", { name: "수락" }).click();
  const privateAcceptance = (await accepted).request().postDataJSON();
  const directChat = page.getByRole("dialog", { name: "Private Chat" });
  await directChat.getByRole("textbox", { name: "메시지 입력" }).fill("연결된 두 라이더의 대화");
  await directChat.getByRole("button", { name: "보내기" }).click();
  await expect(directChat.getByText("연결된 두 라이더의 대화")).toBeVisible();
  expect(await history(carol, carolSession, direct)).toEqual(["연결된 두 라이더의 대화"]);
  const left = page.waitForResponse((reply) => reply.url().endsWith("/rideChat")
    && reply.request().postDataJSON()?.action === "leave");
  await directChat.getByRole("button", { name: "닫기" }).click();
  expect((await left).ok()).toBe(true);
  expect((await act(alice, privateAcceptance)).ok()).toBe(false);
  expect((await send(carol, carolSession, direct, "상대가 없는 동안")).ok()).toBe(false);
  expect((await act(carol, { action: "invite", room: direct, sessionId: carolSession, targetUid: alice.uid, requestId: randomUUID() })).ok()).toBe(true);
  await toolbar.click();
  await inbox.locator(".social-chat-invites").getByRole("button", { name: "수락" }).click();
  await expect(directChat.getByText("연결된 두 라이더의 대화")).toBeVisible();
  async function messagesIn(namespace: string) {
    const record = await request.get(`${db}/rideChatRooms/${direct.id}/${direct.generation}/messages.json?ns=${namespace}`, {
      headers: { Authorization: "Bearer owner" },
    });
    return record.ok() ? record.json() : null;
  }
  let namespace = project;
  if (!await messagesIn(namespace)) namespace = `${project}-default-rtdb`;
  expect(await messagesIn(namespace)).not.toBeNull();
  await block(carol, alice);
  await expect(directChat.getByText("채팅 참여가 종료되었습니다.")).toBeVisible();
  await expect(directChat.getByText("연결된 두 라이더의 대화")).toHaveCount(0);
  expect((await send(carol, carolSession, direct, "연결 해제 후 메시지")).ok()).toBe(false);
  await expect.poll(() => messagesIn(namespace)).toBeNull();
});

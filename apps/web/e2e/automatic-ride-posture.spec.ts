import { test, expect } from "./open-meteo-stub";
import { closeCadenceSheet, guestStart, loadIntroCourse, openCadenceSheet } from "./rideEntryHelpers";

test("가로 주행에서 센서 가속·순항·페달 정지를 자세에 반영한다", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 800, height: 360 });
  await page.addInitScript(() => {
    let rpm = 70;
    let revs = 0;
    let tick = 0;
    let notifications: number | null = null;
    const characteristic = Object.assign(new EventTarget(), {
      value: null as DataView | null,
      async startNotifications() {
        notifications = window.setInterval(() => {
          if (rpm <= 0) return;
          revs += 1;
          tick += Math.round(60 * 1024 / rpm);
          const packet = new DataView(new ArrayBuffer(5));
          packet.setUint8(0, 2);
          packet.setUint16(1, revs & 0xffff, true);
          packet.setUint16(3, tick & 0xffff, true);
          characteristic.value = packet;
          characteristic.dispatchEvent(new Event("characteristicvaluechanged"));
        }, 500);
        return characteristic;
      },
      async stopNotifications() {
        if (notifications != null) window.clearInterval(notifications);
        return characteristic;
      },
    });
    const gatt = {
      connected: false,
      async connect() { gatt.connected = true; return gatt; },
      disconnect() { gatt.connected = false; void characteristic.stopNotifications(); },
      async getPrimaryService() { return { getCharacteristic: async () => characteristic }; },
    };
    const device = Object.assign(new EventTarget(), { id: "posture-test", name: "케이던스 시험 센서", gatt });
    Object.defineProperty(navigator, "bluetooth", {
      configurable: true,
      value: { getDevices: async () => [], requestDevice: async () => device },
    });
    Object.assign(window, { setTestCadence: (next: number) => { rpm = next; } });
  });
  await page.goto("/?fps=1");
  await page.addStyleTag({ content: "[data-fps-panel], [data-fps-panel] * { pointer-events: none !important; }" });
  await guestStart(page);
  await loadIntroCourse(page, { pick: "longest" });
  const sheet = await openCadenceSheet(page);
  await sheet.getByRole("button", { name: "센서 연결", exact: true }).click();
  await expect(sheet).toContainText("케이던스 시험 센서");
  await closeCadenceSheet(page);

  const start = page.getByRole("button", { name: "주행 시작", exact: true });
  await expect(start).toBeEnabled();
  await page.evaluate(() => {
    const values: string[] = [];
    const observer = new MutationObserver(() => {
      const value = document.querySelector('[aria-label="출발 카운트다운"]')?.textContent?.match(/[321]/)?.[0];
      if (value && value !== values.at(-1)) values.push(value);
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    Object.assign(window, { readPostureCountdown: () => values, stopPostureCountdownObserver: () => observer.disconnect() });
  });
  await start.click();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "readPostureCountdown")()), { timeout: 40_000 }).toEqual(["3", "2", "1"]);
  await page.evaluate(() => Reflect.get(window, "stopPostureCountdownObserver")());
  await expect(page.getByRole("button", { name: "일시정지", exact: true })).toBeVisible();

  const posture = () => page.evaluate(async () => {
    const modulePath = "/src/lib/map/riderPreservedLayer.ts";
    const { getRiderPreservedDebugState } = await import(modulePath);
    const map = Reflect.get(window, "__RTW_MAP__");
    return map ? getRiderPreservedDebugState(map)?.selfRidePosture : null;
  });
  const setCadence = (rpm: number) => page.evaluate((next) => Reflect.get(window, "setTestCadence")(next), rpm);
  await expect.poll(posture).toBe("Ride_Hoods");
  await page.keyboard.press("Shift");
  const camera = page.getByRole("group", { name: "Quick Camera" }).locator(".camera-view-menu__trigger");
  await camera.click();
  await page.getByRole("menu", { name: "카메라 선택" }).locator('[data-camera-slot="3"]').click();
  await expect(camera.locator(".camera-view-menu__item-num")).toHaveText("3");

  // 속도 램프와 추세 창이 정착한 뒤 안정적인 유효 표본 25초분을 모은다.
  await page.waitForTimeout(35_000);
  await expect.poll(posture).toBe("Ride_Hoods");
  await setCadence(108);
  await expect.poll(posture, { timeout: 12_000 }).toBe("Ride_Sprint");
  await expect.poll(posture, { timeout: 20_000 }).toBe("Ride_Aero");
  await setCadence(0);
  await expect.poll(posture, { timeout: 10_000 }).toBe("Ride_Hoods");

  await page.keyboard.press("Shift");
  await page.getByRole("button", { name: "일시정지", exact: true }).click();
  await expect(page.locator(".fps-panel__value")).toHaveText("정지", { timeout: 15_000 });
  await setCadence(70);
  await page.getByRole("button", { name: "재개", exact: true }).click();
  await expect(camera.locator(".camera-view-menu__item-num")).toHaveText("3");
  await expect.poll(async () => Number.parseFloat(await page.locator(".fps-panel__value").innerText()) || 0).toBeGreaterThan(0);
  await expect.poll(posture).toBe("Ride_Hoods");
  await page.keyboard.press("Shift");
  await page.getByRole("button", { name: "주행 종료", exact: true }).click();
  await expect(page.getByRole("region", { name: "주행 결과", exact: true })).toBeVisible({ timeout: 15_000 });
});

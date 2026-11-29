// Learners mostly join from phones. Upright: the teacher's video is docked
// above the lesson and the chat, chat actually shows, mic and camera are one
// tap away, and the lesson gets the width. Sideways: chat never covers the
// teacher. Nothing ever shifts the classroom sideways.
import { test, expect } from "@playwright/test";
import { buildClassroomHarness } from "./support/buildClassroomHarness.mjs";

const harness = buildClassroomHarness({ realPrep: true });

test.use({ isMobile: true, hasTouch: true });
test.skip(({ browserName }) => browserName === "firefox", "Firefox has no mobile emulation");

async function mount(page, { role = "learner", width = 390, height = 844 } = {}) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width, height });
  await page.route("https://example.com/**", (route) => route.fulfill({ status: 404, body: "" }));
  await page.route("http://classroom.test/**", (route) => route.fulfill({
    contentType: "text/html",
    body: '<!doctype html><html class="classroom-active"><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body class="classroom-active"><div id="root"></div></body></html>',
  }));
  await page.goto(`http://classroom.test/?role=${role}`);
  await page.addStyleTag({ content: harness.css });
  await page.addScriptTag({ content: harness.script });
  await expect(page.locator("iframe")).toHaveCount(1);
  await page.evaluate(() => {
    const call = window.calls.at(-1);
    window.callCommands = [];
    call.executeCommand = (...args) => window.callCommands.push(args[0]);
    call.emit("videoConferenceJoined", { id: "local" });
  });
  await expect(page.locator(".prep-pdf-main-inner")).toHaveCount(1);
  return errors;
}

const tab = (page, index) => page.locator(".cr-mobile-tabs__tab").nth(index);

function sidewaysShift(page) {
  return page.evaluate(() => {
    const shell = document.querySelector(".cr-shell");
    const sticking = [...shell.querySelectorAll("*")].filter((element) => {
      if (element.closest("[inert]")) return false;
      const box = element.getBoundingClientRect();
      return box.width > 0 && (box.right > innerWidth + 1 || box.left < -1);
    }).length;
    return { scrollLeft: shell.scrollLeft, sticking };
  });
}

function sendTeacherMessage(page) {
  return page.evaluate(() => window.receive({
    type: "CHAT_MESSAGE",
    message: {
      id: "teacher-1", type: "message", role: "teacher", name: "Teacher",
      text: "Open page 2, please.", at: new Date().toISOString(), senderId: 11, visibility: "public",
    },
    _from: { userId: 11, role: "teacher" },
  }));
}

test("upright: chat shows, under the teacher's video, with a 16px message box", async ({ page }) => {
  const errors = await mount(page);
  await sendTeacherMessage(page);
  await expect(page.locator(".cr-mobile-tabs__badge")).toBeVisible();

  await tab(page, 2).click();
  const drawer = page.locator(".cr-chat-drawer");
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText("Open page 2, please.")).toBeVisible();
  const input = page.locator(".cr-chat__input");
  await expect(input).toBeVisible();
  // iOS zooms the page into any text field under 16px.
  expect(await input.evaluate((element) => getComputedStyle(element).fontSize)).toBe("16px");

  // The teacher stays in view: the call is a full-width strip above chat.
  const video = await page.locator(".cr-panel--left").boundingBox();
  const panel = await drawer.boundingBox();
  expect(video.width).toBeGreaterThan(page.viewportSize().width - 2);
  expect(video.y + video.height).toBeLessThanOrEqual(panel.y + 1);

  // A one-to-one lesson has a single conversation: no Room/Direct switch.
  await expect(page.locator(".cr-chat__audience-switcher")).toHaveCount(0);
  expect(await sidewaysShift(page)).toEqual({ scrollLeft: 0, sticking: 0 });
  expect(errors).toEqual([]);
});

test("upright: mic and camera are one tap away on every tab", async ({ page }) => {
  const errors = await mount(page);
  for (const index of [0, 1, 2]) {
    await tab(page, index).click();
    const mic = page.locator(".cr-mobile-quick-actions").getByRole("button", { name: /microphone/i });
    const camera = page.locator(".cr-mobile-quick-actions").getByRole("button", { name: /camera/i });
    await expect(mic).toBeVisible();
    await expect(camera).toBeVisible();
    const size = await mic.boundingBox();
    expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(40);
  }
  await page.locator(".cr-mobile-quick-actions").getByRole("button", { name: /microphone/i }).click();
  await page.locator(".cr-mobile-quick-actions").getByRole("button", { name: /camera/i }).click();
  await expect.poll(() => page.evaluate(() => window.callCommands))
    .toEqual(expect.arrayContaining(["toggleAudio", "toggleVideo"]));
  expect(errors).toEqual([]);
});

test("upright: the lesson gets the width, drawing tools fold behind one button", async ({ page }) => {
  const errors = await mount(page);
  await tab(page, 1).click();

  // The page column is replaced by the counter in the bottom bar.
  await expect(page.locator(".prep-pdf-sidebar")).toBeHidden();
  await expect(page.locator(".cpv-nav__pages")).toBeVisible();
  const lesson = await page.locator(".prep-pdf-main-inner").boundingBox();
  expect(lesson.width).toBeGreaterThan(page.viewportSize().width - 2);

  // Tools are folded until asked for, then open without spilling off screen
  // (this lesson has audio, so the player takes a second row).
  const toggle = page.locator(".prep-phone-tools__toggle");
  await expect(toggle).toBeVisible();
  await expect(page.locator(".prep-annotate-toolbar")).toBeHidden();
  await toggle.click();
  await expect(page.locator(".prep-annotate-toolbar")).toBeVisible();
  const row = await page.locator(".prep-phone-tools").boundingBox();
  expect(row.height).toBeLessThanOrEqual(110);

  // Page and zoom buttons are thumb-sized.
  const small = await page.evaluate(() => [...document.querySelectorAll(".cpv-nav button")]
    .filter((button) => {
      const box = button.getBoundingClientRect();
      return box.width && box.height && (box.width < 40 || box.height < 40);
    }).length);
  expect(small).toBe(0);

  expect(await sidewaysShift(page)).toEqual({ scrollLeft: 0, sticking: 0 });
  expect(errors).toEqual([]);
});

for (const [width, height] of [[740, 360], [667, 375]]) {
  test(`sideways ${width}x${height}: chat opens over the lesson, never over the teacher`, async ({ page }) => {
    const errors = await mount(page, { width, height });
    await expect(page.locator(".cr-shell--compact-landscape")).toHaveCount(1);
    await page.getByRole("button", { name: /open chat/i }).click();
    await expect(page.locator(".cr-chat-drawer")).toBeVisible();

    // Measured once the drawer has finished fading in.
    await expect.poll(async () => {
      const video = await page.locator(".cr-panel--left").boundingBox();
      const chat = await page.locator(".cr-chat-drawer").boundingBox();
      return chat.x >= video.x + video.width - 1;
    }).toBe(true);

    // The page bar's buttons fit inside the screen.
    const offScreen = await page.evaluate(() => [...document.querySelectorAll(".cpv-nav button")]
      .filter((button) => {
        const box = button.getBoundingClientRect();
        return box.width && box.bottom > innerHeight + 1;
      }).length);
    expect(offScreen).toBe(0);
    await expect.poll(() => sidewaysShift(page)).toEqual({ scrollLeft: 0, sticking: 0 });
    expect(errors).toEqual([]);
  });
}

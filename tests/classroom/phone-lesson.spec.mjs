// Learners mostly join from phones. Upright: the teacher's video is docked
// above the lesson and the chat, chat actually shows, mic and camera are one
// tap away, and the lesson gets the width. Sideways: chat never covers the
// teacher. Nothing ever shifts the classroom sideways.
import { test, expect } from "@playwright/test";
import { buildClassroomHarness } from "./support/buildClassroomHarness.mjs";

const harness = buildClassroomHarness({ realPrep: true });

test.use({ isMobile: true, hasTouch: true });
test.skip(({ browserName }) => browserName === "firefox", "Firefox has no mobile emulation");

async function mount(page, { role = "learner", width = 390, height = 844, locale = "en", material = true } = {}) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width, height });
  await page.route("https://example.com/**", (route) => route.fulfill({ status: 404, body: "" }));
  await page.route("http://classroom.test/**", (route) => route.fulfill({
    contentType: "text/html",
    body: '<!doctype html><html class="classroom-active"><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body class="classroom-active"><div id="root"></div></body></html>',
  }));
  await page.goto(`http://classroom.test/?role=${role}&locale=${locale}`);
  if (!material) {
    await page.evaluate(() => { window.testInitialClassroomState = { resourceId: null, openResourceIds: [] }; });
  }
  await page.addStyleTag({ content: harness.css });
  await page.addScriptTag({ content: harness.script });
  await expect(page.locator("iframe")).toHaveCount(1);
  await page.evaluate(() => {
    const call = window.calls.at(-1);
    window.callCommands = [];
    call.executeCommand = (...args) => window.callCommands.push(args[0]);
    call.emit("videoConferenceJoined", { id: "local" });
  });
  await expect(page.locator(".prep-pdf-main-inner")).toHaveCount(material ? 1 : 0);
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

for (const [role, locale] of [["learner", "en"], ["learner", "ar"], ["teacher", "en"]]) {
  test(`upright: a ${role}'s phone (${locale}) opens on the lesson, with the call above it`, async ({ page }) => {
    const errors = await mount(page, { role, locale });
    await expect(tab(page, 1)).toHaveAttribute("aria-current", "page");
    await expect(tab(page, 0)).not.toHaveAttribute("aria-current", "page");
    const lesson = page.locator(".prep-pdf-main-inner");
    await expect(lesson).toBeVisible();
    const video = await page.locator(".cr-panel--left").boundingBox();
    expect(video.height).toBeGreaterThan(100);
    expect(video.y + video.height).toBeLessThanOrEqual((await lesson.boundingBox()).y + 1);
    // The page is full size for a frame or two before it is fitted.
    await expect.poll(() => sidewaysShift(page)).toEqual({ scrollLeft: 0, sticking: 0 });

    // The tab someone picks is theirs: turning the phone and back keeps it.
    await tab(page, 0).click();
    await expect(lesson).toBeHidden();
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator(".cr-mobile-tabs")).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(tab(page, 0)).toHaveAttribute("aria-current", "page");
    expect(errors).toEqual([]);
  });
}

test("upright: before a material is open the learner is told so, and the turn-your-phone tip waits", async ({ page }) => {
  const errors = await mount(page, { material: false });
  await expect(page.getByText("Waiting for the teacher to open a material.")).toBeVisible();
  const tip = page.locator(".cr-rotate-hint");
  await expect(tip).toHaveCount(0);
  const seen = () => page.evaluate(() => window.localStorage.getItem("speexify.classroom.rotateHintSeen"));
  expect(await seen()).toBeNull();

  await page.evaluate(() => window.receive({
    type: "SET_RESOURCE", resourceId: "a", openResourceIds: ["a"], _from: { userId: 11, role: "teacher" },
  }));
  await expect(page.locator(".prep-pdf-main-inner")).toBeVisible();
  await expect(tip).toBeVisible();
  // Leaving the lesson ends the tip; it doesn't come back and stay.
  await tab(page, 2).click();
  await tab(page, 1).click();
  await expect(tip).toHaveCount(0);
  expect(await seen()).toBe("1");
  expect(errors).toEqual([]);
});

for (const locale of ["en", "ar"]) {
  test(`upright: the connection menu (${locale}) is never under the mic and camera buttons`, async ({ page }) => {
    const errors = await mount(page, { locale });
    await page.evaluate((dir) => { document.documentElement.dir = dir; }, locale === "ar" ? "rtl" : "ltr");
    for (const index of [0, 1, 2]) {
      await tab(page, index).click();
      await page.locator(".cr-header__pill-signal").click();
      await expect(page.locator(".cr-conn-popover__action")).toBeVisible();
      const covered = await page.evaluate(() => {
        const menu = document.querySelector(".cr-conn-popover");
        return [...menu.querySelectorAll("button, .cr-conn-popover__row, .cr-conn-popover__hint")].filter((part) => {
          const box = part.getBoundingClientRect();
          return [0.05, 0.3, 0.5, 0.7, 0.95].some((across) => [0.2, 0.8].some((down) =>
            !menu.contains(document.elementFromPoint(box.left + box.width * across, box.top + box.height * down))));
        }).map((part) => part.textContent);
      });
      expect(covered).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(page.locator(".cr-conn-popover")).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });
}

for (const [width, height] of [[360, 560], [393, 659], [390, 844]]) {
  for (const locale of ["en", "ar"]) {
    test(`upright ${width}x${height} (${locale}): a stopped call's message and button are never covered`, async ({ page }) => {
      const errors = await mount(page, { width, height, locale });
      await page.evaluate((dir) => { document.documentElement.dir = dir; }, locale === "ar" ? "rtl" : "ltr");
      await page.evaluate(() => {
        const call = window.calls.at(-1);
        call.emit("participantKickedOut", { kicked: { id: "local", local: true }, kicker: { id: "other" } });
        call.emit("videoConferenceLeft");
      });
      const message = page.locator(".cr-video__error");
      await expect(message).toBeVisible();

      const problems = () => page.evaluate(() => {
        const video = document.querySelector(".cr-video").getBoundingClientRect();
        const buttons = [...document.querySelectorAll(".cr-mobile-quick-actions__btn")].map((button) => button.getBoundingClientRect());
        return [...document.querySelectorAll(".cr-video__error p, .cr-video__error button")].flatMap((part) => {
          const range = document.createRange();
          range.selectNodeContents(part);
          const box = (part.tagName === "P" ? range : part).getBoundingClientRect();
          const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
          return [
            buttons.some((button) => button.left < box.right && box.left < button.right && button.top < box.bottom && box.top < button.bottom) && `${part.tagName} under a button`,
            (box.top < video.top - 1 || box.bottom > video.bottom + 1) && `${part.tagName} cut off`,
            !part.contains(hit) && `${part.tagName} out of reach`,
          ].filter(Boolean);
        });
      });
      for (const banner of [false, true]) {
        if (banner) {
          // The internet dropped altogether: the classroom's own banner too,
          // which pushes the video down.
          await page.evaluate(() => { window.testReconnectFailed = true; window.setChannelReady(false); });
          await expect(page.locator(".cr-connection-banner")).toBeVisible();
        }
        for (const index of [1, 2, 0]) {
          await tab(page, index).click();
          await expect.poll(problems, `tab ${index}, banner ${banner}`).toEqual([]);
        }
      }
      expect(errors).toEqual([]);
    });
  }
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

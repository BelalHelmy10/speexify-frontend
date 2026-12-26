// The bookshelf in the classroom. The teacher can look through any file while
// the learner keeps seeing the lesson: nothing reaches the learner before
// "Show", and "Undo" puts the previous file back.
import { test, expect } from "@playwright/test";
import { buildClassroomHarness } from "./support/buildClassroomHarness.mjs";

const harness = buildClassroomHarness({ realPrep: true, realPicker: true });

async function mount(page, { locale = "en", role = "teacher" } = {}) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const file = (id, title, kind) => ({
      _id: id, title, kind, type: "pdf", fileName: `${title}.pdf`, fileUrl: "https://example.com/lesson.pdf",
    });
    const unit = (no, name) => ({
      _id: `u${no}`,
      title: `Unit 0${no} · ${name}`,
      bookLevel: { title: "A1.1 · Foundation I", book: { title: "English for Life" } },
      resources: [
        file(`slides-${no}`, `Unit 0${no} · ${name} · Slides`, "slides"),
        file(`homework-${no}`, `Unit 0${no} · ${name} · Homework`, "worksheet"),
      ],
    });
    window.testTracks = [{
      _id: "general",
      name: "Speexify General",
      levels: [{
        _id: "a1",
        name: "A1 · Foundation",
        subLevels: [{ _id: "a11", title: "A1.1 · Foundation I", units: [unit(1, "First Conversations"), unit(2, "Family and Friends"), unit(3, "Everyday Routines")] }],
      }],
    }];
    window.testInitialClassroomState = { resourceId: "slides-2", openResourceIds: ["slides-2"] };
    window.testSessionExtra = { status: "scheduled", learnerName: "Omar Adel" };
  });
  await page.route("http://classroom.test/**", (route) => route.fulfill({
    contentType: "text/html",
    body: `<!doctype html><html class="classroom-active" lang="${locale}" dir="${locale === "ar" ? "rtl" : "ltr"}"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body class="classroom-active"><div id="root"></div></body></html>`,
  }));
  await page.goto(`http://classroom.test/?role=${role}&locale=${locale}`);
  await page.addStyleTag({ content: harness.css });
  await page.addScriptTag({ content: harness.script });
  await expect(page.locator("iframe")).toHaveCount(1);
  await page.evaluate(() => window.calls.at(-1).emit("videoConferenceJoined"));
  await expect(page.locator(".cr-resource-workspace")).toBeAttached();
  return errors;
}

const room = (page) => page.locator(".bs-room");
// What the learner's side would receive about the material.
const sent = (page) => page.evaluate(() => window.testState.messages
  .flatMap((message) => (message.type === "BATCH" ? message.events : [message]))
  .filter((message) => /SET_RESOURCE|PDF_|AUDIO_|CONTENT_/.test(message.type)));
const used = (page) => page.evaluate(() => (window.apiPosts || [])
  .filter((post) => post.url.endsWith("/resources-used")).map((post) => post.body.resourceId));

async function openShelf(page) {
  await page.getByRole("button", { name: /^(Choose resource|Choose material|Materials|اختر مادة|المواد)$/ }).first().click();
  await expect(room(page)).toBeVisible();
}

test("looking is private, Show sends the file, and Undo brings the last one back", async ({ page }) => {
  const errors = await mount(page);
  await openShelf(page);
  await expect(room(page)).toContainText("Ready for Omar");

  // Let the lesson's own viewer finish its start-up messages.
  await page.waitForTimeout(900);
  const before = (await sent(page)).length;

  await page.locator(".bs-card", { hasText: "Next unit" }).click();
  const look = page.locator(".bs-look");
  await expect(look).toContainText("Only you can see this");
  await expect(look.locator(".prep-pdf-sidebar__page-button")).toHaveCount(2);
  await look.locator(".prep-pdf-sidebar__page-button", { hasText: "2" }).click();
  await expect(look.locator(".prep-pdf-sidebar__page-button.is-active")).toHaveText("2");
  await page.waitForTimeout(700);

  expect((await sent(page)).length).toBe(before);
  expect(await page.evaluate(() => JSON.stringify(window.statePatches || []))).not.toContain("slides-3");

  await page.getByRole("button", { name: "Show Omar" }).click();
  await expect(page.locator(".bs-undo")).toContainText("Omar now sees");
  await expect(room(page)).toHaveCount(0);
  const shown = (await sent(page)).slice(before);
  expect(shown.find((message) => message.type === "SET_RESOURCE")).toMatchObject({
    resourceId: "slides-3",
    openResourceIds: ["slides-2", "slides-3"],
  });
  // The learner starts on the page the teacher chose.
  await expect.poll(async () => (await sent(page)).filter((message) => message.resourceId === "slides-3" && message.page).at(-1)?.page).toBe(2);

  await page.locator(".bs-undo button").click();
  await expect(page.locator(".bs-undo")).toContainText("The previous file is back");
  expect((await sent(page)).filter((message) => message.type === "SET_RESOURCE").at(-1)).toMatchObject({
    resourceId: "slides-2",
    openResourceIds: ["slides-2"],
  });
  // Taken back in time: the lesson report never lists the file.
  expect(await used(page)).not.toContain("slides-3");
  expect(errors).toEqual([]);
});

test("a book opens on its units, and the lesson comes back whole after closing", async ({ page }) => {
  const errors = await mount(page);
  const boxes = () => page.evaluate(() => ["left", "right"].map((side) => {
    const panel = document.querySelector(`.cr-panel--${side}`);
    if (!panel) return null;
    const box = panel.getBoundingClientRect();
    return [box.x, box.y, box.width, box.height].map(Math.round);
  }));
  const lesson = await boxes();
  await openShelf(page);
  await page.locator(".bs-spine__body").first().click();
  const book = page.locator(".bs-book");
  await expect(book).toBeVisible();
  await expect(book).toContainText("Family and Friends");
  // It opens on the unit the lesson is on, whose slides are already showing.
  // One page at a time on a narrow screen: the units come first there.
  if (page.viewportSize().width < 760) await book.getByRole("button", { name: /Family and Friends/ }).click();
  await expect(book.getByRole("button", { name: "On screen now" })).toBeDisabled();

  // One Escape closes the book, the next one the shelf.
  await page.keyboard.press("Escape");
  await expect(book).toHaveCount(0);
  await expect(room(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(room(page)).toHaveCount(0);
  await expect.poll(boxes).toEqual(lesson);
  expect((await sent(page)).filter((message) => message.type === "SET_RESOURCE")).toEqual([]);
  expect(errors).toEqual([]);
});

test("Undo also brings back the page the learner was on", async ({ page }) => {
  const errors = await mount(page);
  const live = page.locator(".cr-resource-workspace__panel:not([hidden])");
  // On a phone the lesson has a tab of its own.
  const lessonTab = page.getByRole("tab", { name: "Content" });
  if (await lessonTab.isVisible()) await lessonTab.click();
  await live.locator(".cpv-nav__center .cpv-nav__btn").last().click();
  await expect(live.locator(".prep-pdf-sidebar__page-button.is-active")).toHaveText("2");
  await openShelf(page);
  await page.locator(".bs-card", { hasText: "Next unit" }).click();
  await page.getByRole("button", { name: "Show Omar" }).click();
  await expect(page.locator('.cr-resource-tabs [role="tab"][aria-selected="true"]')).toContainText("Unit 03");
  await page.locator(".bs-undo button").click();
  await expect(page.locator('.cr-resource-tabs [role="tab"][aria-selected="true"]')).toContainText("Unit 02");
  await expect(live.locator(".prep-pdf-sidebar__page-button.is-active")).toHaveText("2");
  await expect.poll(async () => (await sent(page)).filter((message) => message.resourceId === "slides-2" && message.page).at(-1)?.page).toBe(2);
  expect(errors).toEqual([]);
});

test("search finds a unit by part of its name", async ({ page }) => {
  const errors = await mount(page);
  await openShelf(page);
  await page.locator("#classroom-materials-search").fill("routin");
  const results = page.locator(".bs-result");
  await expect(results).toHaveCount(1);
  await expect(results).toContainText("Everyday Routines");
  await page.locator("#classroom-materials-search").press("Enter");
  await expect(page.locator(".bs-book")).toContainText("Everyday Routines");
  expect(errors).toEqual([]);
});

test("the teacher's own PDF opens privately first", async ({ page }) => {
  const errors = await mount(page);
  await page.evaluate(() => {
    window.testUploadedMaterial = { _id: "own-1", title: "My worksheet.pdf", type: "pdf", fileUrl: "https://example.com/own.pdf" };
  });
  await openShelf(page);
  await page.waitForTimeout(900);
  const before = (await sent(page)).length;
  await page.locator(".bs-quick input[type=file]").setInputFiles({ name: "My worksheet.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await expect(page.locator(".bs-look")).toContainText("Only you can see this");
  await expect(page.locator(".bs-look__actions")).toContainText("My worksheet.pdf");
  expect((await sent(page)).length).toBe(before);
  await page.getByRole("button", { name: "Show Omar" }).click();
  await expect.poll(async () => (await sent(page)).filter((message) => message.type === "SET_RESOURCE").at(-1)?.resourceId).toBe("own-1");
  expect(errors).toEqual([]);
});

test("Arabic: the shelf, the private look and Show", async ({ page }) => {
  const errors = await mount(page, { locale: "ar" });
  await openShelf(page);
  await page.locator(".bs-card", { hasText: "الوحدة التالية" }).click();
  await expect(page.locator(".bs-look")).toContainText("أنت وحدك ترى هذا");
  await page.getByRole("button", { name: "اعرضه الآن" }).click();
  await expect(page.locator(".bs-undo")).toContainText("تم عرض الملف");
  expect(errors).toEqual([]);
});

test("a learner has no shelf", async ({ page }) => {
  await mount(page, { role: "learner" });
  await expect(page.locator(".bs-room, .bs-undo")).toHaveCount(0);
});

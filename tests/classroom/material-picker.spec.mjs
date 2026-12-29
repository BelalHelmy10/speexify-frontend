// The picker in the classroom. Series, level and unit open from left to right,
// and every list stays. The teacher can look through any file while the learner
// keeps seeing the lesson: nothing reaches the learner before "Show", and
// "Undo" puts the previous file back.
import { test, expect } from "@playwright/test";
import { buildClassroomHarness } from "./support/buildClassroomHarness.mjs";

const harness = buildClassroomHarness({ realPrep: true, realPicker: true });

async function mount(page, { locale = "en", role = "teacher", learners, moreTracks = [] } = {}) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(({ lessonLearners, added }) => {
    const file = (id, title, kind) => ({
      _id: id, title, kind, type: "pdf", fileName: `${title}.pdf`, fileUrl: "https://example.com/lesson.pdf",
    });
    const unit = (no, name, set = "") => ({
      _id: `u${set}${no}`,
      title: `Unit 0${no} · ${name}`,
      bookLevel: { title: "Foundation", book: { title: "English for Life" } },
      resources: [
        file(`${set}slides-${no}`, `Unit 0${no} · ${name} · Slides`, "slides"),
        file(`${set}homework-${no}`, `Unit 0${no} · ${name} · Homework`, "worksheet"),
      ],
    });
    window.testTracks = [{
      _id: "general",
      name: "Speexify General",
      levels: [{
        _id: "a1",
        name: "A1 · Foundation",
        subLevels: [
          { _id: "a11", title: "A1.1 · Foundation I", units: [unit(1, "First Conversations"), unit(2, "Family and Friends"), unit(3, "Everyday Routines")] },
          { _id: "a12", title: "A1.2 · Foundation II", units: [unit(1, "Life Last Weekend", "b-"), unit(2, "Special Days", "b-")] },
        ],
      }],
    }, {
      _id: "extra",
      name: "Miscellaneous",
      levels: [{ _id: "x", name: "All", subLevels: [{ _id: "x1", title: "All", units: [{ _id: "ux", title: "Posters", resources: [file("poster", "Verb poster", "worksheet")] }] }] }],
    }, ...added];
    window.testInitialClassroomState = { resourceId: "slides-2", openResourceIds: ["slides-2"] };
    window.testSessionExtra = {
      status: "scheduled",
      learnerName: "Omar Adel",
      ...(lessonLearners ? { learners: lessonLearners } : {}),
    };
  }, { lessonLearners: learners, added: moreTracks });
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

const room = (page) => page.locator(".mt-room");
const pill = (page, name) => page.locator(".mt-ready button", { hasText: name });
const row = (page, name) => page.locator(".mt-row", { hasText: name });
const openUnit = (page) => page.locator(".mt-unit");
// What the learner's side would receive about the material.
const sent = (page) => page.evaluate(() => window.testState.messages
  .flatMap((message) => (message.type === "BATCH" ? message.events : [message]))
  .filter((message) => /SET_RESOURCE|PDF_|AUDIO_|CONTENT_/.test(message.type)));
const used = (page) => page.evaluate(() => (window.apiPosts || [])
  .filter((post) => post.url.endsWith("/resources-used")).map((post) => post.body.resourceId));

async function openPicker(page) {
  await page.getByRole("button", { name: /^(Choose resource|Choose material|Materials|اختر مادة|المواد)$/ }).first().click();
  await expect(room(page)).toBeVisible();
}

test("looking is private, Show sends the file, and Undo brings the last one back", async ({ page }) => {
  const errors = await mount(page);
  await openPicker(page);
  await expect(room(page)).toContainText("Ready for Omar");

  // Let the lesson's own viewer finish its start-up messages.
  await page.waitForTimeout(900);
  const before = (await sent(page)).length;

  await pill(page, "Unit 3").click();
  const look = page.locator(".mt-look");
  await expect(look).toContainText("Only you can see this");
  await expect(look.locator(".prep-pdf-sidebar__page-button")).toHaveCount(2);
  await look.locator(".prep-pdf-sidebar__page-button", { hasText: "2" }).click();
  await expect(look.locator(".prep-pdf-sidebar__page-button.is-active")).toHaveText("2");
  await page.waitForTimeout(700);

  expect((await sent(page)).length).toBe(before);
  expect(await page.evaluate(() => JSON.stringify(window.statePatches || []))).not.toContain("slides-3");

  await page.getByRole("button", { name: "Show Omar" }).click();
  await expect(page.locator(".mt-undo")).toContainText("Omar now sees");
  await expect(room(page)).toHaveCount(0);
  const shown = (await sent(page)).slice(before);
  expect(shown.find((message) => message.type === "SET_RESOURCE")).toMatchObject({
    resourceId: "slides-3",
    openResourceIds: ["slides-2", "slides-3"],
  });
  // The learner starts on the page the teacher chose.
  await expect.poll(async () => (await sent(page)).filter((message) => message.resourceId === "slides-3" && message.page).at(-1)?.page).toBe(2);

  await page.locator(".mt-undo button").click();
  await expect(page.locator(".mt-undo")).toContainText("The previous file is back");
  expect((await sent(page)).filter((message) => message.type === "SET_RESOURCE").at(-1)).toMatchObject({
    resourceId: "slides-2",
    openResourceIds: ["slides-2"],
  });
  // Taken back in time: the lesson report never lists the file.
  expect(await used(page)).not.toContain("slides-3");
  expect(errors).toEqual([]);
});

test("it opens where the learner is, and the lesson comes back whole after closing", async ({ page }) => {
  const errors = await mount(page);
  const boxes = () => page.evaluate(() => ["left", "right"].map((side) => {
    const panel = document.querySelector(`.cr-panel--${side}`);
    if (!panel) return null;
    const box = panel.getBoundingClientRect();
    return [box.x, box.y, box.width, box.height].map(Math.round);
  }));
  const lesson = await boxes();
  await openPicker(page);
  await expect(openUnit(page)).toContainText("Family and Friends");
  await expect(row(page, "Family and Friends")).toContainText("On screen now");
  await expect(row(page, "Everyday Routines")).toContainText("Next for Omar");
  // The file that is showing can't be opened a second time.
  await expect(openUnit(page).locator(".mt-file__open").first()).toBeDisabled();

  await page.keyboard.press("Escape");
  await expect(room(page)).toHaveCount(0);
  await expect.poll(boxes).toEqual(lesson);
  expect((await sent(page)).filter((message) => message.type === "SET_RESOURCE")).toEqual([]);
  expect(errors).toEqual([]);
});

test("every list stays, and a click anywhere opens what comes after it", async ({ page }) => {
  const errors = await mount(page);
  await openPicker(page);
  const labels = () => page.locator(".mt-column > .mt-label").allTextContents();
  const on = () => page.locator(".mt-row.is-on .mt-row__name > span").allTextContents();
  await expect.poll(labels).toEqual(["Series", "Level", "Unit"]);

  // Another level: the series stays, its units take the place of the old ones.
  await row(page, "Foundation II").click();
  await expect.poll(on).toEqual(["Speexify General", "Foundation\u00a0II"]);
  await expect(openUnit(page)).toHaveCount(0);
  await row(page, "Special Days").click();
  await expect(openUnit(page)).toContainText("A1.2, Unit 2");

  // Back in the first list, everything after it closes. One file: straight to it.
  await row(page, "Extras").click();
  await expect.poll(labels).toEqual(["Series"]);
  await expect(openUnit(page)).toContainText("Verb poster");

  await openUnit(page).locator(".mt-file__open").click();
  await expect(page.locator(".mt-look")).toContainText("Only you can see this");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(openUnit(page)).toContainText("Verb poster");
  expect(errors).toEqual([]);
});

test("Coursebooks opens the publishers' books, each under its own name", async ({ page }) => {
  const book = (id, title) => ({
    _id: id,
    title: `1A ${title} lesson`,
    bookLevel: { title: `1. ${title}`, book: { title } },
    resources: [{ _id: `${id}-file`, title: `${title} - Student Book - 1A`, kind: "pdf", type: "pdf", fileName: `${id}.pdf`, fileUrl: "https://example.com/book.pdf" }],
  });
  const errors = await mount(page, {
    moreTracks: [{
      _id: "books",
      name: "General English",
      levels: [{ _id: "b", name: "A1", subLevels: [{ _id: "b1", title: "A1.1", units: [
        book("ef", "Oxford English File"), book("so", "Pearson SpeakOut"),
        book("br", "Oxford Business Result"), book("bp", "Pearson Business Partner"),
      ] }] }],
    }],
  });
  await openPicker(page);
  const names = (column) => page.locator(`.mt-column--${column} .mt-row__name > span`).allTextContents();
  await expect.poll(() => names("series")).toEqual(["Speexify General", "Coursebooks", "Extras"]);

  await row(page, "Coursebooks").click();
  await expect.poll(() => names("book")).toEqual(["English File", "Speakout", "Business Result", "Business Partner"]);
  await expect(openUnit(page)).toHaveCount(0);
  await row(page, "Business Result").click();
  await expect(openUnit(page)).toContainText("Oxford Business Result lesson");
  // The list of books stays, so another one is a click away.
  await row(page, "Speakout").click();
  await expect(openUnit(page)).toContainText("Pearson SpeakOut lesson");
  await expect(row(page, "Coursebooks")).toHaveClass(/is-on/);

  // Search still finds a book by its own name, and shows the way to it.
  const search = page.locator("#classroom-materials-search");
  await search.fill("business partner");
  await search.press("Enter");
  await expect(openUnit(page)).toContainText("Pearson Business Partner lesson");
  await page.keyboard.press("Escape");
  await expect(row(page, "Coursebooks")).toHaveClass(/is-on/);
  await expect(page.locator(".mt-column--book .mt-row.is-on")).toHaveText("Business Partner");
  expect(errors).toEqual([]);
});

test("the lines run from every picked row to the list it opened", async ({ page }) => {
  await mount(page);
  await openPicker(page);
  await expect(openUnit(page)).toBeVisible();
  // One line for each step, and one for each file at the end.
  await expect.poll(() => page.evaluate(() => {
    const tree = document.querySelector(".mt-tree");
    const origin = tree.getBoundingClientRect();
    const near = (a, b) => Math.abs(a - b) < 2;
    const box = (element) => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      const x = tree.scrollLeft - origin.left;
      return { left: left + x, right: right + x, y: (top + bottom) / 2 - origin.top };
    };
    const rows = [...tree.querySelectorAll(".mt-row.is-on")].map(box);
    const files = [...tree.querySelectorAll(".mt-file")].map(box);
    const wires = [...tree.querySelectorAll("[data-wire]")].map((wire) => wire.getAttribute("d")
      .split("M").filter(Boolean).map((line) => line.split(/[ C]/).map(Number)));
    return wires.map((lines, index) => lines.every((line, at) => {
      const end = rows[index + 1] || files[at];
      return near(line[0], rows[index].right) && near(line[1], rows[index].y) && near(line.at(-1), end.y);
    }) && lines.length);
  })).toEqual([1, 1, 2]);
});

test("the arrow keys walk through the lists", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones have no arrow keys");
  const errors = await mount(page);
  await openPicker(page);
  await row(page, "Speexify General").focus();
  const focused = () => page.evaluate(() => document.activeElement.textContent);
  await page.keyboard.press("ArrowRight");
  await expect.poll(focused).toContain("A1.1");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowRight"); // opens the level
  await page.keyboard.press("ArrowRight"); // and moves into its units
  await expect.poll(focused).toContain("Life Last Weekend");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect.poll(focused).toContain("Lesson slides");
  await page.keyboard.press("ArrowLeft");
  await expect.poll(focused).toContain("Life Last Weekend");
  await page.keyboard.press("ArrowLeft");
  await expect.poll(focused).toContain("A1.2");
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
  await openPicker(page);
  await pill(page, "Unit 3").click();
  await page.getByRole("button", { name: "Show Omar" }).click();
  await expect(page.locator('.cr-resource-tabs [role="tab"][aria-selected="true"]')).toContainText("Unit 03");
  await page.locator(".mt-undo button").click();
  await expect(page.locator('.cr-resource-tabs [role="tab"][aria-selected="true"]')).toContainText("Unit 02");
  await expect(live.locator(".prep-pdf-sidebar__page-button.is-active")).toHaveText("2");
  await expect.poll(async () => (await sent(page)).filter((message) => message.resourceId === "slides-2" && message.page).at(-1)?.page).toBe(2);
  expect(errors).toEqual([]);
});

test("search keeps its results on the left and opens the unit beside them", async ({ page }) => {
  const errors = await mount(page);
  await openPicker(page);
  const search = page.locator("#classroom-materials-search");
  await search.fill("special homework");
  await expect(page.locator(".mt-row")).toHaveCount(1);
  await expect(openUnit(page)).toHaveCount(0);
  await search.press("Enter");
  await expect(openUnit(page)).toContainText("Special Days");
  await expect(page.locator(".mt-row")).toHaveCount(1);
  // The file that was searched for is the coral one, ready for Enter.
  await expect(openUnit(page).locator(".is-lead")).toContainText("Homework");
  await expect(openUnit(page).locator(".is-lead .mt-file__open")).toBeFocused();

  // Clearing the search shows the way to that unit.
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("");
  await expect(row(page, "Special Days")).toHaveClass(/is-on/);
  await expect(row(page, "Foundation II")).toHaveClass(/is-on/);
  await search.fill("zebra");
  await expect(room(page)).toContainText("Nothing found");
  expect(errors).toEqual([]);
});

test("files saved for this learner are ready in the lesson", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("speexify:resources:favorites:v1", JSON.stringify([
      { id: "poster", title: "Verb poster", for: [1] },
      { id: "b-slides-1", title: "Life", for: [2] },
    ]));
  });
  await mount(page, { learners: [{ id: 1, name: "Omar Adel" }] });
  await openPicker(page);
  await expect(pill(page, "Verb poster")).toBeVisible();
  await expect(pill(page, "Life")).toHaveCount(0);
  // Both are still in the teacher's own list, at the end of the first column.
  await row(page, "Saved").click();
  await expect(page.locator(".mt-column--files .mt-row")).toHaveCount(2);
  await row(page, "Life Last Weekend").click();
  await expect(openUnit(page)).toContainText("A1.2, Unit 1");
});

test("the teacher's own PDF opens privately first", async ({ page }) => {
  const errors = await mount(page);
  await page.evaluate(() => {
    window.testUploadedMaterial = { _id: "own-1", title: "My worksheet.pdf", type: "pdf", fileUrl: "https://example.com/own.pdf" };
  });
  await openPicker(page);
  await page.waitForTimeout(900);
  const before = (await sent(page)).length;
  await page.locator(".mt-room input[type=file]").setInputFiles({ name: "My worksheet.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await expect(page.locator(".mt-look")).toContainText("Only you can see this");
  await expect(page.locator(".mt-look__bar")).toContainText("My worksheet.pdf");
  expect((await sent(page)).length).toBe(before);
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await row(page, "Your PDFs").click();
  await page.locator(".mt-column--files .mt-row").click();
  await page.getByRole("button", { name: "Show Omar" }).click();
  await expect.poll(async () => (await sent(page)).filter((message) => message.type === "SET_RESOURCE").at(-1)?.resourceId).toBe("own-1");
  expect(errors).toEqual([]);
});

test("Arabic: the lists still grow to the right, and Show works", async ({ page }) => {
  const errors = await mount(page, { locale: "ar" });
  await openPicker(page);
  await expect(openUnit(page)).toContainText("Family and Friends");
  await expect(row(page, "Everyday Routines")).toContainText("التالية مع Omar");
  const lefts = await page.locator("[data-column]").evaluateAll((columns) => columns.map((column) => column.getBoundingClientRect().left));
  expect(lefts).toEqual([...lefts].sort((a, b) => a - b));
  await pill(page, "الوحدة 3").click();
  await expect(page.locator(".mt-look")).toContainText("أنت وحدك ترى هذا");
  await page.getByRole("button", { name: "اعرضه الآن" }).click();
  await expect(page.locator(".mt-undo")).toContainText("تم عرض الملف");
  expect(errors).toEqual([]);
});

test("a learner has no picker", async ({ page }) => {
  await mount(page, { role: "learner" });
  await expect(page.locator(".mt-room, .mt-undo")).toHaveCount(0);
});

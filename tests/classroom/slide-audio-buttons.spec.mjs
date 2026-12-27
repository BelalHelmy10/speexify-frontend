// Listening buttons drawn on a slide. The teacher presses one, that part of the
// recording plays for both people, and it stops where the part ends.
import { test, expect } from "@playwright/test";
import { buildClassroomHarness } from "./support/buildClassroomHarness.mjs";

const harness = buildClassroomHarness({ realPrep: true });

test.skip(({ browserName, isMobile }) => browserName !== "chromium" || isMobile, "Needs real playback, which only the desktop Chromium runner gives");

// Twelve quiet seconds as a WAV file.
function recording() {
  const samples = 8000 * 12;
  const wav = Buffer.alloc(44 + samples, 128);
  wav.write("RIFF", 0); wav.writeUInt32LE(36 + samples, 4); wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34);
  wav.write("data", 36); wav.writeUInt32LE(samples, 40);
  return `data:audio/wav;base64,${wav.toString("base64")}`;
}
const link = (track, from, to, y) => ({ subtype: "Link", rect: [100, y, 300, y + 80], url: `https://www.speexify.com/listen/${track}?from=${from}&to=${to}` });

async function mount(page, role) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(({ url, links }) => {
    window.testPageLinks = links;
    const track = (_key) => ({ _key, label: `Track ${_key}`, url: `${url}#${_key}` });
    const resources = [{ _id: "a", title: "Lesson", type: "pdf", fileUrl: "https://example.com/lesson.pdf", audioTracks: [track("one"), track("two")] }];
    window.testTracks = [{ levels: [{ subLevels: [{ units: [{ resources }] }] }] }];
    window.testInitialClassroomState = { resourceId: "a", openResourceIds: ["a"] };
    sessionStorage.setItem("classroom_tabs_tabs-test", JSON.stringify(["a"]));
  }, { url: recording(), links: { 1: [link("two", 5, 6.2, 600), link("two", 6.4, 7, 450), link("one", 2, 3, 300), link("missing", 0, 1, 100)] } });
  await page.route("http://classroom.test/**", (route) => route.fulfill({
    contentType: "text/html",
    body: '<!doctype html><html class="classroom-active"><head></head><body class="classroom-active"><div id="root"></div></body></html>',
  }));
  await page.goto(`http://classroom.test/?role=${role}`);
  await page.addStyleTag({ content: harness.css });
  await page.addScriptTag({ content: harness.script });
  await expect(page.locator("iframe")).toHaveCount(1);
  await page.evaluate(() => window.calls.at(-1).emit("videoConferenceJoined"));
  await expect(page.locator(".pdf-audio__button")).toHaveCount(3); // the missing track gets no button
}

const player = (page) => page.evaluate(() => {
  const el = document.querySelector(".cr-resource-workspace__panel:not([hidden]) audio");
  return { track: el.src.split("#")[1], time: el.currentTime, paused: el.paused };
});

test("the teacher's button plays one part for both, and stops at its end", async ({ context }) => {
  const teacher = await context.newPage();
  await mount(teacher, "teacher");
  const learner = await context.newPage();
  await mount(learner, "learner");
  await learner.mouse.click(640, 400); // sound needs one click on the page
  await teacher.exposeFunction("toLearner", (message) =>
    learner.evaluate((m) => window.receive({ ...m, _from: { userId: 20, role: "teacher" } }), message));
  await teacher.evaluate(() => { window.onClassroomSend = (message) => window.toLearner(message); });

  const button = teacher.locator(".pdf-audio__button");
  for (const nth of [0, 0]) { // press it, then press it again after it ends
    await button.nth(nth).click();
    await expect(button.nth(nth)).toHaveClass(/is-playing/);
    await expect(learner.locator(".pdf-audio__button").nth(nth)).toHaveClass(/is-playing/);
    const heard = await player(learner);
    expect(heard.track).toBe("two");
    expect(heard.paused).toBe(false);
    expect(heard.time).toBeGreaterThanOrEqual(4.9);
    expect(heard.time).toBeLessThan(6.4);
    await expect.poll(async () => (await player(teacher)).paused).toBe(true);
    expect((await player(teacher)).time).toBeLessThan(6.4);
    await expect.poll(async () => (await player(learner)).paused).toBe(true);
  }

  // Another part, on another track, while one is playing.
  await button.nth(0).click();
  await expect(button.nth(0)).toHaveClass(/is-playing/);
  await button.nth(2).click();
  await expect(learner.locator(".pdf-audio__button").nth(2)).toHaveClass(/is-playing/);
  expect((await player(learner)).track).toBe("one");

  // Pressing it again pauses.
  await button.nth(2).click();
  await expect.poll(async () => (await player(teacher)).paused).toBe(true);
  expect((await player(teacher)).time).toBeLessThan(3);
});

test("the normal player still plays the whole track after a button", async ({ page }) => {
  await mount(page, "teacher");
  await page.locator(".pdf-audio__button").nth(1).click();
  await expect.poll(async () => (await player(page)).paused).toBe(true);
  await page.locator(".prep-audio-player__play").first().click();
  await expect.poll(async () => (await player(page)).time, { timeout: 6000 }).toBeGreaterThan(8.2);
  expect((await player(page)).paused).toBe(false);
});

test("learners see the buttons light up but can't press them", async ({ page }) => {
  await mount(page, "learner");
  await expect(page.locator(".pdf-audio__button").first()).toBeDisabled();
});

// The ready check before a learner's call, and the fix-it dialog behind the
// warning on the microphone and camera buttons. Learners used to see a
// warning they couldn't act on: no question from the browser, and a button
// that did nothing. Here every refusal must show its cause, the call must
// still start with whatever works, and fixing it must bring the device back.
import { test, expect } from "@playwright/test";
import { buildClassroomHarness } from "./support/buildClassroomHarness.mjs";

const harness = buildClassroomHarness({ realReadyCheck: true });

async function mount(page, { role = "learner", media = "granted", camera = "free", locale = "en" } = {}) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("http://classroom.test/**", (route) => route.fulfill({
    contentType: "text/html",
    body: '<!doctype html><html class="classroom-active"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body class="classroom-active"><div id="root"></div></body></html>',
  }));
  await page.goto(`http://classroom.test/?role=${role}&media=${media}&camera=${camera}&locale=${locale}`);
  await page.addStyleTag({ content: harness.css });
  await page.addScriptTag({ content: harness.script });
  // A call that keeps its mute state and answers commands like Jitsi does.
  await page.evaluate(() => {
    const proto = window.MockCall.prototype;
    proto.state = function state() {
      this.muted ||= {
        audio: Boolean(this.options.configOverwrite.startWithAudioMuted),
        video: Boolean(this.options.configOverwrite.startWithVideoMuted),
      };
      return this;
    };
    proto.isAudioMuted = function isAudioMuted() { return Promise.resolve(this.state().muted.audio); };
    proto.isVideoMuted = function isVideoMuted() { return Promise.resolve(this.state().muted.video); };
    proto.executeCommand = function executeCommand(command) {
      for (const [name, kind] of [["toggleAudio", "audio"], ["toggleVideo", "video"]]) {
        if (command !== name) continue;
        this.state().muted[kind] = !this.muted[kind];
        this.emit(`${kind}MuteStatusChanged`, { muted: this.muted[kind] });
      }
    };
  });
  return errors;
}

const emit = (page, name, data) => page.evaluate(([event, payload]) => window.calls.at(-1).emit(event, payload), [name, data]);
const startOptions = (page) => page.evaluate(() => ({
  audio: window.calls.at(-1).options.configOverwrite.startWithAudioMuted,
  video: window.calls.at(-1).options.configOverwrite.startWithVideoMuted,
}));
const readyCheck = (page) => page.locator(".cr-ready");
const row = (page, label) => page.locator(".cr-ready__row", { hasText: label });

test("learners check camera and microphone first, then join the call", async ({ page }) => {
  const errors = await mount(page);
  await expect(page.getByRole("heading", { name: "Ready check" })).toBeVisible();
  await expect(row(page, "Camera")).toContainText("On");
  await expect(row(page, "Microphone")).toContainText("On");
  // The call waits for the learner.
  expect(await page.evaluate(() => window.calls.length)).toBe(0);

  await page.getByRole("button", { name: "Join now" }).click();
  await expect(readyCheck(page)).toHaveCount(0);
  await expect(page.locator(".cr-video-target iframe")).toBeVisible();
  expect(await startOptions(page)).toEqual({ audio: false, video: false });
  // A reload in this tab goes straight back into the lesson.
  expect(await page.evaluate(() => sessionStorage.getItem("speexify_classroom_ready_tabs-test"))).toBe("1");
  expect(errors).toEqual([]);
});

test("teachers go straight into the call", async ({ page }) => {
  const errors = await mount(page, { role: "teacher" });
  await expect(page.locator(".cr-video-target iframe")).toBeVisible();
  await expect(readyCheck(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a busy camera keeps the microphone and gets its own fix", async ({ page }) => {
  const errors = await mount(page, { camera: "busy" });
  await expect(row(page, "Camera")).toContainText("Used by another app");
  await expect(row(page, "Microphone")).toContainText("On");
  await expect(page.getByRole("heading", { name: "Another app is using your camera" })).toBeVisible();

  await page.getByRole("button", { name: "Join now" }).click();
  await expect(page.locator(".cr-video-target iframe")).toBeVisible();
  // The microphone starts on; the busy camera starts off instead of failing again.
  expect(await startOptions(page)).toEqual({ audio: false, video: true });
  await emit(page, "videoConferenceJoined", { id: "local" });

  const camera = page.locator('[data-media="video"]:visible');
  await expect(camera).toHaveAttribute("data-state", "unavailable");
  await camera.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Another app is using your camera" })).toBeVisible();

  // The other app lets go: Try again turns the camera on and the dialog goes.
  await page.evaluate(() => { window.classroomTestMedia.cameraBusy = false; });
  await dialog.getByRole("button", { name: "Try again" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(camera).toHaveAttribute("data-state", "on");
  expect(errors).toEqual([]);
});

test("blocked access shows the browser's steps, and the lesson still starts", async ({ page }) => {
  const errors = await mount(page, { media: "denied" });
  await expect(row(page, "Camera")).toContainText("Blocked in your browser");
  await expect(row(page, "Microphone")).toContainText("Blocked in your browser");
  await expect(page.getByRole("heading", { name: "Your camera and microphone are blocked in this browser" })).toBeVisible();
  await expect(page.locator(".cr-fix__steps li")).not.toHaveCount(0);

  // Still blocked: Try again says so instead of doing nothing.
  await page.locator(".cr-ready").getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".cr-fix__feedback")).toContainText("Still not working");

  await page.getByRole("button", { name: "Join now" }).click();
  await expect(page.locator(".cr-video-target iframe")).toBeVisible();
  expect(await startOptions(page)).toEqual({ audio: true, video: true });
  await emit(page, "videoConferenceJoined", { id: "local" });

  const mic = page.locator('[data-media="audio"]:visible');
  await expect(mic).toHaveAttribute("data-state", "unavailable");
  await mic.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Your camera and microphone are blocked in this browser" })).toBeVisible();

  // The learner allows access in the browser, then tries again.
  await page.evaluate(() => window.classroomTestMedia.setPermission("granted"));
  await dialog.getByRole("button", { name: "Try again" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(mic).toHaveAttribute("data-state", "on");
  await expect(page.locator('[data-media="video"]:visible')).toHaveAttribute("data-state", "on");
  expect(errors).toEqual([]);
});

test("no camera at all is quiet, not an alarm", async ({ page }) => {
  const errors = await mount(page);
  await page.getByRole("button", { name: "Join now" }).click();
  await emit(page, "videoConferenceJoined", { id: "local" });
  await page.evaluate(() => window.classroomTestMedia.disconnectBuiltInCamera());
  await emit(page, "cameraError", { type: "gum.not_found" });
  const camera = page.locator('[data-media="video"]:visible');
  await expect(camera).toHaveAttribute("data-problem", "missing");
  await expect(camera).toHaveAccessibleName(/No camera found/);
  await expect(page.locator(".cr-video__device-notice")).toHaveCount(0);
  await expect(page.locator(".cr-media-btn__alert:visible")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the ready check is in Arabic on the Arabic classroom", async ({ page }) => {
  const errors = await mount(page, { locale: "ar", media: "denied" });
  await expect(page.getByRole("heading", { name: "استعدّ للجلسة" })).toBeVisible();
  await expect(readyCheck(page)).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "الكاميرا والميكروفون محظوران في هذا المتصفح" })).toBeVisible();
  await expect(page.getByRole("button", { name: "ادخل الآن" })).toBeVisible();
  expect(errors).toEqual([]);
});

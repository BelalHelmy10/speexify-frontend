// What people see when a call is interrupted, and what must never happen:
// a recoverable interruption shown as a dead call, the other person's
// problem shown as yours, or a microphone that turns itself back on.
// The call is simulated; scripts/measureLiveClassroom.mjs checks real media.
import { test, expect } from "@playwright/test";
import { buildClassroomHarness } from "./support/buildClassroomHarness.mjs";

const harness = buildClassroomHarness();
const PEER = { id: "peer-1", displayName: "Sara Adel" };

async function mount(page, { role = "learner", locale = "en" } = {}) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("http://classroom.test/**", (route) => route.fulfill({
    contentType: "text/html",
    body: '<!doctype html><html class="classroom-active"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body class="classroom-active"><div id="root"></div></body></html>',
  }));
  await page.goto(`http://classroom.test/?role=${role}&locale=${locale}`);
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
      this.commands ||= [];
      return this;
    };
    proto.isAudioMuted = function isAudioMuted() { return Promise.resolve(this.state().muted.audio); };
    proto.isVideoMuted = function isVideoMuted() { return Promise.resolve(this.state().muted.video); };
    proto.removeListener = function removeListener(name, fn) {
      this.listeners[name] = (this.listeners[name] || []).filter((item) => item !== fn);
    };
    proto.executeCommand = function executeCommand(command, ...args) {
      this.state().commands.push([command, ...args]);
      for (const [name, kind] of [["toggleAudio", "audio"], ["toggleVideo", "video"]]) {
        if (command !== name) continue;
        this.muted[kind] = !this.muted[kind];
        this.emit(`${kind}MuteStatusChanged`, { muted: this.muted[kind] });
      }
      if (command === "hangup") setTimeout(() => this.emit("videoConferenceLeft"), 20);
    };
  });
  await expect.poll(() => page.evaluate(() => window.calls.length)).toBe(1);
  return errors;
}

const emit = (page, name, data) => page.evaluate(([event, payload]) => window.calls.at(-1).emit(event, payload), [name, data]);
const callCount = (page) => page.evaluate(() => window.calls.length);
const header = (page) => page.locator(".cr-header__pill-signal");
const status = (page) => page.locator(".cr-video__status");

async function pulse(page, id = PEER.id) {
  await emit(page, "endpointTextMessageReceived", {
    data: { senderInfo: { id }, eventData: { text: JSON.stringify({ speexify: "call-alive", hidden: false }) } },
  });
}

async function join(page, { withPeer = true } = {}) {
  await emit(page, "videoConferenceJoined", { id: "local" });
  if (withPeer) await emit(page, "participantJoined", PEER);
  await emit(page, "dataChannelOpened");
  if (withPeer) {
    await pulse(page);
    await expect(header(page)).toHaveAttribute("aria-label", /video call: Connected/);
  }
}

test("losing the direct path never shows an error: the call moves to the server", async ({ page }) => {
  const errors = await mount(page);
  await join(page);
  await emit(page, "p2pStatusChanged", { isP2p: true });
  await emit(page, "peerConnectionFailure", { isP2P: true, wasConnected: true });
  await emit(page, "p2pStatusChanged", { isP2p: false });

  await expect(header(page)).toHaveAttribute("aria-label", /video call: Connected/);
  await expect(page.locator(".cr-video__error")).toHaveCount(0);
  expect(await callCount(page)).toBe(1);
  expect(errors).toEqual([]);
});

test("an interruption on this side says so, then clears by itself", async ({ page }) => {
  await mount(page);
  await join(page);
  await expect(page.locator(".cr-video__reconnect")).toHaveCount(0);

  await emit(page, "peerConnectionFailure", { isP2P: false, wasConnected: true });
  await expect(status(page)).toHaveText("Your connection dropped. Reconnecting…");
  await expect(header(page)).toHaveAttribute("aria-label", /video call: Reconnecting/);
  await expect(page.locator(".cr-video__reconnect")).toBeVisible();
  await expect(page.locator(".cr-video__error")).toHaveCount(0);

  await pulse(page);
  await expect(status(page)).toHaveText("You're back in the call.");
  await expect(page.locator(".cr-video__reconnect")).toHaveCount(0);
  await expect(status(page)).toBeHidden({ timeout: 6000 });
  expect(await callCount(page)).toBe(1);
});

test("when the other person drops, they are named and nobody is asked to reload", async ({ page }) => {
  test.setTimeout(60_000);
  await mount(page, { role: "teacher" });
  await join(page);
  await expect(status(page)).toContainText("Sara Adel lost connection", { timeout: 15_000 });
  await expect(header(page)).toHaveAttribute("aria-label", /video call: Connected/);
  await expect(page.locator(".cr-video__reconnect")).toHaveCount(0);
  await pulse(page);
  await expect(status(page)).toBeHidden();
});

test("when this side loses everything, the other person is never blamed", async ({ page }) => {
  test.setTimeout(60_000);
  await mount(page);
  await join(page);
  await page.evaluate(() => {
    window.testLinkDown = true;
    window.seenStatuses = new Set();
    new MutationObserver(() => window.seenStatuses.add(document.querySelector(".cr-video__status").textContent))
      .observe(document.querySelector(".cr-video__status"), { childList: true, characterData: true, subtree: true });
  });
  await page.waitForTimeout(10_000);
  await page.evaluate(() => { window.testLinkQuiet = true; });
  await expect(status(page)).toHaveText("Your connection dropped. Reconnecting…", { timeout: 6000 });
  expect(await page.evaluate(() => [...window.seenStatuses].filter((text) => text.includes("Sara")))).toEqual([]);
});

test("a call that ends by itself is rejoined without pressing anything", async ({ page }) => {
  await mount(page);
  await join(page);
  await emit(page, "videoConferenceLeft");
  await expect(status(page)).toHaveText("The call dropped. Rejoining…");
  await expect.poll(() => callCount(page), { timeout: 8000 }).toBe(2);
  await join(page);
  await expect(page.locator(".cr-video__error")).toHaveCount(0);
});

test("an expired video token mid-lesson rejoins once, with no error shown", async ({ page }) => {
  await mount(page);
  await join(page);
  await emit(page, "errorOccurred", {
    error: { name: "connection.passwordRequired", type: "CONNECTION", isFatal: false },
  });
  // The same ending also raises "left"; it must not use up a second attempt.
  await emit(page, "videoConferenceLeft");
  await expect(status(page)).toHaveText("The call dropped. Rejoining…");
  await expect(page.locator(".cr-video__error")).toHaveCount(0);
  await expect.poll(() => callCount(page), { timeout: 8000 }).toBe(2);
  await join(page);
  await page.waitForTimeout(4500);
  expect(await callCount(page)).toBe(2);
  await expect(page.locator(".cr-video__error")).toHaveCount(0);
});

test("an error Jitsi handles by itself never covers a working call", async ({ page }) => {
  await mount(page);
  await join(page);
  await emit(page, "errorOccurred", {
    error: { name: "conference.chatError", type: "CONFERENCE", isFatal: false },
  });
  await expect(header(page)).toHaveAttribute("aria-label", /video call: Connected/);
  await expect(page.locator(".cr-video__error")).toHaveCount(0);
  expect(await callCount(page)).toBe(1);
});

test("an error that rejoining cannot fix says so, and does not loop", async ({ page }) => {
  await mount(page);
  await join(page);
  await emit(page, "errorOccurred", {
    error: { name: "conference.max_users", type: "CONFERENCE", isFatal: false },
  });
  await emit(page, "videoConferenceLeft");
  await expect(page.locator(".cr-video__error")).toBeVisible();
  await page.waitForTimeout(2500);
  expect(await callCount(page)).toBe(1);
});

test("if Jitsi rejoins inside the same call, the error goes away and no second call starts", async ({ page }) => {
  await mount(page);
  await join(page);
  await emit(page, "videoConferenceLeft");
  await join(page);
  await page.waitForTimeout(2500);
  expect(await callCount(page)).toBe(1);
  await expect(header(page)).toHaveAttribute("aria-label", /video call: Connected/);
});

test("a call opened in another tab stops here and doesn't fight for it", async ({ page }) => {
  await mount(page);
  await join(page);
  await emit(page, "participantKickedOut", { kicked: { id: "local", local: true }, kicker: { id: PEER.id } });
  await emit(page, "videoConferenceLeft");
  await expect(page.locator(".cr-video__error")).toContainText("another tab or on another device");
  await page.waitForTimeout(2500);
  expect(await callCount(page)).toBe(1);

  await page.getByRole("button", { name: "Join from here" }).click();
  await expect.poll(() => callCount(page)).toBe(2);
});

test("someone who muted stays muted after restarting the video or reloading", async ({ page }) => {
  await mount(page);
  await join(page);
  await page.evaluate(() => window.calls.at(-1).executeCommand("toggleAudio"));
  // Pressed straight away: the choice must count even before it settles.
  await emit(page, "peerConnectionFailure", { isP2P: false, wasConnected: true });
  await page.locator(".cr-video__reconnect").click();

  await expect.poll(() => callCount(page)).toBe(2);
  const first = await page.evaluate(() => window.calls[0].commands.map(([name]) => name));
  expect(first).toContain("hangup");
  expect(await page.evaluate(() => window.calls[1].options.configOverwrite)).toMatchObject({
    startWithAudioMuted: true,
    startWithVideoMuted: false,
  });
  await join(page);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.calls[1].isAudioMuted())).toBe(true);

  // The same lesson after a reload, in the same tab.
  const saved = await page.evaluate(() => sessionStorage.getItem("speexify_classroom_media_tabs-test"));
  expect(JSON.parse(saved)).toMatchObject({ audio: true });
});

test("being cut off is not taken for turning the camera off", async ({ page }) => {
  await mount(page);
  await join(page);
  // Jitsi reports the camera as off while a call is torn down.
  await emit(page, "videoMuteStatusChanged", { muted: true });
  await emit(page, "videoConferenceLeft");
  await expect.poll(() => callCount(page), { timeout: 8000 }).toBe(2);
  expect(await page.evaluate(() => window.calls[1].options.configOverwrite.startWithVideoMuted)).toBe(false);
});

test("every lesson still starts with microphone and camera on", async ({ page }) => {
  await mount(page);
  expect(await page.evaluate(() => window.calls[0].options.configOverwrite)).toMatchObject({
    startWithAudioMuted: false,
    startWithVideoMuted: false,
  });
  // Jitsi can still join muted from an older saved setting; that is undone.
  await page.evaluate(() => { window.calls[0].state().muted.audio = true; });
  await join(page);
  await expect.poll(() => page.evaluate(() => window.calls[0].isAudioMuted())).toBe(false);
});

test("the microphone and camera buttons show four different states", async ({ page }) => {
  await mount(page);
  const mic = page.locator('[data-media="audio"]:visible');
  const camera = page.locator('[data-media="video"]:visible');
  await expect(mic).toHaveCount(1);
  await expect(camera).toHaveCount(1);
  await expect(mic).toBeDisabled();
  await expect(mic).toHaveAttribute("data-state", "connecting");

  await join(page);
  await expect(mic).toHaveAttribute("data-state", "on");
  await expect(mic).toHaveAccessibleName("Mute microphone");
  await mic.click();
  await expect(mic).toHaveAttribute("data-state", "off");
  await expect(mic).toHaveAccessibleName("Unmute microphone");

  await emit(page, "cameraError", { name: "NotAllowedError" });
  await expect(camera).toHaveAttribute("data-state", "unavailable");
  await expect(camera).toHaveAccessibleName(/Camera isn't working/);
  await expect(camera).toBeEnabled();
  await emit(page, "videoMuteStatusChanged", { muted: false });
  await expect(camera).toHaveAttribute("data-state", "on");

  // One pair of buttons: Jitsi's own would hide themselves and disagree.
  const toolbar = await page.evaluate(() => window.calls[0].options.configOverwrite.toolbarButtons);
  expect(toolbar).not.toContain("microphone");
  expect(toolbar).not.toContain("camera");
  expect(toolbar).toContain("settings");
});

test("connection, device and reconnect notices never cover each other", async ({ page }) => {
  await mount(page);
  await join(page);
  await emit(page, "dominantSpeakerChanged", { id: PEER.id });
  await emit(page, "peerConnectionFailure", { isP2P: false, wasConnected: true });
  await emit(page, "cameraError", { name: "NotAllowedError" });
  const overlaps = await page.evaluate(() => {
    const parts = [".cr-video__reconnect", ".cr-video__speaker-indicator", ".cr-video__status", ".cr-video__device-notice"];
    const boxes = parts.map((selector) => ({ selector, box: document.querySelector(selector).getBoundingClientRect() }));
    const found = [];
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
      if (a.box.left < b.box.right && b.box.left < a.box.right && a.box.top < b.box.bottom && b.box.top < a.box.bottom) {
        found.push(`${a.selector} and ${b.selector}`);
      }
    }));
    return found;
  });
  expect(overlaps).toEqual([]);
});

test("the connection button opens by keyboard and can restart the video", async ({ page }) => {
  await mount(page);
  await join(page);
  await header(page).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".cr-conn-popover")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".cr-conn-popover")).toHaveCount(0);
  await expect(header(page)).toBeFocused();

  await header(page).click();
  await page.getByRole("button", { name: "Restart video" }).click();
  await expect.poll(() => callCount(page)).toBe(2);
});

test("slow internet mode changes quality without rebuilding the call, and is remembered", async ({ page }) => {
  await mount(page);
  await join(page);
  const limits = () => page.evaluate(() => window.calls.at(-1).options.configOverwrite.videoQuality.av1?.maxBitratesVideo.high ?? null);
  expect(await limits()).toBe(null);

  await header(page).click();
  const mode = page.getByRole("switch", { name: "Slow internet mode" });
  await expect(mode).toHaveAttribute("aria-checked", "false");
  await expect(mode).toHaveAccessibleDescription(/during this call/);
  await mode.press("Space");
  await expect(mode).toHaveAttribute("aria-checked", "true");
  const quality = () => page.evaluate(() => window.calls[0].commands.filter(([name]) => name === "setVideoQuality").at(-1)?.[1]);
  await expect.poll(quality).toBe(360);
  expect(await callCount(page)).toBe(1);

  // The whole menu stays on the screen, on phones too.
  const box = await page.locator(".cr-conn-popover").boundingBox();
  const width = await page.evaluate(() => document.documentElement.clientWidth);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width);

  await page.keyboard.press("Escape");
  await header(page).click();
  await expect(mode).toHaveAttribute("aria-checked", "true");
  await mode.press("Space");
  await expect.poll(quality).toBe(720);
  expect(await callCount(page)).toBe(1);
  expect(await limits()).toBe(null);
});

test("leaving hangs up before the page changes", async ({ page }) => {
  await mount(page);
  await join(page);
  await page.locator(".cr-header__back").click();
  await page.evaluate(() => {
    const call = window.calls.at(-1);
    const original = call.executeCommand.bind(call);
    call.executeCommand = (command, ...args) => {
      if (command === "hangup") localStorage.setItem("hangup-at", String(performance.timeOrigin));
      original(command, ...args);
    };
  });
  const before = await page.evaluate(() => performance.timeOrigin);
  await page.getByRole("link", { name: "Open my lesson recap" }).click();
  await page.waitForURL(/dashboard\/sessions\/tabs-test/);
  expect(await page.evaluate(() => localStorage.getItem("hangup-at"))).toBe(String(before));
});

test("a page chosen while the teacher is reconnecting is still sent", async ({ page }) => {
  await mount(page, { role: "teacher" });
  await expect(page.locator('[data-resource="a"]')).toHaveCount(1);
  await page.evaluate(() => { window.setChannelReady(false); window.testState.messages = []; });
  // Scripted clicks: the phone layout draws its tab bar over the test picker.
  const clickNow = (selector) => page.locator(selector).first().evaluate((element) => element.click());
  await clickNow(".cr-resource-tabs__add");
  await clickNow(".test-picker button:nth-of-type(2)");
  expect(await page.evaluate(() => window.testState.messages.filter((m) => m.type === "SET_RESOURCE").at(-1)?.resourceId)).toBe("b");
});

test("a learner who reconnects before the teacher gets the saved page, and nobody is told they left", async ({ page }) => {
  await mount(page);
  await expect.poll(() => page.evaluate(() => document.querySelector('[data-active="true"]')?.dataset.resource)).toBe("a");
  await page.evaluate(() => {
    window.testState.messages = [];
    window.setChannelReady(false);
    window.testState.state = { resourceId: "b" };
  });
  await page.waitForTimeout(100);
  await page.evaluate(() => window.setChannelReady(true));
  await expect.poll(() => page.evaluate(() => document.querySelector('[data-active="true"]')?.dataset.resource), { timeout: 8000 }).toBe("b");
  expect(await page.evaluate(() => window.testState.messages.some((m) => m.type === "CHAT_SYSTEM" && m.kind === "leave"))).toBe(false);
});

test("the saved page never replaces a newer live change", async ({ page }) => {
  await mount(page);
  await page.evaluate(() => { window.testState.state = { resourceId: "b" }; window.setChannelReady(false); });
  await page.waitForTimeout(100);
  await page.evaluate(() => window.setChannelReady(true));
  await page.waitForTimeout(300);
  await page.evaluate(() => window.receive({
    type: "SET_RESOURCE", resourceId: "c", openResourceIds: ["a", "c"], _from: { userId: 11, role: "teacher" },
  }));
  await page.waitForTimeout(3200);
  expect(await page.evaluate(() => document.querySelector('[data-active="true"]')?.dataset.resource)).toBe("c");
});

test("connection messages are in Arabic, with one language per line", async ({ page }) => {
  await mount(page, { locale: "ar" });
  await emit(page, "videoConferenceJoined", { id: "local" });
  await emit(page, "participantJoined", PEER);
  await emit(page, "dataChannelOpened");
  await pulse(page);
  await emit(page, "peerConnectionFailure", { isP2P: false, wasConnected: true });
  await expect(status(page)).toHaveText("انقطع اتصالك. جارٍ إعادة الاتصال…");
  expect(await status(page).textContent()).not.toMatch(/[A-Za-z]/);
});

const channelEvent = (page, event) => page.evaluate((data) => window.channelSubscribers.forEach((fn) => fn(data)), event);

test("two learners with the same name have separate hands, and one can be lowered", async ({ page }) => {
  await mount(page, { role: "teacher" });
  for (const userId of [7, 8]) {
    await channelEvent(page, { type: "RAISE_HAND", isRaised: true, userName: "Sara", _from: { userId, role: "learner" } });
  }
  const badges = page.locator(".cr-raise-hand-badge");
  await expect(badges).toHaveCount(2);
  await page.locator(".cr-raise-hand-badge__dismiss").first().evaluate((button) => button.click());
  await expect(badges).toHaveCount(1);
  const sent = await page.evaluate(() => window.testState.messages.filter((m) => m.type === "RAISE_HAND"));
  expect(sent).toEqual([{ type: "RAISE_HAND", isRaised: false, userName: "Sara", targetUserId: 7 }]);
  // Another learner cannot lower the one that is left.
  await channelEvent(page, { type: "RAISE_HAND", isRaised: false, userName: "Sara", targetUserId: 8, _from: { userId: 9, role: "learner" } });
  await expect(badges).toHaveCount(1);
});

test("in a direct call, a working call is not reported as dropped when only the server route fails", async ({ page }) => {
  test.setTimeout(60_000);
  await mount(page, { role: "teacher" });
  await join(page);
  await emit(page, "p2pStatusChanged", { isP2p: true });
  await page.evaluate(() => {
    window.onClassroomSend = (message) => {
      if (message.type !== "CALL_CHECK") return;
      setTimeout(() => window.channelSubscribers.forEach((fn) =>
        fn({ type: "CALL_CHECK_REPLY", participantId: message.participantId, ok: true })), 50);
    };
  });
  await page.waitForTimeout(13_000);
  await expect(status(page)).toBeHidden();
  // Now they really drop, and cannot answer.
  await page.evaluate(() => { window.onClassroomSend = null; });
  await expect(status(page)).toContainText("Sara Adel lost connection", { timeout: 15_000 });
});

test("this side answers for its own call only", async ({ page }) => {
  await mount(page);
  await join(page);
  await channelEvent(page, { type: "CALL_CHECK", participantId: "someone-else" });
  await channelEvent(page, { type: "CALL_CHECK", participantId: "local" });
  await expect.poll(() => page.evaluate(() => window.testState.messages.filter((m) => m.type === "CALL_CHECK_REPLY")))
    .toEqual([{ type: "CALL_CHECK_REPLY", participantId: "local", ok: true }]);
});

test("a page change the server missed is saved again, under anything newer", async ({ page }) => {
  await mount(page, { role: "teacher" });
  await expect(page.locator('[data-resource="a"]')).toHaveCount(1);
  await page.waitForTimeout(1500);
  await page.evaluate(() => { window.statePatches = []; window.testPatchFailures = 1; });
  const clickNow = (selector) => page.locator(selector).first().evaluate((element) => element.click());
  await clickNow(".cr-resource-tabs__add");
  await clickNow(".test-picker button:nth-of-type(2)");
  // The first save fails; a later one carries the same page.
  await expect.poll(() => page.evaluate(() => window.testPatchFailures), { timeout: 10_000 }).toBe(0);
  const failed = await page.evaluate(() => window.statePatches.length);
  expect(await page.evaluate(() => window.statePatches.at(-1).resourceId)).toBe("b");
  await expect.poll(() => page.evaluate((from) => window.statePatches.slice(from).some((patch) => patch.resourceId === "b"), failed), {
    timeout: 10_000,
  }).toBe(true);
});

test("the saved screen-sharing setting is used, and a change is saved", async ({ page }) => {
  await mount(page, { role: "teacher" });
  await page.waitForTimeout(800);
  await page.evaluate(() => { window.statePatches = []; });
  const menu = page.locator(".cr-host-menu__trigger").filter({ visible: true });
  test.skip(await menu.count() === 0, "the host menu is not shown in this layout");
  await menu.click();
  await page.locator(".cr-host-menu__panel input[type=checkbox]").last().evaluate((input) => input.click());
  await expect.poll(() => page.evaluate(() => window.statePatches.map((patch) => patch.moderation?.learnerScreenShare)))
    .toContain(false);
});

test("a learner who comes back while the teacher is away gets the saved sharing setting", async ({ page }) => {
  await mount(page);
  const blocked = page.getByRole("button", { name: "The teacher has turned off screen sharing", exact: false });
  const share = page.getByRole("button", { name: "Share your screen", exact: false }).filter({ visible: true });
  test.skip(await share.count() === 0, "this device cannot share its screen");
  await page.evaluate(() => {
    window.testState.state.moderation = { learnerScreenShare: false };
    window.setChannelReady(false);
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => window.setChannelReady(true));
  await expect(share).toHaveCount(0, { timeout: 8000 });
  await expect(blocked.or(page.locator(".cr-controls__btn[disabled]")).first()).toBeVisible();
});

test("first join transport failure gets one fresh attempt even if left follows", async ({ page }) => {
  await mount(page);
  await emit(page, "errorOccurred", { error: { name: "conference.connectionError" } });
  await emit(page, "videoConferenceLeft");
  await expect(page.locator(".cr-video__error")).toHaveCount(0);
  await expect.poll(() => callCount(page)).toBe(2);
  await join(page);
  await expect(page.locator(".cr-video__error")).toHaveCount(0);
});

test("access denial cancels a pending automatic join", async ({ page }) => {
  await mount(page);
  await emit(page, "errorOccurred", { error: { name: "conference.connectionError" } });
  await emit(page, "errorOccurred", { error: { name: "conference.connectionError.accessDenied" } });
  await expect(page.locator(".cr-video__error")).toBeVisible();
  await page.waitForTimeout(2000);
  expect(await callCount(page)).toBe(1);
});

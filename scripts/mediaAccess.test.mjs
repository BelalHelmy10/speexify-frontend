import test from "node:test";
import assert from "node:assert/strict";

import {
  causeFromError,
  causeFromJitsiError,
  describeEnvironment,
  fixStepsFor,
  groupProblems,
  openCameraAndMic,
  probeMedia,
  refineCause,
} from "../lib/mediaAccess.mjs";

const UA = {
  chromeAndroid: "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  safariIphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  chromeIphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  instagramIphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 357.0.0.25.101 (iPhone15,3; iOS 18_1; en_US)",
  facebookAndroid: "Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.39 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/489.0.0.66.81;]",
  chromeWindows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  edgeWindows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  safariMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  firefoxMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.6; rv:133.0) Gecko/20100101 Firefox/133.0",
  samsung: "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
};

test("names the browser and device people use", () => {
  assert.equal(describeEnvironment(UA.chromeAndroid).label, "Chrome · Android");
  assert.equal(describeEnvironment(UA.safariIphone).label, "Safari · iPhone");
  assert.equal(describeEnvironment(UA.chromeIphone).label, "Chrome · iPhone");
  assert.equal(describeEnvironment(UA.chromeWindows).label, "Chrome · Windows");
  assert.equal(describeEnvironment(UA.edgeWindows).label, "Edge · Windows");
  assert.equal(describeEnvironment(UA.safariMac).label, "Safari · Mac");
  assert.equal(describeEnvironment(UA.firefoxMac).label, "Firefox · Mac");
  assert.equal(describeEnvironment(UA.samsung).label, "Samsung Internet · Android");
  // An iPad asking for the desktop site looks like a Mac with touch.
  assert.equal(describeEnvironment(UA.safariMac, { maxTouchPoints: 5 }).label, "Safari · iPad");
});

test("recognises other apps' built-in browsers", () => {
  const insta = describeEnvironment(UA.instagramIphone);
  assert.equal(insta.inApp, true);
  assert.equal(insta.label, "Instagram app · iPhone");
  const fb = describeEnvironment(UA.facebookAndroid);
  assert.equal(fb.inApp, true);
  assert.equal(fb.label, "Facebook app · Android");
  assert.equal(describeEnvironment(UA.chromeAndroid).inApp, false);
});

test("reads why the browser refused", () => {
  assert.equal(causeFromError({ name: "NotAllowedError", message: "Permission denied" }), "blocked");
  assert.equal(causeFromError({ name: "NotAllowedError", message: "Permission denied by system" }), "system");
  assert.equal(causeFromError({ name: "NotAllowedError", message: "Permission dismissed" }), "dismissed");
  assert.equal(causeFromError({ name: "NotFoundError" }), "missing");
  assert.equal(causeFromError({ name: "NotReadableError", message: "Could not start video source" }), "in_use");
  assert.equal(causeFromError({ name: "OverconstrainedError" }), "unknown");
  assert.equal(causeFromJitsiError("gum.permission_denied"), "blocked");
  assert.equal(causeFromJitsiError("gum.not_found"), "missing");
  assert.equal(causeFromJitsiError("gum.general"), "in_use");
  assert.equal(causeFromJitsiError("something else"), "unknown");
});

test("sharpens the cause with the browser's own setting", () => {
  // Allowed in the browser but still refused: the device settings block it.
  assert.equal(refineCause("blocked", { permission: "granted" }), "system");
  // The browser would still ask: the question was closed.
  assert.equal(refineCause("blocked", { permission: "prompt" }), "dismissed");
  // Blocked in the browser, whatever the call said.
  assert.equal(refineCause("in_use", { permission: "denied" }), "blocked");
  assert.equal(refineCause("unknown", { permission: "granted", hasDevice: false }), "missing");
  // A missing device list before access is allowed proves nothing.
  assert.equal(refineCause("unknown", { permission: "prompt", hasDevice: false }), "unknown");
  assert.equal(refineCause("blocked", { inApp: true }), "inapp");
  assert.equal(refineCause("in_use", { inApp: true }), "in_use");
});

function fakeNavigator({ refuse = {}, permission = "prompt", devices = ["audioinput", "videoinput"], userAgent = UA.chromeWindows } = {}) {
  const calls = [];
  const stopped = [];
  const track = (kind) => ({ kind, stop: () => stopped.push(kind) });
  return {
    calls,
    stopped,
    userAgent,
    permissions: { query: async () => ({ state: permission }) },
    mediaDevices: {
      enumerateDevices: async () => devices.map((kind) => ({ kind })),
      getUserMedia: async (constraints) => {
        const wanted = ["audio", "video"].filter((kind) => constraints[kind]);
        calls.push(wanted.join("+"));
        const refused = wanted.find((kind) => refuse[kind]);
        if (refused) throw refuse[refused];
        const tracks = wanted.map(track);
        return { getTracks: () => tracks };
      },
    },
  };
}

test("asks once when both work", async () => {
  const nav = fakeNavigator();
  const found = await openCameraAndMic({}, { nav });
  assert.deepEqual(nav.calls, ["audio+video"]);
  assert.equal(found.audio.ok, true);
  assert.equal(found.video.ok, true);
  assert.equal(found.stream.getTracks().length, 2);
});

test("a busy camera never costs the microphone", async () => {
  const nav = fakeNavigator({ refuse: { video: { name: "NotReadableError" } } });
  const found = await openCameraAndMic({}, { nav });
  assert.deepEqual(nav.calls, ["audio+video", "audio", "video"]);
  assert.equal(found.audio.ok, true);
  assert.equal(found.video.ok, false);
  assert.equal(found.video.cause, "in_use");
  assert.deepEqual(found.stream.getTracks().map((t) => t.kind), ["audio"]);
});

test("a closed question is not asked twice more", async () => {
  const nav = fakeNavigator({ refuse: { audio: { name: "NotAllowedError", message: "Permission dismissed" } } });
  const found = await openCameraAndMic({}, { nav });
  assert.deepEqual(nav.calls, ["audio+video"]);
  assert.equal(found.audio.cause, "dismissed");
  assert.equal(found.video.cause, "dismissed");
});

test("a blocked site is reported as blocked, and as an app problem in another app", async () => {
  const blocked = { name: "NotAllowedError", message: "Permission denied" };
  const nav = fakeNavigator({ refuse: { audio: blocked, video: blocked }, permission: "denied" });
  const found = await openCameraAndMic({}, { nav });
  assert.equal(found.audio.cause, "blocked");
  assert.equal(found.video.cause, "blocked");

  const inApp = fakeNavigator({ refuse: { audio: blocked, video: blocked }, userAgent: UA.instagramIphone });
  const inAppFound = await openCameraAndMic({}, { nav: inApp });
  assert.equal(inAppFound.video.cause, "inapp");
});

test("no camera API at all", async () => {
  const found = await openCameraAndMic({}, { nav: { userAgent: UA.chromeWindows } });
  assert.equal(found.video.cause, "unsupported");
  const inApp = await openCameraAndMic({}, { nav: { userAgent: UA.facebookAndroid } });
  assert.equal(inApp.audio.cause, "inapp");
});

test("a probe lets the device go at once", async () => {
  const nav = fakeNavigator();
  const result = await probeMedia("video", { nav });
  assert.equal(result.ok, true);
  assert.deepEqual(nav.stopped, ["video"]);
});

test("every cause on every device has steps and a way forward", () => {
  const envs = Object.values(UA).map((ua) => describeEnvironment(ua));
  const causes = ["blocked", "dismissed", "system", "in_use", "missing", "inapp", "unsupported", "unknown"];
  for (const env of envs) {
    for (const cause of causes) {
      for (const kind of ["audio", "video", "both"]) {
        const { steps, actions } = fixStepsFor(cause, env, kind);
        assert.ok(steps.length > 0, `${cause} on ${env.label}`);
        assert.ok(actions.length > 0, `${cause} on ${env.label}`);
      }
    }
  }
  // Safari only asks again after a reload, so that's the main button there.
  assert.deepEqual(fixStepsFor("blocked", describeEnvironment(UA.safariIphone)).actions, ["reload", "retry"]);
  assert.equal(fixStepsFor("blocked", describeEnvironment(UA.chromeAndroid)).actions[0], "retry");
  // Android in-app browsers get a one-tap way into Chrome.
  assert.ok(fixStepsFor("inapp", describeEnvironment(UA.facebookAndroid)).actions.includes("chrome"));
  assert.ok(fixStepsFor("inapp", describeEnvironment(UA.instagramIphone)).actions.includes("app"));
});

test("the same cause for both devices makes one guide", () => {
  assert.deepEqual(groupProblems({ audio: "blocked", video: "blocked" }), [{ cause: "blocked", kind: "both" }]);
  assert.deepEqual(groupProblems({ audio: "in_use", video: "missing" }), [
    { cause: "missing", kind: "video" },
    { cause: "in_use", kind: "audio" },
  ]);
  assert.deepEqual(groupProblems({ audio: null, video: null }), []);
});

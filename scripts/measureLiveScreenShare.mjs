// Opt-in measurement: one person shares a 1080p screen of moving text with
// several viewers. Uses the real classroom UI and live-sync code, real WebRTC,
// and an isolated screen room on the configured video service. The camera call
// is simulated by default. Add --camera to run the actual group call,
// verify inbound speech and camera frames and measure both uploads.
//
//   node scripts/measureLiveScreenShare.mjs [--viewers 3] [--seconds 20] [--camera] [--direct] [--drop] [--picture FILE]
//
// --direct turns the video-server route off, to compare with sharing directly.
// --drop   then reports the presenter's screen room as failed, the way Jitsi
//          does: every viewer must get the picture back directly.
// --picture saves what the first viewer receives, to check that text is
//           readable (a PNG).
// Fails unless every viewer keeps decoding the full-size picture and, unless
// --direct, the presenter ends up uploading a single copy.
import fs from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { buildClassroomHarness } from "../tests/classroom/support/buildClassroomHarness.mjs";
import { createTokenSigner, launchBrowser, openClassroom, countLivePeople, startClassroomServer, VIDEO_DOMAIN } from "./support/liveClassroom.mjs";

const flags = process.argv.slice(2);
const option = (name, fallback) => {
  const index = flags.indexOf(`--${name}`);
  return index >= 0 ? Number(flags[index + 1]) : fallback;
};
const viewerCount = option("viewers", 3);
const seconds = option("seconds", 20);
const direct = flags.includes("--direct");
const drop = flags.includes("--drop");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const withCamera = flags.includes("--camera");
const cameraRoom = "speexify-diagnostic-" + randomUUID();
const sign = await createTokenSigner();
const harness = buildClassroomHarness({ realChannel: true, liveVideo: withCamera });
const server = await startClassroomServer();
const room = `speexify-diagnostic-${randomUUID()}`;
const browsers = [];

async function openPerson(browser, role, userId) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on("pageerror", (error) => console.error(`${role} ${userId}: ${error.message}`));
  await page.evaluateOnNewDocument(({ userId, screenRoom, withCamera }) => {
    if (window !== window.top) return;
    window.testUserId = String(userId);
    window.testScreenRoom = screenRoom;
    // openClassroom installs its own observer in every frame with --camera.
    if (!withCamera) {
      const Original = window.RTCPeerConnection;
      window.livePeers = [];
      window.RTCPeerConnection = class extends Original {
        constructor(...args) {
          super(...args);
          window.livePeers.push(this);
        }
      };
    }
    // Keeps hold of the screen room, so --drop can report it as lost.
    let library;
    Object.defineProperty(window, "JitsiMeetJS", {
      configurable: true,
      get: () => library,
      set: (value) => {
        library = value;
        const prototype = value?.JitsiConnection?.prototype;
        if (!prototype) return;
        const original = prototype.initJitsiConference;
        prototype.initJitsiConference = function initJitsiConference(...args) {
          window.probeConference = original.apply(this, args);
          return window.probeConference;
        };
      },
    });
    // A 1080p page of text that scrolls, as when someone reads through a document.
    const shareScreen = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 1920;
      canvas.height = 1080;
      const draw = canvas.getContext("2d");
      let offset = 0;
      setInterval(() => {
        offset += 4;
        draw.fillStyle = "#fff";
        draw.fillRect(0, 0, 1920, 1080);
        draw.fillStyle = "#101a3a";
        draw.font = "22px Georgia";
        for (let line = 0; line < 42; line += 1) {
          const number = line + Math.floor(offset / 28);
          draw.fillText(`${number}. The quick brown fox jumps over the lazy dog while learners read line ${number * 7919 % 1000} aloud.`, 60, 30 + line * 28 - (offset % 28));
        }
      }, 1000 / 15);
      return canvas.captureStream(15);
    };
    navigator.mediaDevices.getDisplayMedia = shareScreen;
    window.probeShareScreen = shareScreen;
  }, {
    userId,
    withCamera,
    screenRoom: direct
      ? { enabled: false }
      : { enabled: true, domain: VIDEO_DOMAIN, roomName: room, jwt: sign({ room, name: `Synthetic ${userId}`, moderator: false }) },
  });
  if (withCamera) {
    await openClassroom(browser, {
      preparedPage: page, origin: server.origin, role, userId, harness, room: cameraRoom,
      sign, group: true, steadySound: true, p2p: false,
    });
  } else {
    await page.goto(`${server.origin}/?role=${role}&user=${userId}`);
    await page.addStyleTag({ content: harness.css });
    await page.addScriptTag({ content: harness.script });
  }
  // The test page replaces getDisplayMedia with a small picture; use ours.
  await page.evaluate(() => { navigator.mediaDevices.getDisplayMedia = window.probeShareScreen; });
  await page.waitForSelector("iframe");
  if (withCamera) {
    await page.waitForFunction(() => window.liveEvents.some(event => event.name === "videoConferenceJoined"), { timeout: 40000 });
  } else {
    await page.evaluate(() => window.calls.at(-1).emit("videoConferenceJoined", { id: "local" }));
  }
  return page;
}

/** What this page sends, and how many of its connections send video. */
const sending = (page) => page.evaluate(async () => {
  const total = { bytes: 0, copies: 0 };
  for (const peer of window.livePeers) {
    if (peer.connectionState !== "connected") continue;
    let sends = false;
    for (const stat of (await peer.getStats()).values()) {
      if (stat.type === "outbound-rtp" && stat.kind === "video" && stat.bytesSent) {
        total.bytes += stat.bytesSent;
        sends = true;
      }
    }
    if (sends) total.copies += 1;
  }
  return total;
});
const watching = (page) => page.evaluate(() => {
  const video = document.querySelector(".cr-screen-stage__video");
  return video ? { width: video.videoWidth, frames: video.getVideoPlaybackQuality().totalVideoFrames } : null;
});
const allReceiving = async (pages, timeoutMs) => {
  const since = Date.now();
  const times = pages.map(() => null);
  let previous = await Promise.all(pages.map(watching));
  while (Date.now() - since < timeoutMs && times.includes(null)) {
    await sleep(250);
    const current = await Promise.all(pages.map(watching));
    current.forEach((now, index) => {
      if (times[index] === null && now?.width && now.frames > (previous[index]?.frames ?? Infinity)) times[index] = Date.now() - since;
    });
    previous = current;
  }
  return times;
};

let ok = false;
try {
  browsers.push(await launchBrowser(), await launchBrowser());
  const teacher = await openPerson(browsers[0], "teacher", 1);
  const viewers = [];
  for (let index = 0; index < viewerCount; index += 1) viewers.push(await openPerson(browsers[1], "learner", 10 + index));
  await sleep(1500);

  await teacher.evaluate(() => [...document.querySelectorAll("button")].find((button) => button.getAttribute("aria-label") === "Share your screen").click());
  await teacher.waitForFunction(() => [...document.querySelectorAll("button")].some((button) => button.textContent.includes("Choose what to share")));
  await teacher.evaluate(() => [...document.querySelectorAll("button")].find((button) => button.textContent.includes("Choose what to share")).click());
  const firstPictureMs = await allReceiving(viewers, 20_000);

  // Time for everyone to move to the video server and for quality to settle.
  await sleep(15_000);
  const measure = async () => {
    const frame = withCamera && teacher.frames().find(f => f.url().startsWith("https://" + VIDEO_DOMAIN + "/"));
    return { at: Date.now(), sent: await sending(teacher), camera: frame && await sending(frame), seen: await Promise.all(viewers.map(watching)) };
  };
  const before = await measure();
  await sleep(seconds * 1000);
  const after = await measure();
  const elapsed = (after.at - before.at) / 1000;
  const result = {
    viewers: viewerCount,
    route: direct ? "direct" : "automatic",
    firstPictureMs,
    copiesUploaded: after.sent.copies,
    uploadKbps: Math.round(((after.sent.bytes - before.sent.bytes) * 8) / elapsed / 1000),
    viewerFps: after.seen.map((now, index) => Math.round(((now?.frames || 0) - (before.seen[index]?.frames || 0)) / elapsed)),
    viewerWidth: after.seen.map((now) => now?.width || 0),
    viewerCountShown: await teacher.evaluate(() => document.querySelector(".cr-screen-stage")?.textContent.match(/(\d+) (?:person|people)/)?.[1] || null),
  };
  ok = result.firstPictureMs.every((ms) => ms !== null)
    && result.viewerWidth.every((width) => width === 1920)
    && result.viewerFps.every((fps) => fps > 0)
    && result.viewerCountShown === String(viewerCount)
    && (direct || result.copiesUploaded === 1);

  if (withCamera) {
    result.cameraKbps = Math.round((after.camera.bytes - before.camera.bytes) * 8 / elapsed / 1000);
    result.totalVideoKbps = result.cameraKbps + result.uploadKbps;
    result.callStreams = await Promise.all([teacher, ...viewers].map(page => countLivePeople(page)));
    ok = ok && result.cameraKbps > 0 && result.callStreams.every(s => s.audio >= viewerCount && s.video >= viewerCount);
  }

  if (flags.includes("--picture")) {
    const picture = await viewers[0].evaluate(() => {
      const video = document.querySelector(".cr-screen-stage__video");
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext("2d").drawImage(video, 0, 0);
      return canvas.toDataURL("image/png").split(",")[1];
    });
    await fs.writeFile(flags[flags.indexOf("--picture") + 1], Buffer.from(picture, "base64"));
  }

  if (drop) {
    await teacher.evaluate(() => {
      const { CONFERENCE_FAILED } = window.JitsiMeetJS.events.conference;
      window.probeConference.eventEmitter.emit(CONFERENCE_FAILED, "probe");
    });
    result.pictureBackMs = await allReceiving(viewers, 45_000);
    await sleep(3000);
    result.copiesAfterDrop = (await sending(teacher)).copies;
    ok = ok && result.pictureBackMs.every((ms) => ms !== null) && result.copiesAfterDrop === viewerCount;
  }

  await teacher.evaluate(() => [...document.querySelectorAll("button")].find((button) => button.textContent.includes("Stop sharing"))?.click());
  await sleep(1500);
  result.clearedForEveryone = (await Promise.all([teacher, ...viewers].map((page) =>
    page.evaluate(() => !document.querySelector(".cr-screen-stage"))))).every(Boolean);
  ok = ok && result.clearedForEveryone;
  console.log(JSON.stringify({ ...result, ok }));
} catch (error) {
  console.error(error);
} finally {
  await Promise.race([Promise.allSettled(browsers.map((browser) => browser.close())), sleep(8000)]);
  for (const browser of browsers) browser.process()?.kill("SIGKILL");
  await server.close();
}
process.exit(ok ? 0 : 1);

// Opt-in measurement: how long the real classroom takes to carry two-way
// media, and what happens when one person's network drops. Uses the actual
// classroom UI and live-sync connection, real WebRTC, an isolated room and synthetic devices.
//
//   node scripts/measureLiveClassroom.mjs join   [--runs 5] [--bridge|--relay] [--files-ready]
//   node scripts/measureLiveClassroom.mjs outage [--seconds 15] [--runs 1] [--bridge]
//   node scripts/measureLiveClassroom.mjs reconnect
//   node scripts/measureLiveClassroom.mjs expiry  [--seconds 25] [--bridge]
//   node scripts/measureLiveClassroom.mjs close   [--navigate|--abrupt]
//
//   node scripts/measureLiveClassroom.mjs group   [--people 4]
//   node scripts/measureLiveClassroom.mjs slow    [--kbps 150] [--loss 0] [--seconds 40] [--config '{"enableOpusRed":true}']
//
// "group" needs every person to see and hear every other person.
// "slow" limits the learner's upload and reports what the teacher receives,
// so settings can be compared. It always passes if sound keeps arriving.
// "--files-ready" joins as if the dashboard had already downloaded the call's
// large files. Without it, every join is like the first one on a device.
// "expiry" is an outage that starts after the learner's video token expired.
// "close" times how long the others keep seeing someone who closed the tab.
// "outage" suspends the learner's whole browser network process, so TCP and
// WebRTC UDP stop together, but its addresses stay the same: it does not stand
// in for moving from Wi-Fi to cellular. Exits unsuccessfully unless media comes
// back on both sides, and both screens say so, without anyone pressing a button.
import fs from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { buildClassroomHarness } from "../tests/classroom/support/buildClassroomHarness.mjs";
import {
  closeClassroom, countLivePeople, createTokenSigner, launchBrowser, limitCallNetwork, networkServicePid,
  openClassroom, prepareCallLimit, readInboundMedia, readJoinSteps, readReceivedQuality, readSentVideo, startClassroomServer,
  waitForFlowingMedia, writeDetailedCamera,
} from "./support/liveClassroom.mjs";

const [scenario = "join", ...flags] = process.argv.slice(2);
const option = (name, fallback) => {
  const index = flags.indexOf(`--${name}`);
  return index >= 0 ? Number(flags[index + 1]) : fallback;
};
const runs = option("runs", scenario === "join" ? 5 : 1);
const outageSeconds = option("seconds", scenario === "expiry" ? 25 : 15);
const jitsiConfig = flags.includes("--config") ? JSON.parse(flags[flags.indexOf("--config") + 1]) : {};
const p2p = !flags.includes("--bridge");
const relayOnly = flags.includes("--relay");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const print = (value) => console.log(JSON.stringify(value));

const sign = await createTokenSigner();
const harness = buildClassroomHarness({ liveVideo: true, realChannel: true });
const server = await startClassroomServer();

const uiState = (page) => page.evaluate(() => ({
  header: document.querySelector(".cr-header__pill-signal")?.getAttribute("aria-label") || "",
  overlay: document.querySelector(".cr-video__error p")?.textContent || "",
  status: document.querySelector(".cr-video__status")?.textContent || "",
  calls: window.calls.length,
}));
const eventsSince = (page, since) => page.evaluate((from) => window.liveEvents
  .filter((event) => event.at >= from)
  .map((event) => `${((event.at - from) / 1000).toFixed(1)}s ${event.name}${event.event?.isP2p !== undefined ? `(${event.event.isP2p})` : ""}${event.event?.muted !== undefined ? `(muted=${event.event.muted})` : ""}${event.name === "errorOccurred" ? `(${JSON.stringify(event.event).slice(0, 300)})` : ""}`), since);

async function startPair(room, { learnerTokenTtlSeconds, cameraFile, limited = false, steadySound = false } = {}) {
  const browsers = [];
  try {
    for (const role of ["teacher", "learner"]) browsers.push(await launchBrowser({ cameraFile }));
    const startedAt = Date.now();
    const pages = await Promise.all(["teacher", "learner"].map((role, index) =>
      openClassroom(browsers[index], { origin: server.origin, harness, role, room, sign, p2p, relayOnly,
        jitsiConfig, steadySound, filesReady: flags.includes("--files-ready"), ...(role === "learner" && learnerTokenTtlSeconds ? { firstTokenTtlSeconds: learnerTokenTtlSeconds } : {}) })));
    if (limited) await prepareCallLimit(pages[1]);
    const [teacherMs, learnerMs] = await Promise.all(pages.map(async (page) => {
      const created = await page.evaluate(() => window.liveEvents.find((event) => event.name === "callCreated")?.at);
      return waitForFlowingMedia(page, { since: created || startedAt });
    }));
    if (process.env.CLASSROOM_MEDIA_MONITOR) {
      const samples = await Promise.all(pages.map(async page => {
        await page.waitForFunction(() => window.qualitySamples.some(m => m.audio && m.video), { timeout: 12000 });
        return page.evaluate(() => window.qualitySamples.at(-1));
      }));
      print({ samples });
    }
    return { browsers, pages, timings: { teacherMs, learnerMs } };
  } catch (error) {
    await Promise.allSettled(browsers.map(closeClassroom));
    throw error;
  }
}

async function runJoin() {
  const { browsers, pages, timings } = await startPair(`speexify-diagnostic-${randomUUID()}`);
  try {
    const joined = await Promise.all(pages.map((page) => page.evaluate(() => {
      const at = (name) => window.liveEvents.find((event) => event.name === name)?.at;
      return at("videoConferenceJoined") - at("callCreated");
    })));
    const media = await Promise.all(pages.map(readInboundMedia));
    const result = { scenario, p2p, relayOnly, joinedMs: joined, mediaMs: [timings.teacherMs, timings.learnerMs], receivedHeight: media.map((m) => m?.videoHeight), relay: media.map((m) => m?.relay), steps: await Promise.all(pages.map(readJoinSteps)) };
    print(result);
    return result.mediaMs.every((ms) => ms !== null) && (!relayOnly || result.relay.every(Boolean));
  } finally {
    await Promise.allSettled(browsers.map(closeClassroom));
  }
}

async function runOutage({ expiredToken = false } = {}) {
  const tokenSeconds = 40;
  const signedAt = Date.now();
  const { browsers, pages, timings } = await startPair(
    `speexify-diagnostic-${randomUUID()}`,
    { steadySound: flags.includes("--steady-sound"), ...(expiredToken ? { learnerTokenTtlSeconds: tokenSeconds } : {}) }
  );
  const [teacher, learner] = pages;
  let pid = null;
  try {
    if (timings.teacherMs === null || timings.learnerMs === null) throw new Error("No two-way media before the outage");
    // Past the expiry plus any clock difference with the server.
    if (expiredToken) await sleep(Math.max(0, signedAt + (tokenSeconds + 30) * 1000 - Date.now()));
    await sleep(4000);
    pid = networkServicePid(browsers[1]);
    const downAt = Date.now();
    process.kill(pid, "SIGSTOP");
    const timeline = [];
    while (Date.now() - downAt < outageSeconds * 1000) {
      await sleep(Math.max(0, Math.min(2000, outageSeconds * 1000 - (Date.now() - downAt))));
      timeline.push({ t: Math.round((Date.now() - downAt) / 1000), teacher: await uiState(teacher), learner: await uiState(learner) });
    }
    process.kill(pid, "SIGCONT");
    pid = null;
    const upAt = Date.now();
    const beforeFlow = await Promise.all(pages.map(readInboundMedia));
    const recovery = await Promise.all(pages.map((page) => waitForFlowingMedia(page, { since: upAt, timeoutMs: 75_000 })));
    await sleep(5000);
    const after = { teacher: await uiState(teacher), learner: await uiState(learner) };
    const tilesSeenByTeacher = await othersSeenBy(teacher);
    print({
      flow: await Promise.all(pages.map(async (page, index) => {
        const afterFlow = await readInboundMedia(page);
        const before = beforeFlow[index];
        const levels = await page.evaluate(() => window.qualitySamples?.slice(-15).map(m => m.height));
        return { newFrames: afterFlow?.frames - before?.frames, audioBytes: afterFlow?.audioBytes - before?.audioBytes, levels };
      })),
      scenario, p2p, outageSeconds, recoveryMs: { teacher: recovery[0], learner: recovery[1] }, timeline,
      after,
      tilesSeenByTeacher,
      events: { teacher: await eventsSince(teacher, downAt), learner: await eventsSince(learner, downAt) },
    });
    // Media that is back behind an error screen is not a recovery.
    // Neither is a screen that still says someone is gone, or an extra tile.
    const screensRecovered = tilesSeenByTeacher === 1
      && [after.teacher, after.learner].every((ui) => !ui.overlay && !/lost connection|dropped/.test(ui.status) && /video call: Connected/.test(ui.header));
    return recovery.every((ms) => ms !== null) && screensRecovered;
  } finally {
    if (pid) process.kill(pid, "SIGCONT");
    await Promise.allSettled(browsers.map(closeClassroom));
  }
}

// Mute, press Reconnect: the person must come back muted, and the other side
// must not be left with a second tile for them.
async function runReconnect() {
  const { browsers, pages } = await startPair(`speexify-diagnostic-${randomUUID()}`);
  const [teacher, learner] = pages;
  try {
    await learner.evaluate(() => window.calls.at(-1).executeCommand("toggleAudio"));
    await sleep(1500);
    const mutedBefore = await learner.evaluate(() => window.calls.at(-1).isAudioMuted());
    const pressedAt = Date.now();
    await learner.evaluate(() => {
      const onVideo = document.querySelector(".cr-video__reconnect");
      if (onVideo) onVideo.click();
      else document.querySelector(".cr-header__pill-signal").click();
    });
    await learner.evaluate(() => document.querySelector(".cr-conn-popover__action")?.click());
    await learner.waitForFunction((from) => window.liveEvents.some((event) => event.name === "videoConferenceJoined" && event.at > from), { timeout: 45_000 }, pressedAt);
    await sleep(4000);
    const mutedAfter = await learner.evaluate(() => window.calls.at(-1).isAudioMuted());
    const othersSeenByTeacher = await othersSeenBy(teacher);
    print({ scenario, mutedBefore, mutedAfter, othersSeenByTeacher, events: { teacher: await eventsSince(teacher, pressedAt), learner: await eventsSince(learner, pressedAt) } });
    return mutedBefore === true && mutedAfter === true && othersSeenByTeacher === 1;
  } finally {
    await Promise.allSettled(browsers.map(closeClassroom));
  }
}

const othersSeenBy = (page) => page.evaluate(() => {
  const call = window.calls.at(-1);
  const own = String(call._myUserID || "");
  return (call.getParticipantsInfo() || []).filter((person) => String(person.participantId) !== own).length;
});

// The learner closes the tab: how long does the teacher keep their tile?
async function runClose() {
  const { browsers, pages } = await startPair(`speexify-diagnostic-${randomUUID()}`);
  const [teacher, learner] = pages;
  try {
    await sleep(3000);
    const before = await othersSeenBy(teacher);
    const closedAt = Date.now();
    // Both run the page's own closing handlers, as a person's browser does.
    // "--abrupt" skips beforeunload, which phones often do not fire.
    if (flags.includes("--navigate")) await learner.goto("about:blank");
    else await learner.close({ runBeforeUnload: !flags.includes("--abrupt") });
    let goneMs = null;
    while (Date.now() - closedAt < 120_000) {
      if (await othersSeenBy(teacher) === 0) {
        goneMs = Date.now() - closedAt;
        break;
      }
      await sleep(100);
    }
    print({ scenario, p2p, how: ["navigate", "abrupt"].find((way) => flags.includes(`--${way}`)) || "close", before, goneMs });
    return before === 1 && goneMs !== null && goneMs < 5000;
  } finally {
    await Promise.allSettled(browsers.map(closeClassroom));
  }
}

async function runGroup() {
  const people = option("people", 4);
  const room = `speexify-diagnostic-${randomUUID()}`;
  const browsers = [];
  try {
    for (let index = 0; index < people; index += 1) browsers.push(await launchBrowser());
    const pages = await Promise.all(browsers.map((browser, index) => openClassroom(browser, {
      origin: server.origin, harness, room, sign, jitsiConfig, steadySound: true, group: true,
      role: index === 0 ? "teacher" : "learner",
      userId: index + 1,
    })));
    const startedAt = Date.now();
    const expected = people - 1;
    let seen = [];
    let everyoneMs = null;
    while (Date.now() - startedAt < 60_000) {
      // Before the call opens, each check fails at once. Without a pause, this
      // loop would keep the browsers' start-up messages from being handled.
      await sleep(250);
      seen = await Promise.all(pages.map((page) => countLivePeople(page).catch(() => ({ video: 0, audio: 0 }))));
      if (seen.every(({ video, audio }) => video >= expected && audio >= expected)) {
        everyoneMs = Date.now() - startedAt;
        break;
      }
    }
    const tiles = await Promise.all(pages.map(othersSeenBy));
    const screens = await Promise.all(pages.map(uiState));
    print({ scenario, people, everyoneMs, seen, tiles, screens: screens.map((ui) => ui.overlay || ui.status || ui.header) });
    return everyoneMs !== null && tiles.every((count) => count === expected)
      && screens.every((ui) => !ui.overlay && !ui.status && /video call: Connected/.test(ui.header));
  } finally {
    await Promise.allSettled(browsers.map(closeClassroom));
  }
}

async function runSlow() {
  const kbps = option("kbps", 150);
  const lossPercent = option("loss", 0);
  const seconds = option("seconds", 40);
  const cameraFile = await writeDetailedCamera();
  let browsers = [];
  try {
    const pair = await startPair(`speexify-diagnostic-${randomUUID()}`, {
      cameraFile,
      limited: true,
      steadySound: true,
    });
    browsers = pair.browsers;
    const [teacher, learner] = pair.pages;
    if (pair.timings.teacherMs === null) throw new Error("No media before limiting the network");
    await sleep(12_000);
    await limitCallNetwork(learner, { uploadKbps: kbps, lossPercent });
    // The sender needs a while to notice and slow down; that part counts too,
    // because people hear it.
    const start = await readReceivedQuality(teacher);
    await sleep(15_000);
    const settled = await readReceivedQuality(teacher);
    await sleep(seconds * 1000);
    const end = await readReceivedQuality(teacher);
    if (flags.includes("--restore") && process.env.CLASSROOM_MEDIA_MONITOR) {
      await prepareCallLimit(learner);
      const deadline = Date.now() + 75000;
      // Check the selected layer AND actual new frames. An encoder may
      // continue at its minimum layer even with a zero sender constraint.
      const baseline = await learner.evaluate(() => window.qualitySamples.length);
      while (true) {
        const restored = await learner.evaluate(n => {
          const list = window.qualitySamples;
          return list.length > n && list.at(-1).height > 0;
        }, baseline);
        if (restored) {
          const before = await readReceivedQuality(teacher);
          await sleep(3000);
          const after = await readReceivedQuality(teacher);
          if (after.frames > before.frames + 15 && after.audioBytes > before.audioBytes) break;
        }
        if (Date.now() >= deadline) throw new Error("Video did not resume after lifting the limit");
        await sleep(1000);
      }
      print({ resumed: true, levels: await learner.evaluate(() => window.qualitySamples.map(m => m.height)) });
    }
    const period = (from, to, length) => ({
      audioGapsPercent: Number((100 * (to.concealed - from.concealed) / Math.max(1, to.samples - from.samples)).toFixed(2)),
      audioKbps: Math.round((to.audioBytes - from.audioBytes) * 8 / length / 1000),
      audioDelayMs: Math.round(1000 * (to.audioDelay - from.audioDelay) / Math.max(1, to.audioEmitted - from.audioEmitted)),
      videoKbps: Math.round((to.videoBytes - from.videoBytes) * 8 / length / 1000),
      fps: Math.round((to.frames - from.frames) / length),
      frozenPercent: Math.round(100 * (to.freezeSeconds - from.freezeSeconds) / length),
    });
    print({
      scenario, p2p, kbps, lossPercent, jitsiConfig,
      adapting: period(start, settled, 15), settled: period(settled, end, seconds),
      sent: await readSentVideo(learner), height: end.height, codecs: [...new Set(end.codecs)],
    });
    return end.audioBytes > settled.audioBytes;
  } finally {
    await Promise.allSettled(browsers.map(closeClassroom));
    await fs.rm(cameraFile, { force: true });
  }
}

const scenarios = {
  group: runGroup,
  slow: runSlow,
  join: runJoin,
  outage: () => runOutage(),
  reconnect: runReconnect,
  expiry: () => runOutage({ expiredToken: true }),
  close: runClose,
};
try {
  if (!scenarios[scenario]) throw new Error(`Unknown scenario: ${scenario}`);
  let passed = 0;
  for (let run = 0; run < runs; run += 1) {
    const ok = await scenarios[scenario]().catch((error) => {
      print({ scenario, error: error.message });
      return false;
    });
    if (ok) passed += 1;
  }
  print({ result: { scenario, passed, runs } });
  if (passed !== runs) process.exitCode = 1;
} finally {
  await server.close();
}
// Killed browsers can leave their output pipes open, which would keep this
// script running; everything it started has been closed above.
process.exit(process.exitCode || 0);

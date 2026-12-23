// Shared by the opt-in live checks: the real classroom shell, real media and
// an isolated room on the configured video service. Synthetic camera and
// microphone only; no Speexify account, database or customer session.
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import puppeteer from "puppeteer";
import { WebSocketServer } from "ws";
import { findVideoAssets } from "../../lib/videoCallAssets.mjs";

export const VIDEO_DOMAIN = process.env.NEXT_PUBLIC_JITSI_DOMAIN || "meet.speexify.com";

/**
 * The video service only admits Speexify-signed tokens. The shared secret is
 * read from a local file, never from the repository or the command line.
 */
export async function createTokenSigner() {
  const file = process.env.JITSI_JWT_SECRET_FILE || path.join(os.homedir(), ".speexify", "jitsi_jwt_secret");
  const secret = await fs.readFile(file, "utf8").then((value) => value.trim()).catch(() => "");
  if (!secret) {
    throw new Error("The video service needs a signed token. Set JITSI_JWT_SECRET_FILE (see speexify-backend_/deploy/jitsi/token-auth.md).");
  }
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return ({ room, name, moderator, ttlSeconds = 1800, userId = moderator ? "teacher" : "learner" }) => {
    const now = Math.floor(Date.now() / 1000);
    const body = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({
      aud: "jitsi",
      iss: process.env.JITSI_APP_ID || "speexify",
      sub: VIDEO_DOMAIN,
      room,
      iat: now,
      nbf: now - 30,
      exp: now + ttlSeconds,
      moderator,
      context: {
        user: { id: `diagnostic-${userId}`, name, moderator, affiliation: moderator ? "owner" : "member" },
      },
    })}`;
    return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
  };
}

/**
 * Serves the page and a minimal classroom socket (join, ping and relay; no
 * authorisation, which the backend tests cover). The probe's browsers reach
 * it through the same network process that an outage suspends.
 */
export async function startClassroomServer() {
  const server = http.createServer((req, res) => {
    // Each browser keeps its role, so the socket can name the sender the way
    // the backend does (clients only trust `_from`).
    const query = new URL(req.url, "http://probe").searchParams;
    const role = query.get("role") === "teacher" ? "teacher" : "learner";
    const userId = Number(query.get("user")) || (role === "teacher" ? 1 : 2);
    if (query.has("role")) res.setHeader("Set-Cookie", `probe=${role}-${userId}; Path=/`);
    res.setHeader("Content-Type", "text/html");
    res.end('<!doctype html><html class="classroom-active"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body class="classroom-active"><div id="root"></div></body></html>');
  });
  const sockets = new WebSocketServer({ server, path: "/ws/classroom" });
  sockets.on("connection", (ws, request) => {
    const [, role = "learner", userId = "2"] = /probe=(\w+)-(\d+)/.exec(request.headers.cookie || "") || [];
    const from = { userId: Number(userId), role };
    ws.userId = from.userId;
    ws.on("message", (raw) => {
      const message = JSON.parse(String(raw));
      if (message.type === "join") {
        ws.roomId = message.roomId;
        ws.send(JSON.stringify({ type: "joined", roomId: message.roomId }));
      } else if (message.type === "ping") {
        ws.send(JSON.stringify({ type: "pong", ts: message.ts }));
      } else if (message.type === "signal") {
        // Like the backend: stamp every event with its sender, and deliver
        // targeted ones only to their recipient.
        const events = (message.data?.type === "BATCH" ? message.data.events : [message.data])
          .map((event) => ({ ...event, _from: from }));
        for (const peer of sockets.clients) {
          if (peer === ws || peer.roomId !== ws.roomId || peer.readyState !== 1) continue;
          for (const data of events) {
            if (data.to == null || Number(data.to) === peer.userId) peer.send(JSON.stringify({ ...message, data }));
          }
        }
      }
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    async close() {
      for (const ws of sockets.clients) ws.terminate();
      sockets.close();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

export function launchBrowser({ cameraFile } = {}) {
  return puppeteer.launch({
    headless: true,
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      // For the sound made in the page (see steadySound).
      "--autoplay-policy=no-user-gesture-required",
      ...(cameraFile ? [`--use-file-for-fake-video-capture=${cameraFile}`] : []),
    ],
  });
}

/**
 * Chrome's own fake camera is so simple that it needs under 300 kbps. This
 * writes a short textured, moving 720p clip that wants as much bandwidth as a
 * person in front of a camera. Returns its path; delete it afterwards.
 */
export async function writeDetailedCamera({ width = 1280, height = 720, frames = 30, fps = 30 } = {}) {
  const file = path.join(os.tmpdir(), `speexify-probe-camera-${process.pid}.y4m`);
  const handle = await fs.open(file, "w");
  await handle.write(`YUV4MPEG2 W${width} H${height} F${fps}:1 Ip A1:1 C420jpeg\n`);
  // Texture that slides and sways, so each frame differs from the last.
  const texture = Uint8Array.from({ length: 256 * 256 }, (_, i) => 128 + 50 * Math.sin(i * 0.37) + (((i * 7919) % 41) - 20));
  for (let frame = 0; frame < frames; frame += 1) {
    const shift = Math.round(12 * Math.sin((2 * Math.PI * frame) / frames));
    const luma = Buffer.alloc(width * height);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        luma[y * width + x] = texture[(((y >> 1) + shift) & 255) * 256 + (((x >> 1) + frame * 2 + (y >> 6) * shift) & 255)];
      }
    }
    await handle.write("FRAME\n");
    await handle.write(luma);
    await handle.write(Buffer.alloc((width * height) / 2, 128));
  }
  await handle.close();
  return file;
}

/** What this client's encoder is doing, and what (if anything) holds it back. */
export async function readSentVideo(page) {
  const frame = page.frames().find((item) => item.url().startsWith(`https://${VIDEO_DOMAIN}/`));
  return frame.evaluate(async () => {
    const layers = [];
    for (const peer of window.livePeers || []) {
      if (peer.connectionState !== "connected") continue;
      for (const stat of (await peer.getStats()).values()) {
        if (stat.type === "media-source" && stat.kind === "audio") {
          layers.push({ microphoneLevel: Number((stat.audioLevel || 0).toFixed(3)) });
        }
        if (stat.type !== "outbound-rtp" || stat.kind !== "video" || !stat.framesEncoded) continue;
        layers.push({
          height: stat.frameHeight,
          fps: stat.framesPerSecond,
          encoder: stat.encoderImplementation,
          msPerFrame: Math.round((1000 * stat.totalEncodeTime) / stat.framesEncoded),
          limited: Object.fromEntries(Object.entries(stat.qualityLimitationDurations || {}).map(([reason, time]) => [reason, Math.round(time)])),
        });
      }
    }
    return layers;
  });
}

/**
 * Limits this page's video call (an iframe in its own process), including its
 * WebRTC traffic. Chrome only limits WebRTC sockets opened while a limit is
 * already in place, so call prepareCallLimit before the call connects.
 */
export async function limitCallNetwork(page, { uploadKbps, downloadKbps = 4000, latencyMs = 40, lossPercent = 0 }) {
  const frame = page.frames().find((item) => item.url().startsWith(`https://${VIDEO_DOMAIN}/`));
  if (!frame) throw new Error("The video call is not open");
  const conditions = {
    offline: false,
    latency: latencyMs,
    uploadThroughput: uploadKbps * 125,
    downloadThroughput: downloadKbps * 125,
    packetLoss: lossPercent,
    // About 2 s of full packets at 150 kbps, like a busy home router.
    packetQueueLength: 30,
    packetReordering: false,
  };
  await frame.client.send("Network.enable");
  await frame.client.send("Network.emulateNetworkConditions", conditions);
}

/** Puts a very high limit on the call as soon as it appears; see limitCallNetwork. */
export async function prepareCallLimit(page) {
  await page.waitForFrame((frame) => frame.url().startsWith(`https://${VIDEO_DOMAIN}/`), { timeout: 20_000 });
  await limitCallNetwork(page, { uploadKbps: 1_000_000, downloadKbps: 1_000_000, latencyMs: 0 });
}

/** Totals for what this client receives, for measuring a period by difference. */
export async function readReceivedQuality(page) {
  const frame = page.frames().find((item) => item.url().startsWith(`https://${VIDEO_DOMAIN}/`));
  return frame.evaluate(async () => {
    const total = {
      samples: 0, concealed: 0, audioBytes: 0, audioDelay: 0, audioEmitted: 0, audioLost: 0, audioPackets: 0,
      videoBytes: 0, frames: 0, height: 0, freezeSeconds: 0, codecs: [],
    };
    for (const peer of window.livePeers || []) {
      if (peer.connectionState !== "connected") continue;
      const stats = await peer.getStats();
      for (const stat of stats.values()) {
        if (stat.type !== "inbound-rtp") continue;
        const codec = stats.get(stat.codecId)?.mimeType;
        if (codec && stat.packetsReceived) total.codecs.push(codec);
        if (stat.kind === "audio") {
          total.samples += stat.totalSamplesReceived || 0;
          // Gaps filled while someone was silent are not audible.
          total.concealed += (stat.concealedSamples || 0) - (stat.silentConcealedSamples || 0);
          total.audioBytes += stat.bytesReceived || 0;
          total.audioDelay += stat.jitterBufferDelay || 0;
          total.audioEmitted += stat.jitterBufferEmittedCount || 0;
          total.audioLost += stat.packetsLost || 0;
          total.audioPackets += stat.packetsReceived || 0;
        } else {
          total.videoBytes += stat.bytesReceived || 0;
          total.frames += stat.framesDecoded || 0;
          total.height = Math.max(total.height, stat.frameHeight || 0);
          total.freezeSeconds += stat.totalFreezesDuration || 0;
        }
      }
    }
    return total;
  });
}

/** Opens the classroom for one role, with real video and a recorded event log. */
export async function openClassroom(browser, {
  origin, harness, role, room, sign, p2p = true, relayOnly = false, viewport,
  // Lifetime of the first call's token; a rebuilt call gets a normal one, as
  // it would from the backend.
  firstTokenTtlSeconds,
  // Extra Jitsi settings, for comparing candidates before adopting them.
  jitsiConfig = {},
  // Chrome's fake microphone is completely silent between beeps. Real ones
  // never are, and the video server does not forward pure silence, which then
  // counts as missing sound. This sends constantly changing sound instead.
  steadySound = false,
  // Tells several learners apart.
  userId = role === "teacher" ? 1 : 2,
  // As if an earlier page had already downloaded the call's large files.
  filesReady = false, group = false, preparedPage,
}) {
  const page = preparedPage || await browser.newPage();
  // Test the candidate monitor inside synthetic browsers only, before a
  // server rollout. Trust this harness's exact ephemeral loopback origin.
  if (process.env.CLASSROOM_MEDIA_MONITOR) {
    const { installMediaMonitor } = await import(path.resolve(process.env.CLASSROOM_MEDIA_MONITOR, "mediaMonitor.mjs"));
    const { createMediaSampler } = await import(path.resolve(process.env.CLASSROOM_MEDIA_MONITOR, "mediaHealth.mjs"));
    const installer = installMediaMonitor.toString().replace("'https://speexify.com'", JSON.stringify(origin));
    await page.evaluateOnNewDocument(
      'if (location.host === ' + JSON.stringify(VIDEO_DOMAIN) + ') (' + installer + ')(' + createMediaSampler.toString() + ');'
    );
    await page.evaluateOnNewDocument(domain => {
      if (window !== window.top) return;
      window.qualitySamples = [];
      window.addEventListener("message", e => {
        if (e.origin === "https://" + domain && e.data?.type === "speexify-media") window.qualitySamples.push(e.data);
      });
    }, VIDEO_DOMAIN);
  }
  await page.setViewport(viewport || { width: 1280, height: 800 });
  await page.evaluateOnNewDocument(({ relayOnly, steadySound }) => {
    if (steadySound && navigator.mediaDevices) {
      const devices = navigator.mediaDevices;
      const original = devices.getUserMedia.bind(devices);
      let sound = null;
      const makeSound = () => {
        const context = new AudioContext();
        const output = context.createMediaStreamDestination();
        const voice = context.createOscillator();
        voice.type = "sawtooth";
        voice.frequency.value = 150;
        const glide = context.createOscillator();
        glide.frequency.value = 0.7;
        const glideDepth = context.createGain();
        glideDepth.gain.value = 45;
        glide.connect(glideDepth).connect(voice.frequency);
        const syllables = context.createOscillator();
        syllables.frequency.value = 4;
        const syllableDepth = context.createGain();
        syllableDepth.gain.value = 0.08;
        const level = context.createGain();
        level.gain.value = 0.14;
        syllables.connect(syllableDepth).connect(level.gain);
        voice.connect(level).connect(output);
        for (const node of [voice, glide, syllables]) node.start();
        void context.resume();
        return output.stream.getAudioTracks()[0];
      };
      devices.getUserMedia = async (constraints) => {
        const stream = await original(constraints);
        for (const track of stream.getAudioTracks()) {
          stream.removeTrack(track);
          track.stop();
          sound ||= makeSound();
          stream.addTrack(sound.clone());
        }
        return stream;
      };
    }
    const Original = window.RTCPeerConnection;
    window.livePeers = [];
    window.RTCPeerConnection = class extends Original {
      constructor(config, ...args) {
        super(relayOnly ? { ...config, iceTransportPolicy: "relay" } : config, ...args);
        window.livePeers.push(this);
      }
    };
  }, { relayOnly, steadySound });
  await page.goto(`${origin}/?role=${role}&user=${userId}`);
  await page.addScriptTag({ url: `https://${VIDEO_DOMAIN}/external_api.js` });
  if (filesReady) {
    // This page is not on speexify.com, and browsers keep each site's files
    // apart. Loading them in a video-server frame puts them where the call,
    // also a video-server frame in this page, will look.
    await page.evaluate((src) => {
      const frame = document.createElement("iframe");
      frame.id = "files-ready";
      frame.src = src;
      document.body.appendChild(frame);
    }, `https://${VIDEO_DOMAIN}/static/close.html`);
    const frame = await page.waitForFrame((item) => item.url().includes("/static/close.html"), { timeout: 30_000 });
    const urls = findVideoAssets(await (await fetch(`https://${VIDEO_DOMAIN}/`)).text(), VIDEO_DOMAIN);
    if (!urls.length) throw new Error("The video call's files were not found");
    await frame.evaluate((list) => Promise.all(list.map((url) => fetch(url, { mode: "no-cors", credentials: "include" }).then((file) => file.blob()))), urls);
    await page.evaluate(() => document.getElementById("files-ready").remove());
  }
  const identity = { room, name: `Synthetic ${role}${userId > 2 ? ` ${userId}` : ""}`, moderator: role === "teacher", userId };
  await page.evaluate(({ room, jwt, p2p, jitsiConfig }) => {
    const ActualAPI = window.JitsiMeetExternalAPI;
    window.liveEvents = [];
    window.testUserId = jwt.userId;
    window.LiveJitsiAPI = class extends ActualAPI {
      constructor(domain, options) {
        super(domain, {
          ...options,
          roomName: room,
          jwt: window.calls.length ? jwt.later : jwt.first,
          configOverwrite: { ...options.configOverwrite, ...jitsiConfig, ...(p2p ? {} : { p2p: { enabled: false } }) },
        });
        window.calls.push(this);
        window.liveEvents.push({ name: "callCreated", at: Date.now() });
        for (const name of [
          "videoConferenceJoined", "videoConferenceLeft", "participantJoined", "participantLeft",
          "participantKickedOut", "dataChannelOpened", "dataChannelClosed", "p2pStatusChanged",
          "peerConnectionFailure", "suspendDetected", "errorOccurred", "readyToClose",
          "audioMuteStatusChanged", "videoMuteStatusChanged", "cameraError", "micError",
        ]) {
          this.addListener(name, (event) => window.liveEvents.push({ name, at: Date.now(), event }));
        }
      }
    };
  }, {
    room,
    p2p,
    jitsiConfig,
    jwt: {
      first: sign({ ...identity, ttlSeconds: firstTokenTtlSeconds }),
      later: sign(identity),
      userId: String(userId),
    },
  });
  if (group) await page.evaluate(() => { window.testSessionExtra = { type: "GROUP" }; });
  await page.addStyleTag({ content: harness.css });
  await page.addScriptTag({ content: harness.script });
  return page;
}

/** What this client is receiving now, summed over its peer connections. */
export async function readInboundMedia(page) {
  for (const frame of page.frames()) {
    if (!frame.url().startsWith(`https://${VIDEO_DOMAIN}/`)) continue;
    const media = await frame.evaluate(async () => {
      const total = { frames: 0, audioBytes: 0, videoHeight: 0, relay: false, peers: 0 };
      for (const peer of window.livePeers || []) {
        if (peer.connectionState === "closed") continue;
        total.peers += 1;
        const stats = await peer.getStats();
        for (const stat of stats.values()) {
          if (stat.type === "inbound-rtp" && stat.kind === "video") {
            total.frames += stat.framesDecoded || 0;
            total.videoHeight = Math.max(total.videoHeight, stat.frameHeight || 0);
          }
          if (stat.type === "inbound-rtp" && stat.kind === "audio") total.audioBytes += stat.bytesReceived || 0;
          if (stat.type === "candidate-pair" && stat.nominated && stats.get(stat.localCandidateId)?.candidateType === "relay") total.relay = true;
        }
      }
      return total;
    }).catch(() => null);
    if (media) return media;
  }
  return null;
}

/**
 * Where a join spent its time, in ms after the call was created: loading the
 * video page, signing in, entering the room, and opening a media path. Also
 * lists requests that took over 3 s. Missing steps were never reached.
 */
export async function readJoinSteps(page) {
  const steps = await page.evaluate(() => {
    const at = (name) => window.liveEvents.find((event) => event.name === name)?.at;
    const created = at("callCreated");
    const since = (name) => (at(name) ? at(name) - created : null);
    return {
      created,
      joinedRoom: since("videoConferenceJoined"),
      sawOther: since("participantJoined"),
      mediaPath: since("dataChannelOpened"),
      errors: window.liveEvents.filter((event) => event.name === "errorOccurred").map((event) => event.event?.error?.name || "unknown"),
    };
  }).catch(() => ({ created: null }));
  const frame = page.frames().find((item) => item.url().startsWith(`https://${VIDEO_DOMAIN}/`));
  if (!frame) return { ...steps, page: "the video page never opened" };
  const answer = frame.evaluate((created) => {
    const offset = performance.timeOrigin - created;
    const [navigation] = performance.getEntriesByType("navigation");
    const connection = window.APP?.store?.getState?.()["features/base/connection"];
    return {
      pageFirstByte: Math.round(offset + navigation.responseStart),
      pageReady: navigation.loadEventEnd ? Math.round(offset + navigation.loadEventEnd) : null,
      state: document.readyState,
      signedIn: Boolean(connection?.connection),
      signingIn: Boolean(connection?.connecting),
      slowRequests: performance.getEntriesByType("resource")
        .filter((entry) => entry.duration > 3000)
        .map((entry) => `${entry.name.split("?")[0].split("/").pop()} ${Math.round(entry.duration)} ms`)
        .slice(0, 5),
    };
  }, steps.created);
  return {
    ...steps,
    ...await Promise.race([
      answer.catch((error) => ({ page: error.message.slice(0, 80) })),
      new Promise((resolve) => setTimeout(() => resolve({ page: "the video page did not respond" }), 5000)),
    ]),
  };
}

/** How many other people this client is receiving moving video and sound from. */
export async function countLivePeople(page, sampleMs = 3000) {
  const frame = page.frames().find((item) => item.url().startsWith(`https://${VIDEO_DOMAIN}/`));
  return frame.evaluate(async (ms) => {
    const read = async () => {
      const streams = new Map();
      for (const [index, peer] of (window.livePeers || []).entries()) {
        if (peer.connectionState !== "connected") continue;
        for (const stat of (await peer.getStats()).values()) {
          if (stat.type !== "inbound-rtp") continue;
          streams.set(`${index}:${stat.id}`, { kind: stat.kind, value: stat.kind === "video" ? stat.framesDecoded : stat.bytesReceived });
        }
      }
      return streams;
    };
    const before = await read();
    await new Promise((resolve) => setTimeout(resolve, ms));
    const moving = { video: 0, audio: 0 };
    for (const [id, { kind, value }] of await read()) if (value > (before.get(id)?.value || 0)) moving[kind] += 1;
    return moving;
  }, sampleMs);
}

/**
 * Resolves with the ms from `since` to the start of a *sustained* run of
 * received audio and decoded video, or null. A single advance is not enough:
 * packets buffered during an outage arrive in one burst when it ends.
 */
export async function waitForFlowingMedia(page, { since = Date.now(), timeoutMs = 45_000, sustainMs = 2_000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  const maxGapMs = 1_500;
  let previous = null;
  let runStart = null;
  let videoAt = 0;
  let audioAt = 0;
  while (Date.now() < deadline) {
    const current = await readInboundMedia(page);
    const now = Date.now();
    if (current && previous) {
      if (current.frames > previous.frames) videoAt = now;
      if (current.audioBytes > previous.audioBytes) audioAt = now;
    }
    previous = current || previous;
    const flowing = videoAt && audioAt && now - videoAt < maxGapMs && now - audioAt < maxGapMs;
    if (!flowing) runStart = null;
    else if (runStart === null) runStart = now;
    else if (now - runStart >= sustainMs) return runStart - since;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return null;
}

/**
 * The browser's network service carries all of its traffic, including WebRTC
 * UDP. Suspending that process is a complete outage for this one browser,
 * which DevTools' "offline" mode is not (it leaves WebRTC running).
 */
export function networkServicePid(browser) {
  const parent = browser.process()?.pid;
  const table = execFileSync("ps", ["-axo", "pid=,ppid=,command="], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  for (const line of table.split("\n")) {
    const match = line.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/);
    if (match && Number(match[2]) === parent && match[3].includes("network.mojom.NetworkService")) return Number(match[1]);
  }
  throw new Error("Could not find the browser's network process");
}

export async function closeClassroom(browser) {
  if (!browser) return;
  const within = (promise, ms) => Promise.race([
    promise.then(() => true, () => false),
    new Promise((resolve) => setTimeout(() => resolve(false), ms)),
  ]);
  // Leave the call first so no synthetic participant stays behind.
  await within((async () => {
    for (const page of await browser.pages()) {
      await page.evaluate(() => window.calls?.forEach((call) => {
        try { call.executeCommand("hangup"); } catch { /* already gone */ }
      }));
    }
  })(), 3000);
  await new Promise((resolve) => setTimeout(resolve, 800));
  // A browser whose network process was suspended can take minutes to close.
  // Its helpers share its process group; kill them too, not just the parent.
  if (await within(browser.close(), 5000)) return;
  const pid = browser.process()?.pid;
  try {
    if (pid) process.kill(-pid, "SIGKILL");
  } catch {
    browser.process()?.kill("SIGKILL");
  }
}

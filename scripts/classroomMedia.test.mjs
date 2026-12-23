import { test } from "node:test";
import assert from "node:assert/strict";
import { watchClassroomMedia } from "../lib/classroomMedia.mjs";
import { buildJitsiConfigOverwrite, fetchClassroomVideoAccess } from "../lib/jitsiConfig.js";

test("web media samples are restricted to the right iframe and do not toggle devices", () => {
  const commands = [], sent = [], listeners = {}, reports = [];
  const source = { postMessage: (message, origin) => sent.push({ message, origin }) };
  const jitsi = { getIFrame: () => ({ contentWindow: source }), executeCommand: (...args) => commands.push(args) };
  const env = { addEventListener: (name, fn) => { listeners[name] = fn; }, removeEventListener: name => { delete listeners[name]; },
    setTimeout: () => 1, clearTimeout() {} };
  const stop = watchClassroomMedia({ jitsi, env, domain: "meet.example", started: Date.now(), onQuality() {},
    report: (name, data) => reports.push({ name, data }) });
  assert.equal(sent[0].origin, "https://meet.example");
  const event = { source, origin: "https://meet.example", data: { type: "speexify-media", audio: true, video: true,
    address: "secret", height: 0, route: "bridge", participants: 2, freezeMs: 200 } };
  listeners.message({ ...event, source: {} });
  listeners.message({ ...event, origin: "https://attacker.invalid" });
  assert.deepEqual(reports, []);
  listeners.message(event);
  assert.deepEqual(commands, [["setVideoQuality", 180]]);
  assert.deepEqual(reports.map(r => r.name), ["first_audio", "first_video", "media_sample"]);
  assert.ok(!JSON.stringify(reports).includes("secret"));
  stop();
  assert.deepEqual(listeners, {});
});

test("one-to-one stays sharp, small group tiles use lower layers and server routing is honored", async () => {
  assert.equal(buildJitsiConfigOverwrite().videoQuality.minHeightForQualityLvl[240], "high");
  const group = buildJitsiConfigOverwrite({ isGroup: true });
  assert.equal(group.videoQuality.minHeightForQualityLvl[400], "high");
  const pass = await fetchClassroomVideoAccess({ get: async () => ({ data: { useBridge: true } }) }, 3);
  assert.equal(buildJitsiConfigOverwrite(pass).p2p.enabled, false);
});

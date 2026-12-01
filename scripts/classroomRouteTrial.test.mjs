import test from "node:test";
import assert from "node:assert/strict";
import { isBridgeTrialLesson, readBridgeTrialPercent } from "../lib/classroomRouteTrial.mjs";
import { buildJitsiOptions } from "../lib/jitsiConfig.js";

test("the trial is off unless a valid share is set", () => {
  for (const value of [undefined, "", " ", "0", "-5", "half", "NaN"]) assert.equal(readBridgeTrialPercent(value), 0);
  assert.equal(readBridgeTrialPercent("25"), 25);
  assert.equal(readBridgeTrialPercent("400"), 100);
  assert.equal(Array.from({ length: 500 }, (_, id) => isBridgeTrialLesson(id, 0)).some(Boolean), false);
});

test("a lesson always gets the same answer, in about the chosen share of lessons", () => {
  for (const id of [1, "94", 12345]) assert.equal(isBridgeTrialLesson(id, 50), isBridgeTrialLesson(String(id), 50));
  for (const percent of [10, 50]) {
    const share = Array.from({ length: 4000 }, (_, id) => isBridgeTrialLesson(id + 1000, percent)).filter(Boolean).length / 40;
    assert.ok(Math.abs(share - percent) < 4, `${percent}% gave ${share}%`);
  }
  assert.equal(Array.from({ length: 500 }, (_, id) => isBridgeTrialLesson(id, 100)).every(Boolean), true);
});

test("calls outside the trial keep the video server's own settings", () => {
  const build = (useBridge) => buildJitsiOptions({ roomId: 1, parentNode: null, useBridge }).configOverwrite;
  assert.equal("p2p" in build(false), false);
  assert.equal("p2p" in build(undefined), false);
  assert.deepEqual(build(true).p2p, { enabled: false });
});

import test from "node:test";
import assert from "node:assert/strict";
import { readSlowConnectionMode, saveSlowConnectionMode } from "../lib/classroomSlowConnection.mjs";
import { buildJitsiOptions } from "../lib/jitsiConfig.js";

function memoryStorage() {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}
const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };

test("without a choice, it follows what the browser reports", () => {
  const read = (connection) => readSlowConnectionMode({ storage: memoryStorage(), connection });
  for (const effectiveType of ["slow-2g", "2g", "3g"]) assert.equal(read({ effectiveType }), true);
  assert.equal(read({ effectiveType: "4g", saveData: true }), true);
  assert.equal(read({ effectiveType: "4g" }), false);
  assert.equal(read(undefined), false, "Safari and Firefox report nothing");
});

test("the person's own choice always wins, both ways", () => {
  const storage = memoryStorage();
  assert.equal(saveSlowConnectionMode(false, { storage }), true);
  assert.equal(readSlowConnectionMode({ storage, connection: { effectiveType: "2g" } }), false);
  saveSlowConnectionMode(true, { storage });
  assert.equal(readSlowConnectionMode({ storage, connection: { effectiveType: "4g" } }), true);
});

test("blocked storage never breaks a call", () => {
  assert.equal(saveSlowConnectionMode(true, { storage: broken }), false);
  assert.equal(readSlowConnectionMode({ storage: broken, connection: { effectiveType: "3g" } }), true);
});

test("the mode limits every video format, and normal calls are unchanged", () => {
  const build = (slowConnection) => buildJitsiOptions({ roomId: 1, parentNode: null, slowConnection }).configOverwrite.videoQuality;
  const normal = build(false);
  assert.deepEqual(Object.keys(normal), ["minHeightForQualityLvl"]);
  const slow = build(true);
  assert.deepEqual(slow.minHeightForQualityLvl, normal.minHeightForQualityLvl);
  for (const codec of ["av1", "vp9", "vp8", "h264"]) assert.equal(slow[codec].maxBitratesVideo.high, 500_000);
});

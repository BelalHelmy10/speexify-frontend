import assert from "node:assert/strict";
import test from "node:test";
import { buildJitsiConfigOverwrite } from "../lib/jitsiConfig.js";

// Typing while the video had focus fired Jitsi's one-letter shortcuts: the
// learner's tile vanished from the teacher's screen, her camera went off.
test("Jitsi keyboard shortcuts are off for teachers and learners", () => {
  assert.equal(buildJitsiConfigOverwrite({ isTeacher: true }).disableShortcuts, true);
  assert.equal(buildJitsiConfigOverwrite({ isTeacher: false }).disableShortcuts, true);
  assert.equal(buildJitsiConfigOverwrite({ isTeacher: true, slowConnection: true, useBridge: true }).disableShortcuts, true);
});

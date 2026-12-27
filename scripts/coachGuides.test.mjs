import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isCoachGuide, withoutCoachGuides } from "../lib/coachGuides.mjs";

test("a file tagged coach-guide is a coach guide, in any course", () => {
  assert.ok(isCoachGuide({ tags: ["ascend", "coach-guide"] }));
  assert.ok(isCoachGuide({ tags: [" Coach-Guide "] }));
  assert.ok(!isCoachGuide({ tags: ["homework"] }));
  assert.ok(!isCoachGuide({ tags: null }));
  assert.ok(!isCoachGuide({}));
});

test("learners get every file except the coach guides", () => {
  const resources = [{ _id: "lesson", tags: null }, { _id: "guide", tags: ["coach-guide"] }];
  const tracks = [{ _id: "any", levels: [{ subLevels: [{ units: [{ resources }] }] }] }, { _id: "empty", levels: null }];
  const filtered = withoutCoachGuides(tracks);
  assert.deepEqual(filtered[0].levels[0].subLevels[0].units[0].resources.map((r) => r._id), ["lesson"]);
  assert.equal(resources.length, 2, "the shared library is not changed");
});

test("the classroom never asks for coach guides, and keeps files without tags", () => {
  const source = readFileSync(new URL("../app/classroom/[sessionId]/ClassroomPageContent.jsx", import.meta.url), "utf8");
  assert.ok(source.includes('!("coach-guide" in coalesce(tags, []))'));
});

import test from "node:test";
import assert from "node:assert/strict";
import { withCoachLessons } from "../lib/coachLessons.mjs";
import { buildLibrary, lookUp, searchLibrary } from "../lib/materialsLibrary.mjs";
import { channelName, clampSlide, clock, keyStep } from "../lib/presentLesson.mjs";

const cms = [{ _id: "t", name: "Speexify Ascend", code: "speexify-ascend", levels: [{ name: "A1", subLevels: [{ _id: "s", title: "A1.1", units: [{ _id: "u", title: "Unit 1 · Hello", resources: [{ _id: "r", title: "Slides", kind: "slides" }] }] }] }] }, { _id: "m", name: "Something else", levels: [{ name: "B1", subLevels: [{ _id: "s2", title: "B1", units: [{ _id: "u2", title: "Old", resources: [{ _id: "r2", title: "File" }] }] }] }] }];
const lesson = (id, over = {}) => ({ id, title: "Nurse interview: Unit 3 mistakes", group: "Job interviews", level: "B1", sharing: "private", mine: true, about: "Tell a true story.", slideCount: 11, ...over });

test("lessons join the library as their own series", () => {
  for (const nothing of [[], null]) {
    const library = buildLibrary(withCoachLessons(cms, nothing, { title: "No lessons here yet", about: "Press Save to Resources." }));
    assert.ok(library.series.some((s) => s.name === "Made by coaches"), "the series is always there");
    const { unit } = lookUp(library, library.places["coaches:none:make"]);
    assert.deepEqual([unit.name, unit.about, unit.coach.empty, unit.files.map((f) => f.label)], ["No lessons here yet", "Press Save to Resources.", true, ["coach_make"]]);
  }
  const library = buildLibrary(withCoachLessons(cms, [lesson("one"), lesson("two", { group: "job interviews", sharing: "shared", mine: false, title: "Hotel front desk" }), lesson("three", { group: "IELTS" })]));
  assert.deepEqual(library.series.map((s) => s.name), ["Speexify Ascend", "Made by coaches", "More books"]);
  assert.deepEqual(library.books.filter((b) => b.series === "coaches").map((b) => [b.name, b.parts[0].units.length]), [["IELTS", 1], ["Job interviews", 2]]);
  const at = lookUp(library, library.places["one:present"]);
  assert.equal(at.unit.name, "Nurse interview: Unit 3 mistakes");
  assert.deepEqual(at.unit.coach, { level: "B1", mine: true, sharing: "private" });
  assert.equal(at.unit.about, "Tell a true story.");
  assert.deepEqual(at.unit.files.map((f) => [f.label, f.resource.lessonId]), [["coach_present", "one"], ["coach_notes", "one"], ["coach_copy", "one"]]);
  assert.equal(lookUp(library, searchLibrary(library, "hotel front")[0]).unit.name, "Hotel front desk");
});

test("presenting: slides, keys and the clock", () => {
  assert.deepEqual([clampSlide(-1, 5), clampSlide(9, 5), clampSlide("x", 5), clampSlide(3, 5)], [0, 4, 0, 3]);
  assert.deepEqual(["ArrowRight", "PageDown", "ArrowLeft", "a"].map(keyStep), [1, 1, -1, 0]);
  assert.deepEqual([clock(0), clock(760.9), clock(3725)], ["0:00", "12:40", "1:02:05"]);
  assert.equal(channelName("abc"), "speexify-lesson-abc");
});

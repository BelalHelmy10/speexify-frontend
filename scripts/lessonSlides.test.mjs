import test from "node:test";
import assert from "node:assert/strict";
import { keepPalette, layoutProblems, noteLines } from "../lib/lessonSlides.mjs";

test("colors stay in Speexify's palette", () => {
  assert.equal(keepPalette("fill:#f25c2e;color:#0d1b2a;background:#e7f3f1"), "fill:#f25c2e;color:#0d1b2a;background:#e7f3f1");
  assert.equal(keepPalette("#8b2be2 #3b82f6 #22c55e"), "#0d1b2a #0d1b2a #0f766e");
  assert.equal(keepPalette("#d79a6f #51606f #fff &#039;"), "#d79a6f #51606f #fff &#039;");
});

const box = (text, left, top, right, bottom, size = 24) => ({ text, left, top, right, bottom, size });

test("words that don't fit are described", () => {
  assert.deepEqual(layoutProblems([box("Fine", 100, 200, 300, 232), box("Also fine", 100, 240, 300, 272)], "tl"), []);
  const found = layoutProblems([box("Too low", 100, 700, 300, 732), box("Tiny", 500, 300, 520, 314, 12), box("One", 600, 400, 800, 432), box("Two", 650, 405, 850, 437), box("Under the logo", 60, 40, 220, 72)], "tl").join("\n");
  for (const part of ["Too low. runs off the slide", "Tiny. is only 12px", "One. overlaps .Two", "where the logo goes"]) assert.match(found, new RegExp(part));
});

test("a coach note is split into its labelled lines", () => {
  assert.deepEqual(noteLines("Do: ask twice\nand wait\nAnswers: 1b, 2a\n"), [{ label: "Do", text: "ask twice and wait" }, { label: "Answers", text: "1b, 2a" }]);
  assert.deepEqual(noteLines("Just a line"), [{ label: "", text: "Just a line" }]);
});

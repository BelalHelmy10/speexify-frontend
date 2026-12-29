import test from "node:test";
import assert from "node:assert/strict";
import { isDark, keepPalette, layoutProblems, noteLines } from "../lib/lessonSlides.mjs";

test("colors stay in Speexify's palette", () => {
  assert.equal(keepPalette("fill:#f25c2e;color:#0d1b2a;background:#e7f3f1"), "fill:#f25c2e;color:#0d1b2a;background:#e7f3f1");
  assert.equal(keepPalette("#8b2be2 #3b82f6 #22c55e"), "#0d1b2a #0d1b2a #0f766e");
  assert.equal(keepPalette("#d79a6f #51606f #fff &#039;"), "#d79a6f #51606f #fff &#039;");
});

const box = (text, left, top, right, bottom, size = 24) => ({ text, left, top, right, bottom, size });

const enough = box(Array(30).fill("word").join(" "), 0, 300, 900, 332);

test("words that don't fit are described", () => {
  assert.deepEqual(layoutProblems([enough, box("Fine", 0, 0, 300, 32)]), []);
  const found = layoutProblems([enough, box("Too low", 100, 540, 300, 572), box("Tiny", 500, 200, 520, 214, 12), box("One", 600, 100, 800, 132), box("Two", 650, 105, 850, 137)]).join("\n");
  for (const part of ["Too low. runs off the stage", "Tiny. is only 12px", "One. overlaps .Two"]) assert.match(found, new RegExp(part));
});

test("the beige page stays visible, and a slide has enough to practice with", () => {
  assert.match(layoutProblems([enough], [{ share: 1, dark: true }])[0], /covers the whole stage/);
  assert.match(layoutProblems([enough], [{ share: 0.5, dark: true }])[0], /dark area covers too much/);
  assert.deepEqual(layoutProblems([enough], [{ share: 0.5, dark: false }, { share: 0.3, dark: true }]), []);
  assert.match(layoutProblems([box("Tell me about yourself", 0, 0, 300, 32)])[0], /only 4 words/);
  assert.deepEqual(layoutProblems([box("Tell me about yourself", 0, 0, 300, 32)], [], { first: true }), []);
  assert.deepEqual([isDark("rgb(13, 27, 42)"), isDark("rgb(255, 255, 255)"), isDark("rgba(0, 0, 0, 0)"), isDark("none")], [true, false, null, null]);
});

test("a coach note is split into its labelled lines", () => {
  assert.deepEqual(noteLines("Do: ask twice\nand wait\nAnswers: 1b, 2a\n"), [{ label: "Do", text: "ask twice and wait" }, { label: "Answers", text: "1b, 2a" }]);
  assert.deepEqual(noteLines("Just a line"), [{ label: "", text: "Just a line" }]);
});

import test from "node:test";
import assert from "node:assert/strict";
import { ART_NAMES, PEOPLE, drawing, person } from "../lib/lessonArt.mjs";
import { LAYOUTS, lookPage } from "../lib/lessonLook.mjs";

// Just enough of a page's elements to read a slide without a browser.
const text = (data) => ({ nodeType: 3, data });
const el = (localName, attrs = {}, ...inside) => {
  const childNodes = inside.map((x) => (typeof x === "string" ? text(x) : x));
  return { nodeType: 1, localName, childNodes, children: childNodes.filter((c) => c.nodeType === 1), getAttribute: (n) => attrs[n] ?? null, textContent: childNodes.map((c) => c.data ?? c.textContent).join("") };
};
const at = (n, total = 11) => ({ n, total, title: "Nurse interview", level: "B1", minutes: 45, stages: ["Warm up", "Build it", "Use it", "The real thing"] });
const draw = (slide, ...blocks) => lookPage(slide, () => el("body", {}, ...blocks));
const cards = () => el("cards", {}, el("card", { art: "clock" }, "When?"), el("card", { art: "keys" }, "<img src=x onerror=alert(1)> What?"));
const rounds = el("rounds", {}, el("round", {}, "Read"), el("round", {}, "Faster"));

test("the page around a slide is always the same", () => {
  const page = draw({ title: "Two questions", sub: "Quickly", stage: 2, at: at(3) }, cards(), rounds);
  assert.equal(page.color, "teal");
  for (const part of ['aria-label="Speexify"', "Nurse interview · 3 of 11", "Stage 2", "Build it", "<h2>Two questions</h2>", "Quickly", 'stroke-dasharray="27.3 200"', "<b>Round 2</b> Faster"]) assert.ok(page.html.includes(part), part);
  assert.deepEqual([1, 2, 3, 4].map((stage) => draw({ title: "x", stage, at: at(4) }, cards()).color), ["amber", "teal", "peach", "sand"]);
  assert.equal(draw({ title: "x", stage: 4, at: at(11) }, cards()).color, "navy");
});

test("the AI's words are only ever words", () => {
  const { html } = draw({ title: "<b>x</b>", stage: 1, at: at(2) }, cards());
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt; What?") && html.includes("&lt;b&gt;x&lt;/b&gt;"));
  assert.ok(!html.includes("<img"));
  assert.equal(draw({ title: "x", at: at(2) }, el("script", {}, "bad()")).layout, undefined);
});

test("a role-play is a navy card and the things to do", () => {
  const { html } = draw({ title: "x", stage: 4, at: at(10) }, el("role", { art: "meeting" }, el("you", {}, "You want the job."), el("me", {}, "I’m the head nurse."), ...["a", "b", "c", "d"].map((x) => el("do", {}, x))));
  assert.ok(html.includes('class="set"') && html.includes("Do these four things") && html.includes("small surprise"));
});

test("every drawing and person can be drawn", () => {
  assert.equal(ART_NAMES.length, 84);
  for (const name of ART_NAMES) assert.match(drawing(name), /^<svg/, name);
  for (const name of PEOPLE) assert.match(person(name), /^<svg/, name);
  assert.equal(drawing("dragon"), "");
  assert.deepEqual([...LAYOUTS].sort(), ["bars", "cards", "cover", "drill", "fill", "look", "reading", "role", "story", "talk"]);
});

test("a photo takes the drawing's place, with its photographer; only our own copy", () => {
  const look = el("look", { scene: "diner", photo: "hotel reception" }, el("ask", {}, "Where?"));
  const slide = { title: "x", stage: 1, at: at(2) };
  const src = "/api/lesson-maker/cmy93ptqf0001qymamotcejzt/photo/7";
  const { html } = draw({ ...slide, photos: { "hotel reception": { src, by: "Ana <b>" } } }, look);
  assert.ok(html.includes(`<img src="${src}" alt="hotel reception">`) && html.includes("Ana &lt;b&gt;, Pixabay"));
  assert.ok(html.includes('class="drawn" hidden><svg'), "the drawing waits behind it");
  for (const photos of [{}, { "hotel reception": { src: "https://evil.example/x.jpg" } }, { "hotel reception": { src: '/api/lesson-maker/cmy93ptqf0001qymamotcejzt/photo/7"onerror="x' } }]) assert.ok(!draw({ ...slide, photos }, look).html.includes("<img"));
});

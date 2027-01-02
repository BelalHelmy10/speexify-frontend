import assert from "node:assert/strict";
import test from "node:test";
import { buildFix, buildSound, canFix, dropFullStop, isLongSwap, messageSize } from "../lib/feedbackSentences.mjs";

const before = (fix) => fix.parts.map((p) => p.text ?? p.wrong).join("");
const after = (fix) => fix.parts.map((p) => p.text ?? p.right).join("");
const show = (fix) => fix.parts.map((p) => p.text ?? `{${p.wrong}|${p.right}}`).join("");

test("wrong words swap for the right ones inside one sentence", () => {
  const fix = buildFix({ prompt: "He *said* me to wait.", response: "He *told* me to wait.", note: "Tell needs a person." });
  assert.equal(show(fix), "He {said|told} me to wait");
  assert.equal(fix.note, "Tell needs a person.");
  assert.ok(canFix(fix));
});

test("both readings of the line are the two real sentences, with single spaces", () => {
  const pairs = [
    ["I *am agree* with you.", "I *agree* with you."],
    ["I go school every day", "I go to school every day"],
    ["Where I can find gate six?", "Where can I find gate six?"],
    ["I work there since 2021.", "I have worked there since 2021."],
    ["She is doctor", "She is a doctor"],
    ["I like it very", "I like it very much"],
    ["informations", "information"],
    ["The my car is red", "My car is red"],
    ["I have been lived here since three years", "I have lived here for three years"],
  ];
  for (const [prompt, response] of pairs) {
    const fix = buildFix({ prompt, response });
    const clean = (s) => dropFullStop(s.replaceAll("*", "")).toLowerCase();
    assert.equal(before(fix).toLowerCase().replace(/[?]$/, ""), clean(prompt).replace(/[?]$/, ""), prompt);
    assert.equal(after(fix).toLowerCase(), clean(response), response);
  }
});

test("older rows keep their explanation after a bar", () => {
  const fix = buildFix({ prompt: "We finish until Monday", response: "We finish by Monday | By is the latest moment" });
  assert.equal(show(fix), "We finish {until|by} Monday");
  assert.equal(fix.note, "By is the latest moment");
});

test("a comment is never drawn as a correction", () => {
  const arabic = buildFix({ prompt: "I *am agree*", response: "لا نستخدم am مع agree" });
  assert.equal(canFix(arabic), false);
  assert.match(arabic.note, /agree/);
  const link = buildFix({ prompt: "I am agree", response: "https://example.com/rule" });
  assert.equal(canFix(link), false);
  assert.equal(link.link, "https://example.com/rule");
  assert.equal(canFix(buildFix({ prompt: "I am agree", response: "" })), false);
  assert.equal(buildFix({ prompt: "", response: "I agree." }).better, "I agree.");
});

test("an identical pair has nothing to swap", () => {
  assert.equal(canFix(buildFix({ prompt: "I agree.", response: "I agree" })), false);
});

test("a full rewrite is a long swap", () => {
  const fix = buildFix({ prompt: "He don't know nothing about", response: "My manager has never heard of it" });
  assert.ok(fix.parts.some((p) => p.text === undefined && isLongSwap(p)));
});

test("sounds mark the stressed syllable", () => {
  const s = buildSound({ prompt: "assistance", response: "/əˈsɪs.təns/" });
  assert.deepEqual(s.syllables, [
    { text: "ə", stressed: false },
    { text: "sɪs", stressed: true },
    { text: "təns", stressed: false },
  ]);
  assert.equal(buildSound({ prompt: "aisle", response: "/aɪl/ silent s" }).note, "silent s");
  assert.equal(buildSound({ prompt: "aisle", response: "/aɪl/" }).syllables[0].stressed, true);
});

test("a sound can also be a link or a plain note", () => {
  assert.equal(buildSound({ prompt: "word", response: "https://youglish.com/pronounce/word" }).link, "https://youglish.com/pronounce/word");
  const s = buildSound({ prompt: "word", response: "Like bird" });
  assert.deepEqual([s.syllables.length, s.note], [0, "Like bird"]);
});

test("the full stop becomes the dot, other endings stay", () => {
  assert.equal(dropFullStop("I agree. "), "I agree");
  assert.equal(dropFullStop("Wait..."), "Wait...");
  assert.equal(dropFullStop("Really?"), "Really?");
});

test("long messages are set smaller", () => {
  assert.deepEqual([messageSize("Good"), messageSize("a".repeat(200)), messageSize("a".repeat(400))], ["large", "medium", "small"]);
});

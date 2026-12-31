import test from "node:test";
import assert from "node:assert/strict";
import { clock, gapsIn, markTest, numbersOf, scale, wordCount } from "../lib/ieltsTest.mjs";

test("the test is marked as the server marks it", () => {
  const exam = { parts: [{ groups: [{ kind: "form", from: 1, to: 2 }, { kind: "choose_two", from: 3, to: 4 }], answers: [{ n: 1, accept: ["Marlowe"] }, { n: 2, accept: ["1,250", "1250 pounds"] }, { n: 3, accept: ["B"] }, { n: 4, accept: ["D"] }] }] };
  assert.deepEqual(numbersOf(exam.parts[0]), [1, 2, 3, 4]);
  assert.deepEqual(markTest(exam, { q1: " marlowe ", q2: "1250", q3: "d", q4: "D" }), { q1: true, q2: true, q3: true, q4: false });
  assert.deepEqual(Object.values(markTest(exam)), [false, false, false, false]);
});

test("gaps, words, clock and chart scale", () => {
  assert.deepEqual(gapsIn("16 [[2]] Lane"), ["16 ", 2, " Lane"]);
  assert.equal(wordCount("It’s a well-known fact – really."), 5);
  assert.equal(clock(65.2), "1:06");
  assert.equal(clock(-3), "0:00");
  assert.deepEqual(scale([52, 21]), [0, 10, 20, 30, 40, 50, 60]);
  assert.deepEqual(scale([0.4]), [0, 0.2, 0.4, 0.6, 0.8, 1]);
});

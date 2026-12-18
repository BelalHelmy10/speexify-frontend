import assert from "node:assert/strict";
import test from "node:test";
import {
  durationParts,
  findLevel,
  levelWeeks,
  lowestInstalment,
  quoteProgram,
} from "../lib/programs.mjs";

test("a one-on-one program costs the same at every pace", () => {
  const light = quoteProgram({ levelId: "elementary", paceId: "light" });
  const standard = quoteProgram({ levelId: "elementary", paceId: "standard" });
  const fast = quoteProgram({ levelId: "elementary", paceId: "fast" });

  assert.deepEqual(
    [light.instalment, standard.instalment, fast.instalment],
    [980, 1960, 2940],
  );
  assert.deepEqual([light.instalments, standard.instalments, fast.instalments], [6, 3, 2]);
  for (const quote of [light, standard, fast]) {
    assert.equal(quote.sessions, 24);
    assert.equal(quote.monthlyTotal, 5880);
    assert.equal(quote.atOnce, 5280);
    assert.equal(quote.saving, 600);
  }
});

test("a group program follows the chosen pace and costs less", () => {
  const standard = quoteProgram({ levelId: "beginner", formatId: "group", paceId: "standard" });
  assert.equal(standard.minutes, 90);
  assert.equal(standard.instalment, 1400);
  assert.equal(standard.atOnce, 3780);

  const fast = quoteProgram({ levelId: "beginner", formatId: "group", paceId: "fast" });
  assert.equal(fast.perWeek, 3);
  assert.deepEqual([fast.instalments, fast.instalment, fast.sessionsPerInstalment], [2, 2100, 12]);
});

test("Starter is half a program, and every program can be paid in instalments", () => {
  const standard = quoteProgram({ levelId: "starter", paceId: "standard" });
  assert.equal(standard.sessions, 12);
  assert.equal(standard.instalments, 2);
  assert.equal(standard.instalment, 1470);
  assert.equal(standard.atOnce, 2640);

  // 4 weeks long, but still 2 instalments rather than one payment.
  const fast = quoteProgram({ levelId: "starter", paceId: "fast" });
  assert.deepEqual([fast.weeks, fast.instalments, fast.instalment], [4, 2, 1470]);
});

test("each instalment covers a clear number of sessions", () => {
  const counts = ["light", "standard", "fast"].map(
    (paceId) => quoteProgram({ levelId: "elementary", paceId }).sessionsPerInstalment,
  );
  assert.deepEqual(counts, [4, 8, 12]);
});

test("every price keeps teacher pay covered with the agreed margin", () => {
  for (const levelId of ["starter", "beginner", "intermediate"]) {
    for (const paceId of ["light", "standard", "fast"]) {
      const quote = quoteProgram({ levelId, paceId });
      assert.ok(quote.atOnce / quote.sessions >= 210, `${levelId} ${paceId} at once`);
      assert.ok(quote.monthlyTotal / quote.sessions >= 210, `${levelId} ${paceId} monthly`);
    }
  }
});

test("every level, Starter included, can be taken in a group", () => {
  const quote = quoteProgram({ levelId: "starter", formatId: "group", paceId: "light" });
  assert.deepEqual([quote.sessions, quote.instalments, quote.instalment], [12, 3, 700]);
});

test("the cheapest monthly instalment is a group at 1 session a week", () => {
  assert.equal(lowestInstalment(), 700);
});

test("level lengths read as weeks, months or a year", () => {
  assert.deepEqual(durationParts(levelWeeks(findLevel("starter"))), { unit: "weeks", count: 6 });
  assert.deepEqual(durationParts(levelWeeks(findLevel("elementary"))), { unit: "months", count: 6 });
  assert.deepEqual(durationParts(levelWeeks(findLevel("upper"))), { unit: "year", count: 1 });
  assert.deepEqual(durationParts(12), { unit: "months", count: 3 });
});

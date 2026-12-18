import assert from "node:assert/strict";
import test from "node:test";
import {
  durationParts,
  findLevel,
  formatAvailable,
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

test("a group program runs at 2 a week whatever pace was picked", () => {
  const quote = quoteProgram({ levelId: "beginner", formatId: "group", paceId: "fast" });
  assert.equal(quote.perWeek, 2);
  assert.equal(quote.minutes, 90);
  assert.equal(quote.instalment, 1400);
  assert.equal(quote.atOnce, 3780);
});

test("Starter is half a program, and a 4-week Starter is paid at once only", () => {
  const standard = quoteProgram({ levelId: "starter", paceId: "standard" });
  assert.equal(standard.sessions, 12);
  assert.equal(standard.instalments, 2);
  assert.equal(standard.instalment, 1470);
  assert.equal(standard.atOnce, 2640);

  const fast = quoteProgram({ levelId: "starter", paceId: "fast" });
  assert.equal(fast.monthlyAvailable, false);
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

test("Starter has no groups", () => {
  assert.equal(formatAvailable(findLevel("starter"), "group"), false);
  assert.equal(formatAvailable(findLevel("advanced"), "group"), true);
  assert.equal(formatAvailable(null, "group"), true);
});

test("the cheapest monthly instalment is the light one-on-one plan", () => {
  assert.equal(lowestInstalment(), 980);
});

test("level lengths read as weeks, months or a year", () => {
  assert.deepEqual(durationParts(levelWeeks(findLevel("starter"))), { unit: "weeks", count: 6 });
  assert.deepEqual(durationParts(levelWeeks(findLevel("elementary"))), { unit: "months", count: 6 });
  assert.deepEqual(durationParts(levelWeeks(findLevel("upper"))), { unit: "year", count: 1 });
  assert.deepEqual(durationParts(12), { unit: "months", count: 3 });
});

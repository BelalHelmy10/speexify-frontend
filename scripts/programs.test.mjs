import assert from "node:assert/strict";
import test from "node:test";
import {
  PAYMENT_OPTIONS,
  STAGES,
  durationParts,
  findLevel,
  levelWeeks,
  lowestMonthly,
  quoteStage,
  stagesOf,
} from "../lib/programs.mjs";

test("every level splits into its stages, A0 to C1.2", () => {
  assert.deepEqual(
    STAGES.map((stage) => stage.id),
    ["A0", "A1.1", "A1.2", "A2.1", "A2.2", "B1.1", "B1.2", "B2.1", "B2.2", "C1.1", "C1.2"],
  );
  assert.deepEqual(
    stagesOf("beginner").map((stage) => [stage.id, stage.number, stage.sessions]),
    [
      ["A1.1", 1, 24],
      ["A1.2", 2, 24],
    ],
  );
  assert.equal(stagesOf("intermediate")[0].sessions, 48);
  assert.equal(stagesOf("starter")[0].sessions, 12);
});

test("splitting a stage never changes its price, it only divides it", () => {
  const quotes = PAYMENT_OPTIONS.map((payments) => quoteStage({ stageId: "A2.1", payments }));
  assert.deepEqual(
    quotes.map((quote) => quote.perPayment),
    [5280, 2640, 1760, 1320, 1056, 880],
  );
  for (const quote of quotes) assert.equal(quote.total, 5280);
});

test("pace changes how long a stage takes, not its price", () => {
  const weeks = ["light", "standard", "fast"].map((paceId) => quoteStage({ stageId: "B1.1", paceId }).weeks);
  assert.deepEqual(weeks, [48, 24, 16]);
  assert.equal(quoteStage({ stageId: "B1.1", paceId: "fast" }).total, 48 * 220);
});

test("groups cost less, at every stage, Starter included", () => {
  const group = quoteStage({ stageId: "A1.1", formatId: "group", payments: 3 });
  assert.deepEqual([group.minutes, group.perPayment, group.total], [90, 1260, 3780]);

  const starter = quoteStage({ stageId: "A0", formatId: "group", payments: 6 });
  assert.deepEqual([starter.sessions, starter.perPayment], [12, 315]);
});

test("every price keeps teacher pay covered with the agreed margin", () => {
  for (const stage of STAGES) {
    const quote = quoteStage({ stageId: stage.id });
    assert.ok(quote.total / quote.sessions >= 210, stage.id);
  }
});

test("an unknown number of payments falls back to 3", () => {
  assert.equal(quoteStage({ stageId: "A1.1", payments: 9 }).payments, 3);
});

test("the cheapest monthly payment is a group stage over 6 payments", () => {
  assert.equal(lowestMonthly(), 630);
});

test("level lengths read as weeks, months or a year", () => {
  assert.deepEqual(durationParts(levelWeeks(findLevel("starter"))), { unit: "weeks", count: 6 });
  assert.deepEqual(durationParts(levelWeeks(findLevel("elementary"))), { unit: "months", count: 6 });
  assert.deepEqual(durationParts(levelWeeks(findLevel("upper"))), { unit: "year", count: 1 });
  assert.deepEqual(durationParts(12), { unit: "months", count: 3 });
});

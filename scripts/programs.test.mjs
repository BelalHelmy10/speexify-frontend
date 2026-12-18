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

test("a one-on-one stage costs the same in total however it's split", () => {
  const split = PAYMENT_OPTIONS.filter((count) => count > 1).map((payments) =>
    quoteStage({ stageId: "A2.1", payments }),
  );
  assert.deepEqual(
    split.map((quote) => quote.perPayment),
    [2940, 1960, 1470, 1176, 980],
  );
  for (const quote of split) assert.equal(quote.total, 5880);

  const once = quoteStage({ stageId: "A2.1", payments: 1 });
  assert.deepEqual([once.perPayment, once.atOnce, once.saving], [5280, 5280, 600]);
});

test("pace changes how long a stage takes, not its price", () => {
  const weeks = ["light", "standard", "fast"].map((paceId) => quoteStage({ stageId: "B1.1", paceId }).weeks);
  assert.deepEqual(weeks, [48, 24, 16]);
  assert.equal(quoteStage({ stageId: "B1.1", paceId: "fast" }).total, 48 * 245);
});

test("groups cost less, at every stage, Starter included", () => {
  const group = quoteStage({ stageId: "A1.1", formatId: "group", payments: 3 });
  assert.deepEqual([group.minutes, group.perPayment, group.atOnce], [90, 1400, 3780]);

  const starter = quoteStage({ stageId: "A0", formatId: "group", payments: 6 });
  assert.deepEqual([starter.sessions, starter.perPayment], [12, 350]);
});

test("every price keeps teacher pay covered with the agreed margin", () => {
  for (const stage of STAGES) {
    const quote = quoteStage({ stageId: stage.id });
    assert.ok(quote.atOnce / quote.sessions >= 210, `${stage.id} at once`);
    assert.ok(quote.total / quote.sessions >= 210, `${stage.id} split`);
  }
});

test("an unknown number of payments falls back to 3", () => {
  assert.equal(quoteStage({ stageId: "A1.1", payments: 9 }).payments, 3);
});

test("the cheapest monthly payment is a group stage over 6 payments", () => {
  assert.equal(lowestMonthly(), 700);
});

test("level lengths read as weeks, months or a year", () => {
  assert.deepEqual(durationParts(levelWeeks(findLevel("starter"))), { unit: "weeks", count: 6 });
  assert.deepEqual(durationParts(levelWeeks(findLevel("elementary"))), { unit: "months", count: 6 });
  assert.deepEqual(durationParts(levelWeeks(findLevel("upper"))), { unit: "year", count: 1 });
  assert.deepEqual(durationParts(12), { unit: "months", count: 3 });
});

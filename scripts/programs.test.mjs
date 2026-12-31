import assert from "node:assert/strict";
import test from "node:test";
import {
  FORMATS,
  PAYMENT_OPTIONS,
  PRICED_COUNTRIES,
  STAGES,
  currencyLabel,
  durationParts,
  findLevel,
  formatAmount,
  levelWeeks,
  lowestPayment,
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
    [5280, 2640, 1760, 1320, 880],
  );
  for (const quote of quotes) assert.equal(quote.total, 5280);
});

test("each payment covers an equal block of sessions, at any pace", () => {
  for (const stageId of ["A0", "A1.1", "B1.1"]) {
    for (const payments of PAYMENT_OPTIONS) {
      const quote = quoteStage({ stageId, payments, paceId: "fast" });
      assert.ok(Number.isInteger(quote.sessionsPerPayment), `${stageId} in ${payments}`);
      // The last payment is due before the last block, so before the stage ends.
      assert.ok(quote.weeksPerPayment * (payments - 1) < quote.weeks, `${stageId} in ${payments}`);
    }
  }
  const six = quoteStage({ stageId: "A2.1", payments: 6, paceId: "standard" });
  assert.deepEqual([six.sessionsPerPayment, six.weeksPerPayment], [4, 2]);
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

test("the page opens on the full price, not on one instalment", () => {
  const quote = quoteStage({ stageId: "A2.1" });
  assert.equal(quote.payments, 1);
  assert.equal(quote.perPayment, quote.total);
});

test("a number of payments that doesn't split evenly falls back to paying once", () => {
  assert.equal(quoteStage({ stageId: "A1.1", payments: 5 }).payments, 1);
  assert.equal(quoteStage({ stageId: "A1.1", payments: 9 }).payments, 1);
});

test("the smallest payment is a group stage split into 6", () => {
  assert.equal(lowestPayment(), 630);
});

test("level lengths read as weeks, months or a year", () => {
  assert.deepEqual(durationParts(levelWeeks(findLevel("starter"))), { unit: "weeks", count: 6 });
  assert.deepEqual(durationParts(levelWeeks(findLevel("elementary"))), { unit: "months", count: 6 });
  assert.deepEqual(durationParts(levelWeeks(findLevel("upper"))), { unit: "year", count: 1 });
  assert.deepEqual(durationParts(12), { unit: "months", count: 3 });
});

test("each Gulf country gets its own program price; everywhere else pays Egypt's", () => {
  const stage = (country, formatId) => {
    const quote = quoteStage({ stageId: "A2.1", formatId, country });
    return [quote.total, quote.currency];
  };
  assert.deepEqual(stage("SA", "1on1"), [1248, "SAR"]);
  assert.deepEqual(stage("SA", "group"), [792, "SAR"]);
  assert.deepEqual(stage("AE", "1on1"), [1368, "AED"]);
  assert.deepEqual(stage("KW", "1on1"), [102, "KWD"]);
  assert.deepEqual(stage("QA", "1on1"), [1320, "QAR"]);
  assert.deepEqual(stage("OM", "1on1"), [108, "OMR"]);
  assert.deepEqual(stage("BH", "group"), [72, "BHD"]);
  for (const country of ["EG", "US", null, "", "constructor"]) {
    assert.deepEqual(stage(country, "1on1"), [5280, "EGP"]);
  }
  assert.equal(currencyLabel("KW", "ar"), "دينار");
  assert.equal(currencyLabel(null, "en"), "EGP");
});

test("Gulf payments always add up to exactly the full price", () => {
  for (const country of PRICED_COUNTRIES.filter((code) => code !== "EG")) {
    for (const formatId of Object.keys(FORMATS)) {
      for (const { id: stageId } of STAGES) {
        for (const payments of PAYMENT_OPTIONS) {
          const quote = quoteStage({ stageId, formatId, payments, country });
          assert.equal(quote.perPayment * payments, quote.total, `${country} ${formatId} ${stageId} in ${payments}`);
        }
      }
    }
  }
  assert.equal(formatAmount(quoteStage({ stageId: "A0", payments: 4, country: "KW" }).perPayment), "12.75");
});

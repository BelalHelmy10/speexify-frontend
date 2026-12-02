import test from "node:test";
import assert from "node:assert/strict";
import {
  formatSessionCount,
  getLowestPricedPlan,
  getPackSaving,
  getPlanFormat,
  readCheckoutPlanId,
} from "../lib/pack-value.mjs";

const plan = (sessionsPerPack, displayAmount, displayCurrency = "EGP") => ({
  sessionsPerPack,
  pricing: { displayAmount, displayCurrency },
});

test("session counts use the right plural in both languages", () => {
  assert.equal(formatSessionCount(1), "1 session");
  assert.equal(formatSessionCount(12), "12 sessions");
  assert.equal(formatSessionCount(2, "ar"), "جلستين");
  assert.equal(formatSessionCount(4, "ar"), "4 جلسات");
  assert.equal(formatSessionCount(12, "ar"), "12 جلسة");
});

test("savings compare each pack with the smallest pack's session rate", () => {
  const base = plan(4, 1100);
  assert.deepEqual(getPackSaving(plan(12, 2940), base), { displayAmount: 360, displayCurrency: "EGP" });
  assert.equal(getPackSaving(plan(24, 5040), base).displayAmount, 1560);
  assert.equal(getPackSaving(plan(48, 8880), base).displayAmount, 4320);
  assert.equal(getPackSaving(plan(48, 6480), plan(4, 800)).displayAmount, 3120);
});

test("no saving is shown without a real, comparable one", () => {
  const base = plan(4, 1100);
  assert.equal(getPackSaving(base, base), null);
  assert.equal(getPackSaving(plan(12, 4000), base), null);
  assert.equal(getPackSaving(plan(12, 100, "USD"), base), null);
  assert.equal(getPackSaving({ sessionsPerPack: 12 }, base), null);
  assert.equal(getPackSaving(plan(12, 2940), undefined), null);
});

test("the lowest price looks across every format", () => {
  assert.equal(getLowestPricedPlan([plan(4, 1100), plan(4, 800), {}]).pricing.displayAmount, 800);
  assert.equal(getLowestPricedPlan([{}, {}]), null);
});

test("login and signup only recognise packs from our own checkout path", () => {
  assert.equal(readCheckoutPlanId("/checkout?planId=1on1-12&packageId=2"), "1on1-12");
  assert.equal(readCheckoutPlanId("/ar/checkout?planId=group-48"), "group-48");
  assert.equal(readCheckoutPlanId("/dashboard?planId=1on1-12"), "");
  assert.equal(readCheckoutPlanId("//evil.test/checkout?planId=1on1-12"), "");
  assert.equal(readCheckoutPlanId("https://evil.test/checkout?planId=1on1-12"), "");
  assert.equal(readCheckoutPlanId("/checkout?planId=<script>"), "");
  assert.equal(readCheckoutPlanId(null), "");
  assert.equal(getPlanFormat("group-4"), "group");
  assert.equal(getPlanFormat("corp-pilot"), null);
});

test("session length: shared options, doubled counts and titles", async () => {
  const { getSessionLengths, getSessionsForLength, readSessionLength, packTitleKey } =
    await import("../lib/pack-value.mjs");
  const plans = [
    { id: "1on1-4", sessionsPerPack: 4, durationMin: 60, sessionLengths: [60, 30] },
    { id: "1on1-12", sessionsPerPack: 12, durationMin: 60, sessionLengths: [60, 30] },
  ];
  assert.deepEqual(getSessionLengths(plans), [30, 60]);
  assert.deepEqual(getSessionLengths([{ sessionLengths: [90] }]), []);
  assert.deepEqual(getSessionLengths([{ sessionLengths: [60, 30] }, {}]), []);
  assert.equal(getSessionsForLength(plans[1], 30), 24);
  assert.equal(getSessionsForLength(plans[1], 60), 12);
  assert.equal(getSessionsForLength(plans[1], 50), 12);
  assert.equal(readSessionLength("30", [30, 60]), 30);
  assert.equal(readSessionLength("45", [30, 60]), null);
  assert.deepEqual(packTitleKey("1on1-12", 12, 12), ["plan_1on1-12_title", {}]);
  assert.deepEqual(packTitleKey("1on1-12", 24, 12, "ar"),
    ["plan_1on1_count_title", { count: 24, sessions: "24 جلسة" }]);
});

import test from "node:test";
import assert from "node:assert/strict";
import { nextGoal, pageWords, thenAndNow } from "../lib/learnerPages.mjs";
import { buildStory } from "../lib/learnerProfiles.mjs";

const en = pageWords("en"), ar = pageWords("ar");

// Every word, with functions called on sample numbers.
function flat(value, path = "") {
  if (typeof value === "function") {
    if (/^(day|fullDay|weekday|time|when)$/.test(path)) return [];
    const sample = path.startsWith("signals") ? { count: 3, inDays: 3 } : path.endsWith("packageLine") ? { done: 3, upcoming: 1, left: 2 } : 3;
    return flat(value(sample, 5), path);
  }
  if (value && typeof value === "object") return Object.entries(value).flatMap(([key, v]) => flat(v, path ? `${path}.${key}` : key));
  return [[path, value]];
}

test("both languages have the same words", () => {
  const [a, b] = [en, ar].map((w) => flat(w).map(([path]) => path));
  assert.deepEqual(a, b);
  for (const [path, value] of [...flat(en), ...flat(ar)]) assert.doesNotMatch(String(value), /undefined|NaN|null/, path);
});

test("Arabic lines have no English words, and call it جلسة", () => {
  for (const [path, value] of flat(ar)) {
    if (["locale", "dir", "prefix"].includes(path)) continue;
    assert.doesNotMatch(String(value), /[A-Za-z]/, path);
    assert.doesNotMatch(String(value), /حصة|درس|فصل|كوتش|ليفل/, path);
  }
});

test("Arabic counting and dates", () => {
  assert.deepEqual([1, 2, 3, 10, 11, 103].map(ar.sessions), ["جلسة واحدة", "جلستين", "٣ جلسات", "١٠ جلسات", "١١ جلسة", "١٠٣ جلسات"]);
  const now = new Date(2027, 0, 2, 12).getTime();
  assert.equal(en.when(new Date(2027, 0, 3, 1), now), "tomorrow");
  assert.equal(en.when(new Date(2027, 0, 6), now), "in 4 days");
  assert.equal(ar.when(new Date(2027, 0, 2), now), "اليوم");
  assert.match(ar.when(new Date(2026, 9, 1), now), /٢٠٢٦/);
});

test("the next goal, and then and now", () => {
  assert.deepEqual([0, 1, 9, 10, 300, 399].map(nextGoal), [1, 5, 10, 25, 400, 400]);
  const r = (band, publishedAt) => ({ band, publishedAt });
  assert.equal(thenAndNow([r("B1.1", "2026-12-01")]), null);
  const change = thenAndNow([r("B1.1", "2026-12-01"), r("A2.2", "2026-09-01"), r("A2.1", null)]);
  assert.deepEqual([change.then.band, change.now.band], ["A2.2", "B1.1"]);
});

test("a story in Arabic, from what a learner is sent", () => {
  const story = buildStory({
    learner: { createdAt: "2026-10-01" }, sessions: [{ outcome: "attended", isTrial: false, startAt: "2026-10-05", coach: { name: "Mona" } }, { outcome: "attended", isTrial: true, startAt: "2026-10-02", coach: { name: null } }],
    reports: [{ band: "A2.1", publishedAt: "2026-10-06" }], courses: [{ title: "Pack", assignedAt: "2026-10-04", sessions: { total: 2 } }],
  }, ar.story);
  assert.deepEqual(story.map((e) => [e.title, e.text]), [["المستوى A2.1", ""], ["أول جلسة في الدورة", "Mona"], ["Pack", "جلستين"], ["الجلسة المجانية", ""], ["بداية الرحلة معنا", undefined]]);
});

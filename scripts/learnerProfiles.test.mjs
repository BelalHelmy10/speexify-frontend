import test from "node:test";
import assert from "node:assert/strict";
import { LIST_FILTERS, SORTS, answerLines, attentionText, buildStory, cancellationText, matchesLearner, moneyText, usualTime, whenText } from "../lib/learnerProfiles.mjs";

const now = new Date(2027, 0, 2, 12).getTime();
const at = (days, hour = 19) => new Date(2027, 0, 2 + days, hour).toISOString();

test("dates in words", () => {
  assert.equal(whenText(at(0), now), "today");
  assert.equal(whenText(at(1, 1), now), "tomorrow");
  assert.equal(whenText(at(-1, 23), now), "yesterday");
  assert.equal(whenText(at(4), now), "in 4 days");
  assert.equal(whenText(at(-12), now), "12 days ago");
  assert.equal(whenText(at(-60), now), "3 Nov 2026");
});

test("who cancelled, when, and whether it counted", () => {
  const c = (over) => cancellationText({ by: null, byName: null, hoursBefore: null, counted: null, ...over });
  assert.equal(c({ by: "learner", hoursBefore: 3, counted: true }), "By the learner, 3 hours before. It still used a session.");
  assert.equal(c({ by: "coach", byName: "Mona", hoursBefore: 72, counted: false }), "By the coach, Mona, 3 days before. They got the session back.");
  assert.equal(c({ hoursBefore: 0.4 }), "Less than an hour before.");
  assert.equal(c({ by: "team", hoursBefore: -5 }), "By the team, after its time.");
  assert.equal(c({ counted: false }), "They got the session back.");
  assert.equal(c({}), "");
  assert.equal(cancellationText(null), "");
});

test("the usual time needs a real pattern", () => {
  const s = (days, hour) => ({ outcome: "attended", startAt: at(days, hour) });
  assert.equal(usualTime([s(-1, 19), s(-8, 19), s(-3, 19)]), "");
  // 2027-01-03 is a Sunday
  assert.equal(usualTime([s(-6, 19), s(-4, 19), s(-13, 19), s(-11, 18)]), "Usually Sun and Tue, around 7 PM");
});

test("their story: milestones, levels and packages, newest first", () => {
  const sessions = Array.from({ length: 11 }, (_, i) => ({ outcome: "attended", isTrial: i === 10, startAt: at(-i * 3 - 1), coach: { name: "Mona" } }));
  const reports = [{ status: "published", band: "B1.1", publishedAt: at(-2) }, { status: "draft", band: "B1.2", publishedAt: null }, { status: "published", band: "A2.2", publishedAt: at(-28), author: "Mona" }];
  const courses = [{ title: "Pack", assignedAt: at(-29), paidOnline: true, sessions: { total: 12 } }];
  const story = buildStory({ learner: { createdAt: at(-40) }, sessions, reports, courses, notes: [{ kind: "call", body: "x", createdAt: at(0) }] });
  assert.deepEqual(story.map((e) => e.title), ["Level B1.1", "10 sessions attended", "First session of the course", "Level A2.2", "Pack", "Free session", "Joined Speexify"]);
  assert.equal(story[0].text, "Up from A2.2");
  assert.equal(story[4].text, "12 sessions, paid online");
});

test("every signal the server sends has words", () => {
  const codes = ["missed_in_a_row", "sessions_over", "nothing_booked", "sessions_low", "package_expiring", "payment_overdue", "low_rating", "absence_to_review", "homework_to_review", "homework_late", "feedback_missing", "no_report", "support_open", "no_phone", "birthday"];
  for (const code of codes) {
    const words = attentionText({ code, count: 2, left: 1, at: at(3), lastAt: at(-20), stars: 2, amountCents: 150000, currency: "EGP", inDays: 0 }, now);
    assert.ok(words?.title && words.text, code);
    assert.doesNotMatch(`${words.title} ${words.text}`, /undefined|NaN|null/, code);
  }
  assert.equal(attentionText({ code: "nothing_booked", left: 5, lastAt: null }).text, "5 sessions left, and none taken yet.");
  assert.equal(attentionText({ code: "something_new" }), null);
});

test("search, filters and order", () => {
  const person = (over) => ({ id: 1, name: "Sara Ali", email: "s@x.com", phone: "01001234567", tags: ["VIP"], level: "B1.1", coach: { name: "Mona" }, attention: [], stage: "learning", attended: 1, missed: 0, hadPackage: true, sessionsLeft: 3, lastAt: null, nextAt: null, ...over });
  const sara = person();
  for (const q of ["sara", "vip", "b1.1", "mona", "0100 123", "+20 100", "٠١٠٠"]) assert.equal(matchesLearner(sara, q), q !== "+20 100", q);
  assert.equal(matchesLearner(person({ phone: "+201001234567" }), "01001234567"), true);
  assert.equal(matchesLearner(sara, "omar"), false);
  const sorted = (key, list) => [...list].sort(SORTS.find(([id]) => id === key)[2]).map((l) => l.id);
  const list = [person({ id: 1 }), person({ id: 2, hadPackage: false, sessionsLeft: 0, nextAt: at(2) }), person({ id: 3, sessionsLeft: 0, lastAt: at(-2) }), person({ id: 4, hadPackage: false, nextAt: at(1) })];
  assert.deepEqual(sorted("left", list), [3, 1, 4, 2]);
  assert.deepEqual(sorted("next", list), [4, 2, 3, 1]);
  assert.deepEqual(sorted("recent", list), [3, 4, 2, 1]);
  assert.equal(LIST_FILTERS[0][2](sara), true);
});

test("money and form answers", () => {
  assert.equal(moneyText(400000, "EGP"), "EGP 4,000");
  assert.equal(moneyText(1250, "SAR"), "SAR 12.50");
  assert.deepEqual(answerLines({ skillPriority: ["Speaking", "Writing"], notes: "", consentRecording: true, a: null }), [["Skill priority", "Speaking, Writing"], ["Consent recording", "Yes"]]);
});

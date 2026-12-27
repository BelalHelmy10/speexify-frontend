import test from "node:test";
import assert from "node:assert/strict";
import { REASONS, addDays, agoLabel, canWhatsapp, dueLabel, groupPeople, matchesSearch, sameNumber, showPhone, starterMessage, whatsappUrl } from "../lib/followUps.mjs";

const TODAY = "2026-12-27";
const person = (id, nextContactOn, extra = {}) => ({ id, name: `P${id}`, phone: null, reason: "price", note: "", interest: 2, nextContactOn, state: "open", createdAt: `${TODAY}T09:00:00Z`, entries: [], ...extra });

test("days read naturally and cross a new year", () => {
  assert.equal(addDays("2026-12-27", 7), "2027-01-03");
  assert.equal(dueLabel(null, TODAY), "No date yet");
  assert.equal(dueLabel(TODAY, TODAY), "Today");
  assert.equal(dueLabel("2026-12-26", TODAY), "1 day late");
  assert.equal(dueLabel("2026-12-20", TODAY), "7 days late");
  assert.match(dueLabel("2027-01-03", TODAY), /Sun,? 3 Jan 2027/);
  assert.equal(agoLabel("2026-12-26T12:00:00", TODAY), "yesterday");
});

test("everyone in the list is in exactly one group, soonest and keenest first", () => {
  const people = [person(1, "2026-12-27"), person(2, "2026-12-20"), person(3, "2027-01-03"), person(4, "2027-01-04"), person(5, null), person(6, "2026-12-27", { interest: 3 })];
  const groups = groupPeople(people, "open", TODAY);
  assert.deepEqual(groups.map((g) => [g.key, g.items.map((p) => p.id)]), [["now", [2, 6, 1]], ["week", [3]], ["later", [4]], ["none", [5]]]);
  assert.deepEqual(groupPeople([], "started", TODAY), []);
});

test("search finds names, notes and numbers however they are typed", () => {
  const sara = person(1, null, { name: "Sara", note: "Asked about price", phone: "+201001234567" });
  for (const q of ["sar", "asked", "0100 123", "+20100", "٠١٠٠", ""]) assert.ok(matchesSearch(sara, q), q);
  for (const q of ["omar", "0111", "sara 99"]) assert.ok(!matchesSearch(sara, q), q);
  assert.equal(sameNumber([sara], "01001234567")?.id, 1);
  assert.equal(sameNumber([sara], "01001234567", 1), null);
  assert.equal(sameNumber([sara], "0100"), null);
});

test("messages keep one language per line and never open a guessed number", () => {
  for (const [reason] of REASONS) {
    assert.doesNotMatch(starterMessage(person(1, null, { name: "Sara", reason }), "ar"), /[a-z]/i);
    assert.doesNotMatch(starterMessage(person(1, null, { name: "سارة", reason }), "en"), /[\u0600-\u06ff]/);
  }
  assert.match(starterMessage(person(1, null, { name: "سارة" }), "ar"), /^أهلًا سارة،/);
  assert.match(starterMessage(person(1, null, { name: "Sara Ali" }), "en"), /^Hi Sara,/);
  assert.ok(canWhatsapp({ phone: "+966501234567" }));
  assert.ok(!canWhatsapp({ phone: "0501234567" }));
  assert.equal(whatsappUrl("+201001234567", "a b"), "https://wa.me/201001234567?text=a%20b");
  assert.equal(showPhone("+201001234567"), "+20 100 123 4567");
});

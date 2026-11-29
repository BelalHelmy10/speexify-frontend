import test from "node:test";
import assert from "node:assert/strict";
import { sessionActivityFromClick } from "../lib/sessionActivityTarget.mjs";

function target(attributes, ignored = false) {
  const element = { getAttribute: name => attributes[name] || null, closest: () => ignored ? element : null };
  return { closest: () => element };
}
const origin = "https://speexify.example";

test("recognizes internal classroom links in both languages", () => {
  assert.deepEqual(sessionActivityFromClick(target({ href: "/classroom/42" }), origin), { sessionId: 42, action: "join" });
  assert.deepEqual(sessionActivityFromClick(target({ href: "/ar/classroom/17?x=1" }), origin), { sessionId: 17, action: "join" });
});
test("records tagged external joins and explicit leave actions", () => {
  assert.deepEqual(sessionActivityFromClick(target({ href: "https://meeting.example/room", "data-session-join": "42" }), origin), { sessionId: 42, action: "join" });
  assert.deepEqual(sessionActivityFromClick(target({ "data-session-leave": "42" }), origin), { sessionId: 42, action: "leave" });
});
test("ignores review links, unrelated URLs and foreign classroom links", () => {
  assert.equal(sessionActivityFromClick(target({ href: "/classroom/42" }, true), origin), null);
  assert.equal(sessionActivityFromClick(target({ href: "/dashboard" }), origin), null);
  assert.equal(sessionActivityFromClick(target({ href: "https://other.example/classroom/42" }), origin), null);
});

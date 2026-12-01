import test from "node:test";
import assert from "node:assert/strict";
import { applyRaisedHand, raisedHandKey, sortRaisedHands } from "../lib/classroomRaisedHands.mjs";

const learner = (userId) => ({ userId, role: "learner" });
const teacher = { userId: 1, role: "teacher" };
const raise = (userId, userName = "Sara") => ({ type: "RAISE_HAND", isRaised: true, userName, _from: learner(userId) });
const play = (events) => events.reduce((hands, event, index) => applyRaisedHand(hands, event, index + 1), new Map());
const ids = (hands) => sortRaisedHands(hands).map((hand) => hand.userId);

test("two people with the same name each have their own hand", () => {
  const both = play([raise(7), raise(8)]);
  assert.deepEqual(ids(both), [7, 8]);
  const one = applyRaisedHand(both, { type: "RAISE_HAND", isRaised: false, userName: "Sara", targetUserId: 7, _from: teacher });
  assert.deepEqual(ids(one), [8]);
});

test("announcing a hand again keeps its place, and changes nothing", () => {
  const hands = play([raise(7), raise(8)]);
  assert.equal(applyRaisedHand(hands, raise(7), 99), hands);
});

test("a learner can only lower their own hand", () => {
  const hands = play([raise(7), raise(8, "Omar")]);
  const tricks = [
    { type: "RAISE_HAND", isRaised: false, userName: "Sara", targetUserId: 7, _from: learner(9) },
    { type: "RAISE_HAND", isRaised: false, userName: "Sara", _from: learner(9) },
  ];
  for (const event of tricks) assert.equal(applyRaisedHand(hands, event), hands);
  assert.deepEqual(ids(applyRaisedHand(hands, { type: "RAISE_HAND", isRaised: false, userName: "Sara", _from: learner(7) })), [8]);
});

test("a teacher on an older version can still lower a hand by name", () => {
  const hands = play([raise(7), raise(8, "Omar")]);
  assert.deepEqual(ids(applyRaisedHand(hands, { type: "RAISE_HAND", isRaised: false, userName: "Omar", _from: teacher })), [7]);
});

test("without an account id, the name is used, and other events are ignored", () => {
  const hands = play([{ type: "RAISE_HAND", isRaised: true, userName: "Guest" }]);
  assert.ok(hands.has(raisedHandKey(null, "Guest")));
  assert.equal(applyRaisedHand(hands, { type: "CHAT_MESSAGE" }), hands);
  assert.equal(applyRaisedHand(hands, { type: "RAISE_HAND", isRaised: true }), hands);
});

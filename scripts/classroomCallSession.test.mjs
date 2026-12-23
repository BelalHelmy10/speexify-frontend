import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyCallError,
  isVideoAccessRetryable,
  leaveJitsiCall,
  nextRejoinDelay,
  readMediaChoice,
  REJOIN_DELAYS_MS,
  saveMediaChoice,
  wasLocalParticipantKicked,
} from "../lib/classroomCallSession.mjs";

function fakeCall({ onHangup } = {}) {
  const listeners = new Map();
  const call = {
    commands: [],
    listeners,
    addListener: (name, fn) => listeners.set(name, fn),
    removeListener: (name) => listeners.delete(name),
    executeCommand(command) {
      call.commands.push(command);
      onHangup?.(call);
    },
  };
  return call;
}

test("leaving waits until the video service confirms it", async () => {
  const call = fakeCall({ onHangup: (c) => setTimeout(() => c.listeners.get("videoConferenceLeft")?.(), 5) });
  assert.equal(await leaveJitsiCall(call), true);
  assert.deepEqual(call.commands, ["hangup"]);
  assert.equal(call.listeners.size, 0);
});

test("leaving never blocks for longer than its time limit", async () => {
  const call = fakeCall();
  assert.equal(await leaveJitsiCall(call, { timeoutMs: 10 }), false);
  assert.equal(call.listeners.size, 0);
});

test("leaving copes with no call, or one that throws", async () => {
  assert.equal(await leaveJitsiCall(null), false);
  assert.equal(await leaveJitsiCall({ executeCommand() { throw new Error("gone"); } }), false);
});

test("automatic rejoining backs off, then stops", () => {
  assert.deepEqual([0, 1, 2].map(nextRejoinDelay), [...REJOIN_DELAYS_MS]);
  assert.equal(nextRejoinDelay(REJOIN_DELAYS_MS.length), null);
  assert.equal(nextRejoinDelay(-1), null);
});

test("only this client being removed counts as kicked", () => {
  assert.equal(wasLocalParticipantKicked({ kicked: { id: "local", local: true }, kicker: { id: "t" } }), true);
  assert.equal(wasLocalParticipantKicked({ kicked: { id: "abc", local: false } }), false);
  assert.equal(wasLocalParticipantKicked(undefined), false);
});

test("an expired video token asks for a rejoin, although Jitsi calls it not fatal", () => {
  // Recorded from the deployed server after a token expired mid-call.
  const event = {
    error: {
      name: "connection.passwordRequired",
      message: "Not acceptable by exp (59.0 sec since expired, valid for:40.0 sec)",
      type: "CONNECTION",
      isFatal: false,
    },
  };
  assert.deepEqual(classifyCallError(event), { action: "rejoin", name: "connection.passwordRequired", type: "CONNECTION" });
});

test("errors are sorted by the details nested in the event", () => {
  const action = (event) => classifyCallError(event).action;
  assert.equal(action({ error: { name: "conference.chatError", type: "CONFERENCE", isFatal: false } }), "ignore");
  assert.equal(action({ isFatal: false, type: "CONFERENCE", name: "recoverable-warning" }), "ignore");
  assert.equal(action({ error: { name: "connection.droppedError", type: "CONNECTION", isFatal: true } }), "rejoin");
  assert.equal(action({ error: { name: "conference.iceFailed", type: "CONFERENCE", isFatal: true } }), "rejoin");
  assert.equal(action({ error: { name: "conference.connectionError.notAllowed", type: "CONFERENCE" } }), "final");
  assert.equal(action({ error: { name: "conference.max_users", type: "CONFERENCE", isFatal: false } }), "final");
  assert.equal(action({ error: { name: "conference.destroyed", type: "CONFERENCE", isFatal: false } }), "final");
  assert.equal(action({ error: { name: "config.broken", type: "CONFIG", isFatal: true } }), "final");
  assert.equal(action({ error: "something unexpected" }), "final");
  assert.equal(action(undefined), "ignore");
});

test("a refusal for video access is final; no answer is not", () => {
  for (const status of [401, 403, 410, 423]) assert.equal(isVideoAccessRetryable({ status }), false);
  for (const status of [0, undefined, 429, 500, 503]) assert.equal(isVideoAccessRetryable({ status }), true);
});

function memoryStorage() {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}

test("the mute choice is kept per lesson and starts empty", () => {
  const storage = memoryStorage();
  assert.deepEqual(readMediaChoice("1", storage), { audio: null, video: null });
  saveMediaChoice("1", { audio: true, video: false }, storage);
  assert.deepEqual(readMediaChoice("1", storage), { audio: true, video: false });
  assert.deepEqual(readMediaChoice("2", storage), { audio: null, video: null });
});

test("damaged or blocked storage falls back to no choice", () => {
  assert.deepEqual(readMediaChoice("1", { getItem: () => "{broken" }), { audio: null, video: null });
  assert.deepEqual(readMediaChoice("1", { getItem: () => '{"audio":"yes"}' }), { audio: null, video: null });
  assert.deepEqual(readMediaChoice("1", { getItem() { throw new Error("blocked"); } }), { audio: null, video: null });
  assert.doesNotThrow(() => saveMediaChoice("1", {}, { setItem() { throw new Error("full"); } }));
});

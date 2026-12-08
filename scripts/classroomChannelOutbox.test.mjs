import test from "node:test";
import assert from "node:assert/strict";
import {
  chunkEventsForSend,
  enqueueOutboxEvent,
  isEphemeralClassroomEvent,
  reconnectDelay,
  recordSentEvents,
  restoreUnconfirmedEvents,
} from "../lib/classroomChannelOutbox.mjs";

test("transient events are not queued while disconnected", () => {
  let box = [];
  box = enqueueOutboxEvent(box, { type: "TEACHER_POINTER_MOVE", x: 1 });
  box = enqueueOutboxEvent(box, { type: "CHAT_TYPING" });
  box = enqueueOutboxEvent(box, { type: "MODERATION_MUTE", targetUserId: 4 });
  box = enqueueOutboxEvent(box, { type: "MODERATION_UNMUTE_REQUEST", targetUserId: 4 });
  assert.deepEqual(box, []);
  assert.equal(isEphemeralClassroomEvent({ type: "CAPTION" }), true);
  assert.equal(isEphemeralClassroomEvent({ type: "SET_RESOURCE" }), false);
});

test("only the newest state event is kept, per resource", () => {
  let box = [];
  box = enqueueOutboxEvent(box, { type: "REQUEST_RESOURCE" });
  box = enqueueOutboxEvent(box, { type: "PDF_SCROLL", resourceId: "a", y: 1 });
  box = enqueueOutboxEvent(box, { type: "PDF_SCROLL", resourceId: "b", y: 5 });
  box = enqueueOutboxEvent(box, { type: "PDF_SCROLL", resourceId: "a", y: 2 });
  box = enqueueOutboxEvent(box, { type: "REQUEST_RESOURCE" });
  box = enqueueOutboxEvent(box, { type: "CHAT_MESSAGE", id: "m1" });
  box = enqueueOutboxEvent(box, { type: "CHAT_MESSAGE", id: "m2" });
  assert.deepEqual(box, [
    { type: "PDF_SCROLL", resourceId: "b", y: 5 },
    { type: "PDF_SCROLL", resourceId: "a", y: 2 },
    { type: "REQUEST_RESOURCE" },
    { type: "CHAT_MESSAGE", id: "m1" },
    { type: "CHAT_MESSAGE", id: "m2" },
  ]);
});

test("the outbox is bounded and ignores malformed events", () => {
  let box = [];
  for (let i = 0; i < 130; i += 1) box = enqueueOutboxEvent(box, { type: "CHAT_MESSAGE", id: String(i) });
  assert.equal(box.length, 100);
  assert.equal(box[0].id, "30");
  assert.equal(enqueueOutboxEvent(box, null), box);
  assert.equal(enqueueOutboxEvent(box, { nope: true }), box);
});

test("bursts are split into frames under the server size limit", () => {
  const big = { type: "ANNOTATION_STATE", data: "x".repeat(90) };
  const frames = chunkEventsForSend([big, big, big, { type: "A" }], 250);
  assert.equal(frames.length, 3);
  assert.deepEqual(frames.flat().length, 4);
  for (const frame of frames) {
    assert.ok(JSON.stringify(frame).length <= 250 + 10 || frame.length === 1);
  }
  assert.deepEqual(chunkEventsForSend([]), []);
});

test("a dropped connection never tells the class that someone left", () => {
  assert.deepEqual(enqueueOutboxEvent([], { type: "CHAT_SYSTEM", kind: "leave", name: "Sara" }), []);
});

test("changes sent into a dead connection are sent again, before newer ones", () => {
  let log = [];
  log = recordSentEvents(log, [{ type: "SET_RESOURCE", resourceId: "old" }], 1000);
  log = recordSentEvents(log, [
    { type: "SET_RESOURCE", resourceId: "lost" },
    { type: "ANNOTATION_STROKE_ADD", stroke: { id: "s1" } },
    { type: "TEACHER_POINTER_MOVE" },
    { type: "REQUEST_RESOURCE" },
    { type: "SCREEN_RTC_START" },
    { type: "MODERATION_MUTE" },
  ], 5000);
  const outbox = [{ type: "LAYOUT_STATE", focusMode: "video" }];
  assert.deepEqual(restoreUnconfirmedEvents(outbox, log, 2000), [
    { type: "SET_RESOURCE", resourceId: "lost" },
    { type: "ANNOTATION_STROKE_ADD", stroke: { id: "s1" } },
    { type: "LAYOUT_STATE", focusMode: "video" },
  ]);
  // Everything was sent before the server was last heard: nothing is repeated.
  assert.deepEqual(restoreUnconfirmedEvents(outbox, log, 9000), outbox);
});

test("a change made while disconnected wins over the lost one", () => {
  const log = recordSentEvents([], [{ type: "LAYOUT_STATE", focusMode: "content" }], 10);
  assert.deepEqual(
    restoreUnconfirmedEvents([{ type: "LAYOUT_STATE", focusMode: "video" }], log, 0),
    [{ type: "LAYOUT_STATE", focusMode: "video" }]
  );
});

test("the record of sent events stays small", () => {
  let log = [];
  for (let i = 0; i < 200; i += 1) log = recordSentEvents(log, [{ type: "CHAT_MESSAGE", id: i }], i);
  assert.equal(log.length, 60);
  assert.equal(log.at(-1).event.id, 199);
});

test("reconnect waits grow to a limit and are spread out", () => {
  const longest = [1, 2, 3, 4, 5, 6, 60].map((attempt) => reconnectDelay(attempt, { random: () => 1 }));
  assert.deepEqual(longest, [1000, 2000, 4000, 8000, 15000, 15000, 15000]);
  assert.equal(reconnectDelay(1, { random: () => 0 }), 750);
});

test("lowering two people's hands while offline sends both changes", () => {
  let outbox = [];
  for (const targetUserId of [7, 8, 7]) {
    outbox = enqueueOutboxEvent(outbox, { type: "RAISE_HAND", isRaised: false, targetUserId });
  }
  assert.deepEqual(outbox.map((event) => event.targetUserId), [8, 7]);
});

test("messages about the present moment are never sent late", () => {
  for (const type of ["VIDEO_LEAVING", "CALL_CHECK", "CALL_CHECK_REPLY"]) {
    assert.deepEqual(enqueueOutboxEvent([], { type, participantId: "a" }), []);
  }
});

import test from "node:test";
import assert from "node:assert/strict";

// A hand-cranked animation clock.
let queue = [];
globalThis.requestAnimationFrame = (fn) => queue.push(fn);
globalThis.window = { innerHeight: 800 };
const crank = (now) => {
  const due = queue;
  queue = [];
  due.forEach((fn) => fn(now));
};
const { onFrame, pinProgress } = await import("../lib/frame.mjs");

test("one failing subscriber does not freeze the others", (t) => {
  const log = t.mock.method(console, "error", () => {});
  let moved = 0;
  const stopBad = onFrame(() => { throw new Error("section is gone"); });
  const stopDot = onFrame(() => { moved += 1; });
  for (let i = 1; i <= 5; i += 1) crank(i * 16);
  assert.equal(moved, 5);
  assert.equal(log.mock.callCount(), 1);
  stopBad();
  stopDot();
  crank(96);
});

test("the loop starts again after every subscriber has left", () => {
  let runs = 0;
  onFrame(() => {})();
  crank(200);
  assert.equal(queue.length, 0);
  const stop = onFrame(() => { runs += 1; });
  crank(216);
  assert.equal(runs, 1);
  stop();
  crank(232);
});

test("a section that has left the page has no progress", () => {
  assert.equal(pinProgress(null), null);
  assert.equal(pinProgress({ isConnected: false }), null);
  const box = { top: -400, bottom: 1200, height: 1600 };
  assert.equal(pinProgress({ isConnected: true, getBoundingClientRect: () => box }), 0.5);
});

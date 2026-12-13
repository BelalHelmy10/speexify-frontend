import assert from "node:assert/strict";
import test from "node:test";
import { setVisibleInterval } from "../lib/visibleInterval.mjs";

function fakeDocument(visibilityState = "visible") {
  const listeners = new Set();
  return {
    visibilityState,
    addEventListener: (_type, fn) => listeners.add(fn),
    removeEventListener: (_type, fn) => listeners.delete(fn),
    setVisibility(state) {
      this.visibilityState = state;
      listeners.forEach((fn) => fn());
    },
    listenerCount: () => listeners.size,
  };
}

test("polls only while the tab is visible and catches up on return", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const doc = fakeDocument();
  let calls = 0;
  const stop = setVisibleInterval(() => { calls += 1; }, 1000, { doc });

  t.mock.timers.tick(2000);
  assert.equal(calls, 2);

  doc.setVisibility("hidden");
  t.mock.timers.tick(10000);
  assert.equal(calls, 2);

  doc.setVisibility("visible");
  assert.equal(calls, 3); // immediate catch-up
  t.mock.timers.tick(1000);
  assert.equal(calls, 4);

  stop();
  t.mock.timers.tick(5000);
  assert.equal(calls, 4);
  assert.equal(doc.listenerCount(), 0);
});

test("a tab opened in the background waits until it is shown", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const doc = fakeDocument("hidden");
  let calls = 0;
  const stop = setVisibleInterval(() => { calls += 1; }, 1000, { doc });

  t.mock.timers.tick(5000);
  assert.equal(calls, 0);
  doc.setVisibility("visible");
  assert.equal(calls, 1);
  stop();
});

test("a repeated 'visible' event does not double the polling", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const doc = fakeDocument();
  let calls = 0;
  const stop = setVisibleInterval(() => { calls += 1; }, 1000, { doc });

  doc.setVisibility("visible");
  t.mock.timers.tick(1000);
  assert.equal(calls, 1);
  stop();
});

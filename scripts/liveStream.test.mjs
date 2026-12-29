import assert from "node:assert/strict";
import test from "node:test";
import { SILENT_MS, createLiveStream, retryDelay } from "../lib/liveStream.mjs";

function setup(t) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1_000_000 });
  const sources = [];
  class FakeSource {
    constructor() { this.readyState = 1; this.listeners = {}; sources.push(this); }
    addEventListener(name, fn) { (this.listeners[name] ||= []).push(fn); }
    emit(name, data = {}) { (this.listeners[name] || []).forEach((fn) => fn({ data: JSON.stringify(data) })); }
    fail(readyState) { this.readyState = readyState; this.onerror?.(); }
    close() { this.readyState = 2; }
  }
  const doc = { visibilityState: "visible", listeners: [], addEventListener(_n, fn) { this.listeners.push(fn); }, removeEventListener() {} };
  const events = [];
  const stream = createLiveStream({ url: "/x", EventSourceClass: FakeSource, doc, win: null, onEvent: (data, name) => events.push([name, data]) });
  stream.add("chat");
  stream.add("connected");
  t.after(() => stream.close());
  return { sources, doc, events, stream };
}

test("a server error reopens the connection, and events keep coming", (t) => {
  const { sources, events } = setup(t);
  sources[0].fail(2);
  t.mock.timers.tick(4_000);
  assert.equal(sources.length, 2);
  sources[1].emit("connected");
  sources[1].emit("chat", { id: 1 });
  assert.deepEqual(events, [["connected", {}], ["chat", { id: 1 }]]);
});

test("a short drop is left to the browser", (t) => {
  const { sources } = setup(t);
  sources[0].fail(0);
  t.mock.timers.tick(10_000);
  assert.equal(sources.length, 1);
});

test("a connection that went silent (a laptop that slept) is replaced; one that pings isn't", (t) => {
  const { sources } = setup(t);
  for (let i = 0; i < 8; i += 1) { t.mock.timers.tick(20_000); sources[0].emit("ping"); }
  assert.equal(sources.length, 1);
  t.mock.timers.tick(SILENT_MS + 21_000);
  assert.equal(sources.length, 2);
});

test("coming back to the tab reconnects at once, and closing stops everything", (t) => {
  const { sources, doc, stream } = setup(t);
  sources[0].fail(2);
  doc.listeners.forEach((fn) => fn());
  assert.equal(sources.length, 2);
  stream.close();
  t.mock.timers.tick(600_000);
  assert.equal(sources.length, 2);
});

test("waits grow to about a minute", () => {
  assert.equal(retryDelay(0, () => 0.5), 2_000);
  assert.equal(retryDelay(3, () => 0.5), 16_000);
  assert.equal(retryDelay(50, () => 0.5), 60_000);
});

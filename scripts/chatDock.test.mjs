import assert from "node:assert/strict";
import test from "node:test";

const saved = new Map();
Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) } });
const { MAX_WINDOWS, chatDock } = await import("../lib/chatDock.mjs");
const { chatFileKind, fileSize, filesFromPaste, fitWithin } = await import("../lib/chatFiles.mjs");
const people = () => chatDock.get().windows.map((w) => w.personId);

test("without a dock on the page a Message link works as a link", () => {
  assert.equal(chatDock.open(5), false);
  assert.deepEqual(people(), []);
});

test("windows open once per person, newest first, up to the limit", () => {
  chatDock.mount(1);
  for (const id of [10, 11, 12, 13]) assert.equal(chatDock.open(id), true);
  assert.equal(people().length, MAX_WINDOWS);
  assert.deepEqual(people(), [13, 12, 11]);
  chatDock.minimize(11);
  chatDock.open(11, { sessionId: 7 });
  assert.deepEqual(people(), [13, 12, 11], "it doesn't move");
  assert.equal(chatDock.get().windows[2].minimized, false);
  assert.equal(chatDock.get().windows[2].sessionId, 7);
  chatDock.close(12);
  assert.deepEqual(people(), [13, 11]);
});

test("what was open comes back on the next page, for the same person only", () => {
  chatDock.setList(true);
  chatDock.unmount();
  assert.deepEqual(people(), []);
  chatDock.mount(2);
  assert.deepEqual(people(), []);
  chatDock.unmount();
  chatDock.mount(1);
  assert.deepEqual(people(), [13, 11]);
  assert.equal(chatDock.get().listOpen, true);
  chatDock.unmount();
  saved.set("spx-chat-dock:3", "{broken");
  chatDock.mount(3);
  assert.deepEqual(people(), []);
});

test("only files that can be sent are taken", () => {
  assert.equal(chatFileKind({ name: "a.PDF", type: "" }), "pdf");
  assert.equal(chatFileKind({ name: "image.png", type: "image/png" }), "image");
  assert.equal(chatFileKind({ name: "Unit 3.mp3", type: "audio/mpeg" }), "audio");
  assert.equal(chatFileKind({ name: "x.docx", type: "" }), "document");
  assert.equal(chatFileKind({ name: "x.svg", type: "image/svg+xml" }), null);
  assert.equal(chatFileKind({ name: "x.mp4", type: "video/mp4" }), null);
  assert.equal(chatFileKind({ name: "x.exe", type: "" }), null);
});

test("a pasted screenshot is a file; text copied from Word stays text", () => {
  const picture = { name: "image.png" };
  assert.deepEqual(filesFromPaste({ files: [picture], getData: () => "" }), [picture]);
  assert.deepEqual(filesFromPaste({ files: [picture], getData: () => "Homework for Sunday" }), []);
  assert.deepEqual(filesFromPaste({ files: [], getData: () => "" }), []);
});

test("sizes", () => {
  assert.deepEqual(fitWithin(4000, 3000, 2560), { width: 2560, height: 1920 });
  assert.deepEqual(fitWithin(300, 200, 2560), { width: 300, height: 200 });
  assert.equal(fileSize(2.5 * 1024 * 1024), "2.5 MB");
});

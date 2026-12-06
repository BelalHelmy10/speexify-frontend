import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function serviceWorker() {
  const events = {};
  const shown = [];
  const opened = [];
  let owner = null;
  const self = {
    location: { origin: "https://speexify.test" },
    addEventListener: (name, handler) => { events[name] = handler; },
    skipWaiting: async () => {},
    registration: { showNotification: async (title, options) => shown.push({ title, ...options }), getNotifications: async () => [] },
    clients: { claim: async () => {}, matchAll: async () => [], openWindow: async (url) => opened.push(url) },
  };
  const indexedDB = { open() {
    const request = {};
    queueMicrotask(() => {
      request.result = {
        close() {},
        transaction() {
          const transaction = { objectStore: () => ({
            get: () => ({ result: owner }),
            put: (value) => { owner = value; return {}; },
          }) };
          queueMicrotask(() => transaction.oncomplete?.());
          return transaction;
        },
      };
      request.onsuccess();
    });
    return request;
  } };
  vm.runInNewContext(fs.readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"), { self, indexedDB, URL, Date });
  async function emit(name, payload) {
    let completion;
    events[name]({ ...payload, waitUntil: (promise) => { completion = promise; } });
    await completion;
  }
  return { shown, opened, emit, self, setOwner: (userId) => emit("message", { data: { type: "SPEEXIFY_PUSH_OWNER", userId }, ports: [{ postMessage() {} }] }) };
}

test("device push displays a linked reminder only for the enabled account", async () => {
  const sw = serviceWorker();
  const payload = { title: "Starts in 15 minutes", body: "Your session", userId: 7, locale: "ar", url: "/ar/dashboard/sessions/42", expiresAt: new Date(Date.now() + 60_000).toISOString() };
  await sw.emit("push", { data: { json: () => payload } });
  assert.equal(sw.shown.length, 0);
  await sw.setOwner(7);
  await sw.emit("push", { data: { json: () => payload } });
  assert.equal(sw.shown.length, 1);
  assert.equal(sw.shown[0].data.url, "https://speexify.test/ar/dashboard/sessions/42");
  assert.equal(sw.shown[0].dir, "rtl");
  await sw.setOwner(null);
  await sw.emit("push", { data: { json: () => payload } });
  assert.equal(sw.shown.length, 1);
});

test("device pushes discard expired reminders and protect links after account switching", async () => {
  const sw = serviceWorker();
  await sw.setOwner(7);
  const base = { userId: 7, expiresAt: new Date(Date.now() + 60_000).toISOString() };
  await sw.emit("push", { data: { json: () => ({ ...base, expiresAt: new Date(Date.now() - 1).toISOString() }) } });
  assert.equal(sw.shown.length, 0);
  await sw.emit("push", { data: { json: () => ({ ...base, url: "https://evil.test/phishing" }) } });
  assert.equal(sw.shown[0].data.url, "https://speexify.test/dashboard");
  let closed = false;
  const notification = { data: { userId: 7, url: "/dashboard/sessions/42" }, close: () => { closed = true; } };
  await sw.emit("notificationclick", { notification });
  assert.equal(closed, true);
  assert.equal(sw.opened[0], "https://speexify.test/dashboard/sessions/42");
  await sw.setOwner(8);
  await sw.emit("notificationclick", { notification });
  assert.equal(sw.opened.length, 1);
});

test("all reminder stages keep their session links when grouped in the notification bell", () => {
  const source = fs.readFileSync(new URL("../lib/notifications.jsx", import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, { fileName: "notifications.jsx", compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, { exports, require: () => ({}), Date, Intl, URL });
  const items = ["1h", "15m", "start"].map((kind, index) => ({ id: index + 1, type: `reminder_${kind}`, title: kind, data: { sessionId: 42 }, createdAt: new Date(Date.now() + index * 1000).toISOString() }));
  for (const item of items) {
    assert.equal(exports.isSessionReminder(item), true);
    assert.equal(exports.getNotificationHref(item, "en"), "/dashboard/sessions/42");
    assert.equal(exports.getNotificationHref(item, "ar"), "/ar/dashboard/sessions/42");
  }
  const grouped = exports.groupNotificationsForDisplay(items);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].stackCount, 3);
  assert.equal(exports.getNotificationHref(grouped[0], "ar"), "/ar/dashboard/sessions/42");
});

test("learner notifications open the specific homework, feedback, or changed session in either language", () => {
  const source = fs.readFileSync(new URL("../lib/notifications.jsx", import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, { fileName: "notifications.jsx", compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, { exports, require: () => ({}), Date, Intl, URL });
  const cases = [
    ["homework_assigned", { homeworkId: "hw-7", sessionId: 42 }, "/dashboard/homework/hw-7"],
    ["homework_reviewed", { homeworkId: "hw-7" }, "/dashboard/homework/hw-7"],
    ["homework_submitted", { homeworkId: "hw-7" }, "/dashboard/homework/hw-7"],
    ["homework_assigned", {}, "/dashboard/homework"],
    ["session_updated", { sessionId: 42 }, "/dashboard/sessions/42"],
    ["session_canceled", { sessionId: 42 }, "/dashboard/sessions/42"],
    ["feedback_received", { sessionId: 42 }, "/dashboard/sessions/42#lesson"],
    ["feedback_received", {}, "/dashboard/feedback"],
  ];
  for (const locale of ["en", "ar"]) {
    for (const [type, data, path] of cases) {
      assert.equal(exports.getNotificationHref({ type, data }, locale), `${locale === "ar" ? "/ar" : ""}${path}`);
    }
  }
  const items = ["1h", "15m"].map((kind, id) => ({ id, type: `reminder_${kind}`, data: { sessionId: 42, learnerBilingual: true }, createdAt: new Date().toISOString() }));
  const grouped = exports.groupNotificationsForDisplay(items);
  assert.match(grouped[0].title, /^تذكيرات الجلسة/);
  assert.match(grouped[0].title, /Session reminders/);
  assert.equal(exports.getNotificationHref(grouped[0], "ar"), "/ar/dashboard/sessions/42");
});

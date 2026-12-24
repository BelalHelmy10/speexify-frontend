import test from "node:test";
import assert from "node:assert/strict";
import { goTarget, openedByPerson } from "../lib/goLink.mjs";

const opened = (agent, more = {}, method = "GET") => openedByPerson(method, new Headers({ "user-agent": agent, ...more }));
const navigate = { "sec-fetch-mode": "navigate" };
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const OLD_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 15_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

test("people opening the link are counted, on phones and computers", () => {
  for (const agent of [IPHONE, ANDROID, WINDOWS]) assert.equal(opened(agent, navigate), true, agent);
  assert.equal(opened(OLD_IPHONE), true, "iPhones before iOS 16.4 don't say how a page is opened");
  assert.equal(opened(`${ANDROID} [FBAN/EMA;FBAV/400.0]`, navigate), true, "inside another app's browser");
});

test("previews, scanners and pages loaded ahead of a tap are not", () => {
  for (const agent of [
    "WhatsApp/2.24.20 A", "facebookexternalhit/1.1", "TelegramBot (like TwitterBot)", "Googlebot/2.1", "curl/8.4.0", "",
    "Mozilla/5.0 (Windows NT 5.1; rv:11.0) Gecko Firefox/11.0 (via ggpht.com GoogleImageProxy)",
    // iMessage's preview.
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0",
  ]) assert.equal(opened(agent, navigate), false, agent);
  assert.equal(opened(WINDOWS), false, "a program that only borrows Chrome's name");
  assert.equal(opened(WINDOWS, { "sec-fetch-mode": "no-cors" }), false);
  assert.equal(opened(ANDROID, { ...navigate, "sec-purpose": "prefetch;prerender" }), false);
  assert.equal(opened(IPHONE, navigate, "HEAD"), false);
});

const token = "559-333-AbCdEfGhIjKlMnOp";
const code = "abc-defg-hij";
const answer = (status, body) => async () => ({ status, body });
const trouble = async () => { throw new Error("timeout"); };

test("it goes where the server says the lesson is", async () => {
  assert.equal(await goTarget({ token, code, ask: answer(200, { url: "https://meet.google.com/zzz-zzzz-zzz" }) }), "https://meet.google.com/zzz-zzzz-zzz");
  assert.equal(await goTarget({ token, code, ask: answer(200, { url: "/classroom/559" }) }), "/classroom/559");
});

test("when the server is slow or down, the link still gets them into the lesson", async () => {
  for (const ask of [trouble, answer(500, null), answer(502, null), answer(200, {}), answer(200, { url: "javascript:alert(1)" }), answer(200, { url: "//evil.test" })]) {
    assert.equal(await goTarget({ token, code, ask }), `https://meet.google.com/${code}`);
  }
  assert.equal(await goTarget({ token, code: "evil.test/x", ask: trouble }), "/dashboard/sessions/559");
  assert.equal(await goTarget({ token, code: null, ask: trouble }), "/dashboard/sessions/559");
});

test("a made-up link never leads to someone's meeting", async () => {
  assert.equal(await goTarget({ token, code, ask: answer(404, null) }), "/dashboard");
  let asked = false;
  assert.equal(await goTarget({ token: "hello", code, ask: async () => { asked = true; } }), "/dashboard");
  assert.equal(asked, false);
});

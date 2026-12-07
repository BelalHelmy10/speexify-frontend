import assert from "node:assert/strict";
import { test } from "node:test";
import { createPronunciationProxy, MAX_PRACTICE_AUDIO_BYTES } from "../lib/pronunciationProxy.mjs";
const site = "https://www.speexify.com";
const token = "1".repeat(64); // Public local test credential, never a real account.
const request = (resource, options = {}) => new Request(`${site}/api/practice?resource=${encodeURIComponent(resource)}`, options);

test("only explicit guest resources and methods reach the service", async () => {
  let calls = 0;
  const handle = createPronunciationProxy({ fetchImpl: async () => { calls++; return Response.json({}); } });
  for (const resource of ["settings", "../settings", "https://evil.test", "submissions/anything", "submissions/../settings"]) assert.equal((await handle(request(resource))).status, 404);
  assert.equal((await handle(request("submissions", { method: "PATCH" }))).status, 405);
  assert.equal((await handle(request("return-link", { method: "GET" }))).status, 405);
  assert.equal(calls, 0);
});

test("cross-origin and missing-origin writes are rejected before forwarding", async () => {
  let calls = 0;
  const handle = createPronunciationProxy({ fetchImpl: async () => { calls++; return Response.json({}); } });
  for (const origin of [undefined, "https://untrusted.test", "https://speexify.com.evil.test"]) {
    const response = await handle(request("return-link/restore", { method: "POST", headers: origin ? { Origin: origin } : {}, body: "{}" }));
    assert.equal(response.status, 403);
  }
  assert.equal(calls, 0);
});

test("forwards only the guest credential and safe pagination", async () => {
  let captured;
  const handle = createPronunciationProxy({ fetchImpl: async (url, options) => { captured = { url, options }; return Response.json({ submissions: [] }); } });
  const input = new Request(`${site}/api/practice?resource=submissions&offset=3.9&view=teacher&target=https://evil.test`, { headers: {
    Cookie: `speexify.sid=must-not-leave; practice_visitor=${token}; csrf=also-private`, Authorization: "Bearer must-not-leave", "oai-authenticated-user-id": "spoofed", "oai-authenticated-user-email": "spoofed@example.com", "x-forwarded-for": "spoofed",
  }});
  assert.equal((await handle(input)).status, 200);
  assert.equal(captured.url.origin, "https://pronunciation-practice-belal.belal-he-helmy.chatgpt.site");
  assert.equal(captured.url.pathname, "/api/submissions");
  assert.equal(captured.url.search, "?offset=3");
  assert.ok(captured.options.headers.get("cookie") === `practice_visitor=${token}`);
  for (const name of ["authorization", "oai-authenticated-user-id", "oai-authenticated-user-email", "x-forwarded-for"]) assert.equal(captured.options.headers.has(name), false);
});

test("private-link bodies and origin are forwarded without exposing other cookies", async () => {
  const payload = JSON.stringify({ token, replace: true });
  let captured;
  const handle = createPronunciationProxy({ fetchImpl: async (url, options) => { captured = { url, options }; return Response.json({ ok: true }); } });
  assert.equal((await handle(request("return-link/restore", { method: "POST", headers: { Origin: site, "Content-Type": "application/json" }, body: payload }))).status, 200);
  assert.equal(captured.url.pathname, "/api/return-link/restore");
  assert.equal(captured.options.headers.get("origin"), captured.url.origin);
  assert.equal(new TextDecoder().decode(captured.options.body), payload);
});

test("sets only a secure private guest cookie on the website", async () => {
  const headers = new Headers({ "Content-Type": "application/json" });
  headers.append("Set-Cookie", "__cf_bm=external-cookie; Domain=chatgpt.site; Secure; HttpOnly");
  headers.append("Set-Cookie", `practice_visitor=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000; Secure`);
  const handle = createPronunciationProxy({ fetchImpl: async () => new Response("{}", { headers }) });
  const result = await handle(request("bootstrap"));
  const cookie = result.headers.get("set-cookie");
  assert.ok(cookie.includes(`practice_visitor=${token}`));
  assert.match(cookie, /HttpOnly/); assert.match(cookie, /Secure/); assert.match(cookie, /SameSite=Lax/);
  assert.doesNotMatch(cookie, /__cf_bm|Domain=/);
  assert.match(result.headers.get("cache-control"), /no-store/);
});

test("preserves authorized audio ranges and streams audio", async () => {
  const bytes = new Uint8Array([1, 2, 3]);
  let range;
  const handle = createPronunciationProxy({ fetchImpl: async (_url, options) => { range = options.headers.get("range"); return new Response(bytes, { status: 206, headers: { "Content-Type": "audio/webm", "Content-Range": "bytes 0-2/100", "Accept-Ranges": "bytes" } }); } });
  const result = await handle(request("submissions/12345678-1234-4234-8234-123456789abc/audio", { headers: { Range: "bytes=0-2" } }));
  assert.equal(range, "bytes=0-2"); assert.equal(result.status, 206); assert.equal(result.headers.get("content-range"), "bytes 0-2/100");
  assert.deepEqual(new Uint8Array(await result.arrayBuffer()), bytes);
});

test("bounds streamed uploads before contacting the recording service", async () => {
  let called = false;
  const handle = createPronunciationProxy({ fetchImpl: async () => { called = true; return Response.json({}); } });
  const body = new Uint8Array(MAX_PRACTICE_AUDIO_BYTES + 65537);
  const result = await handle(request("submissions", { method: "POST", headers: { Origin: site }, body }));
  assert.equal(result.status, 413); assert.equal(called, false);
});

test("remote redirects and HTML errors never become website HTML", async () => {
  for (const response of [new Response(null, { status: 302, headers: { Location: "https://evil.test" } }), new Response("<script>bad()</script>", { headers: { "Content-Type": "text/html" } })]) {
    const handle = createPronunciationProxy({ fetchImpl: async () => response });
    const result = await handle(request("bootstrap"));
    assert.equal(result.status, 503); assert.match(result.headers.get("content-type"), /application\/json/);
  }
});

test("private recording return keys are redacted from monitoring", async () => {
  const { redactTrialTelemetry } = await import("../lib/redactTrialTelemetry.mjs");
  const key = "a".repeat(64);
  const event = { request: { url: `${site}/ar/practice#return=${key}` }, breadcrumbs: [{ data: { to: `${site}/practice#return=${key}`, token: key } }] };
  const redacted = redactTrialTelemetry(event);
  assert.ok(!JSON.stringify(redacted).includes(key));
  assert.match(redacted.request.url, /#return=\[redacted\]/);
  assert.ok(event.request.url.includes(key), "Sanitizing must not mutate the live page's return link.");
});

test("same-origin writes work when Next normalizes a loopback request URL", async () => {
  let calls = 0;
  const handle = createPronunciationProxy({ fetchImpl: async () => { calls++; return Response.json({ ok: true }); } });
  const url = "http://localhost:3191/api/practice?resource=return-link";
  const accepted = await handle(new Request(url, { method: "POST", headers: { Host: "[::1]:3191", Origin: "http://[::1]:3191" } }));
  assert.equal(accepted.status, 200);
  const denied = await handle(new Request(url, { method: "POST", headers: { Host: "[::1]:3191", Origin: "https://evil.test" } }));
  assert.equal(denied.status, 403); assert.equal(calls, 1);
});

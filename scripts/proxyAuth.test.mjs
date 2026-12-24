import assert from "node:assert/strict";
import test from "node:test";
import {
  AUTH_STATE,
  buildLoginRedirect,
  fetchSessionUser,
  needsSameSiteReload,
  sameSiteReloadPage,
} from "../lib/proxy-auth.mjs";

function response(status, data = {}) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => data,
  };
}

test("expired sessions redirect state for 401 and 403 only", async () => {
  for (const status of [401, 403]) {
    const result = await fetchSessionUser({
      cookieHeader: "speexify.sid=session",
      apiBase: "https://api.example.com",
      fetchImpl: async () => response(status),
    });
    assert.deepEqual(result, {state: AUTH_STATE.UNAUTHENTICATED, user: null});
  }
});

test("backend downtime is recoverable instead of looking unauthenticated", async () => {
  const transientFailures = [
    {
      name: "timeout",
      fetchImpl: () => new Promise(() => {}),
      timeoutMs: 20,
    },
    {
      name: "network error",
      fetchImpl: async () => { throw new Error("backend unreachable"); },
    },
    {
      name: "server error",
      fetchImpl: async () => response(503),
    },
  ];

  for (const failure of transientFailures) {
    const result = await fetchSessionUser({
      cookieHeader: "speexify.sid=session",
      apiBase: "https://api.example.com",
      ...failure,
    });
    assert.equal(result.state, AUTH_STATE.UNAVAILABLE, failure.name);
  }
});

test("healthy auth responses still identify the user", async () => {
  const result = await fetchSessionUser({
    cookieHeader: "speexify.sid=session",
    apiBase: "https://api.example.com",
    fetchImpl: async () => response(200, {user: {id: 7, role: "learner"}}),
  });
  assert.deepEqual(result, {
    state: AUTH_STATE.AUTHENTICATED,
    user: {id: 7, role: "learner"},
  });
});

test("login redirects preserve the original destination and query", () => {
  const redirect = buildLoginRedirect("https://speexify.com/dashboard?tab=upcoming", {
    pathname: "/dashboard",
    searchParams: new URLSearchParams("tab=upcoming"),
    isArabic: false,
  });

  assert.equal(redirect.pathname, "/login");
  assert.equal(redirect.searchParams.get("next"), "/dashboard?tab=upcoming");
});

test("a private page opened from another site loads once more from ours before anyone is sent to the login form", () => {
  const arriving = {method: "GET", hasSessionCookie: false, onPrivatePage: true, fetchSite: "cross-site", fetchMode: "navigate"};
  assert.equal(needsSameSiteReload(arriving), true);
  // The second load comes from our own page, so it can never go round again.
  assert.equal(needsSameSiteReload({...arriving, fetchSite: "same-origin"}), false);
  // Left alone: a cookie that did arrive, public pages, typed addresses and
  // apps' links ("none"), browsers that don't say, page data, and forms.
  for (const other of [
    {hasSessionCookie: true}, {onPrivatePage: false}, {fetchSite: "none"}, {fetchSite: "same-site"}, {fetchSite: null},
    {fetchMode: "cors"}, {fetchMode: "no-cors"}, {method: "POST"},
  ]) assert.equal(needsSameSiteReload({...arriving, ...other}), false, JSON.stringify(other));
});

test("the page in between keeps the whole address, also a #part, and runs under the site's own script rule", () => {
  const html = sameSiteReloadPage("abc123");
  const script = html.match(/<script nonce="abc123">(.+)<\/script>/)[1];
  const steps = [];
  const location = {href: "https://www.speexify.com/dashboard/sessions/42?tab=1#lesson", replace: (to) => steps.push(`load ${to}`)};
  new Function("location", "history", script)(location, {replaceState: (_state, _title, url) => { steps.push(`aside ${url}`); location.href = "https://www.speexify.com/"; }});
  assert.deepEqual(steps, ["aside /", "load https://www.speexify.com/dashboard/sessions/42?tab=1#lesson"]);
});

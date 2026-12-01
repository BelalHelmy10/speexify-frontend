import test from "node:test";
import assert from "node:assert/strict";
import { findVideoAssets, isVideoAsset, preloadVideoCall, resetVideoCallPreload } from "../lib/videoCallAssets.mjs";

const DOMAIN = "meet.speexify.com";
const PAGE = '<script src="libs/lib-jitsi-meet.min.js?v=8957"></script><script src="libs/app.bundle.min.js?v=8957"></script>';
const URLS = [`https://${DOMAIN}/libs/lib-jitsi-meet.min.js?v=8957`, `https://${DOMAIN}/libs/app.bundle.min.js?v=8957`];

test("the exact versioned addresses come from the video server's page", () => {
  assert.deepEqual(findVideoAssets(PAGE, DOMAIN), URLS);
  assert.deepEqual(findVideoAssets("<html>maintenance</html>", DOMAIN), []);
  assert.deepEqual(findVideoAssets(PAGE.replace("app.bundle", "other"), DOMAIN), [], "both or neither");
  assert.deepEqual(findVideoAssets(PAGE.replaceAll("?v=8957", '?v=1&x="y'), DOMAIN), []);
  assert.throws(() => findVideoAssets(PAGE, "evil.example/path"));
});

test("only the call's own files can be downloaded", () => {
  for (const url of URLS) assert.equal(isVideoAsset(url, DOMAIN), true);
  for (const url of [
    URLS[0].replace(DOMAIN, "evil.example"),
    URLS[0].replace("https:", "http:"),
    URLS[0].replace("?v=8957", ""),
    `https://${DOMAIN}/libs/other.js?v=1`,
    "not a url",
    null,
  ]) assert.equal(isVideoAsset(url, DOMAIN), false, String(url));
});

function browser({ urls = URLS, ok = true, prefetch = true, saveData = false } = {}) {
  const added = [];
  const fetched = [];
  return {
    added,
    fetched,
    navigator: { connection: { saveData } },
    document: {
      createElement: () => ({ relList: { supports: () => prefetch } }),
      head: { appendChild: (link) => added.push(link) },
    },
    fetch: async (url, options) => {
      fetched.push({ url, options });
      return { ok, status: ok ? 200 : 500, json: async () => ({ urls }), blob: async () => {} };
    },
  };
}

test("files are downloaded once per page, and never from anywhere else", async () => {
  resetVideoCallPreload();
  const page = browser({ urls: [...URLS, "https://evil.example/libs/app.bundle.min.js?v=1"] });
  assert.equal(await preloadVideoCall({ domain: DOMAIN, environment: page }), true);
  assert.deepEqual(page.added.map((link) => link.href), URLS);
  assert.ok(page.added.every((link) => link.rel === "prefetch" && link.as === "script"));
  assert.equal(await preloadVideoCall({ domain: DOMAIN, environment: page }), false);
  assert.equal(page.added.length, 2);
});

test("browsers without prefetch download the files normally", async () => {
  resetVideoCallPreload();
  const page = browser({ prefetch: false });
  await preloadVideoCall({ domain: DOMAIN, environment: page });
  assert.equal(page.added.length, 0);
  assert.deepEqual(page.fetched.slice(1).map(({ url, options }) => [url, options.mode]), URLS.map((url) => [url, "no-cors"]));
});

test("it respects data saving, and a failure is harmless and can be retried", async () => {
  resetVideoCallPreload();
  const saving = browser({ saveData: true });
  assert.equal(await preloadVideoCall({ domain: DOMAIN, environment: saving }), false);
  assert.equal(saving.fetched.length, 0);

  assert.equal(await preloadVideoCall({ domain: DOMAIN, environment: browser({ ok: false }) }), false);
  assert.equal(await preloadVideoCall({ domain: DOMAIN, environment: browser({ urls: [] }) }), false);
  assert.equal(await preloadVideoCall({ domain: DOMAIN, environment: browser() }), true);
});

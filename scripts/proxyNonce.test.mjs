import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const { NextRequest } = createRequire(import.meta.url)("next/server");

// proxy.js uses the "@/" alias, which plain Node cannot resolve.
async function loadProxy() {
  const dir = await mkdtemp(path.join(tmpdir(), "speexify-proxy-"));
  try {
    const source = (await readFile(path.join(root, "proxy.js"), "utf8"))
      .replace('"next/server"', JSON.stringify(pathToFileURL(path.join(root, "node_modules/next/server.js")).href))
      .replace(/"@\/([^"]+)"/g, (_, file) => JSON.stringify(pathToFileURL(path.join(root, file)).href));
    const file = path.join(dir, "proxy.mjs");
    await writeFile(file, source);
    return (await import(pathToFileURL(file).href)).proxy;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("Next.js and the browser receive the same script nonce", async () => {
  const proxy = await loadProxy();
  for (const page of ["/", "/ar", "/login", "/trial-booking"]) {
    const response = await proxy(new NextRequest(`https://www.speexify.com${page}`, {
      headers: { "content-security-policy": "script-src 'nonce-from-visitor'" },
    }));
    const browserPolicy = response.headers.get("content-security-policy");
    const nonce = browserPolicy.match(/script-src[^;]*'nonce-([^']+)'/)?.[1];
    assert.ok(nonce, `${page} has a nonce`);
    // Next.js stamps its inline scripts from the policy on the request; if it is
    // missing, the browser blocks them and the page stays on "Loading…".
    assert.equal(response.headers.get("x-middleware-request-content-security-policy"), browserPolicy);
    assert.equal(response.headers.get("x-middleware-request-x-nonce"), nonce);
  }
});

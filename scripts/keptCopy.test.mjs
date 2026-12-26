import assert from "node:assert/strict";
import test from "node:test";
import { createKeptCopy } from "../lib/keptCopy.mjs";

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test("the kept copy is served at once and renewed in the background", async () => {
  let clock = 1000;
  let version = 0;
  const get = createKeptCopy({ load: async () => `v${(version += 1)}`, freshMs: 60, maxStaleMs: 600, now: () => clock });
  assert.deepEqual(await Promise.all([get(), get()]), ["v1", "v1"]); // two visitors, one fetch
  clock += 59;
  assert.equal(await get(), "v1");
  assert.equal(version, 1);
  clock += 10;
  assert.equal(await get(), "v1"); // served now, renewed behind it
  await settle();
  assert.equal(await get(), "v2");
  clock += 700;
  assert.equal(await get(), "v3"); // too old to show: wait for the new one
});

test("a failed fetch falls back to the old copy, and only throws without one", async () => {
  let clock = 1000;
  let broken = true;
  const get = createKeptCopy({
    load: async () => {
      if (broken) throw new Error("down");
      return "library";
    },
    freshMs: 60,
    maxStaleMs: 600,
    now: () => clock,
  });
  await assert.rejects(get, /down/);
  broken = false;
  assert.equal(await get(), "library");
  broken = true;
  clock += 100;
  assert.equal(await get(), "library");
  await settle();
  clock += 5000;
  assert.equal(await get(), "library");
});

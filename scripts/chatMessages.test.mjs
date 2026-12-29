import assert from "node:assert/strict";
import test from "node:test";
import { fetchAfter, mergeMessages } from "../lib/chatMessages.mjs";

const ids = (list) => list.map((m) => m.id);

test("a message missed while offline is still fetched after a newer one arrives", async () => {
  const server = [1, 2, 3, 4].map((id) => ({ id }));
  const fetchPage = async (after) => ({ items: server.filter((m) => m.id > after), hasMore: false, conversation: { unread: 1 } });
  // On screen: 1 from the first page. 2 was missed; 3 is my own and 4 came live.
  let shown = mergeMessages([{ id: 1 }], [{ id: 3 }]);
  shown = mergeMessages(shown, [{ id: 4 }]);
  const synced = await fetchAfter(fetchPage, 1);
  assert.deepEqual(ids(mergeMessages(shown, synced.items)), [1, 2, 3, 4]);
  assert.equal(synced.after, 4);
});

test("a long absence is fetched page by page", async () => {
  const server = Array.from({ length: 70 }, (_, i) => ({ id: i + 1 }));
  const calls = [];
  const result = await fetchAfter(async (after) => {
    calls.push(after);
    const rest = server.filter((m) => m.id > after);
    return { items: rest.slice(0, 30), hasMore: rest.length > 30 };
  }, 0);
  assert.equal(result.items.length, 70);
  assert.deepEqual(calls, [0, 30, 60]);
});

test("a sending copy is replaced by the real message however it arrives, once", () => {
  const sending = { id: Number.MAX_SAFE_INTEGER, clientId: "abc", pending: true };
  const other = { id: Number.MAX_SAFE_INTEGER, clientId: "def", failed: true };
  const merged = mergeMessages([{ id: 1 }, sending, other], [{ id: 2, clientId: "abc" }]);
  assert.deepEqual(merged.map((m) => m.clientId || m.id), [1, "abc", "def"]);
  assert.equal(mergeMessages(merged, [{ id: 2, clientId: "abc" }]).length, 3);
});

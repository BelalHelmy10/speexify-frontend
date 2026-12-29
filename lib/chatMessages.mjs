// Putting a conversation's messages in order, whichever way they arrived: a
// page from the server, a live event, or the copy shown while sending.

const waiting = (m) => Boolean(m.pending || m.failed);

/** Adds messages, replacing the same ones, with unsent ones kept last. */
export function mergeMessages(current, incoming) {
  const byId = new Map(current.filter((m) => !waiting(m)).map((m) => [m.id, m]));
  const arrived = new Set();
  for (const message of incoming) {
    byId.set(message.id, message);
    if (message.clientId) arrived.add(message.clientId);
  }
  const confirmed = [...byId.values()].sort((a, b) => a.id - b.id);
  // A message still marked "sending" (or even "failed") that turns out to have
  // reached the server is shown once, as sent.
  return [...confirmed, ...current.filter((m) => waiting(m) && !arrived.has(m.clientId))];
}

/**
 * Fetches everything after `from`, page by page. Only what the server returns
 * here moves the marker, never a live event or an own message: those can
 * arrive while an earlier one was missed, and that one must still be fetched.
 */
export async function fetchAfter(fetchPage, from, { maxPages = 20 } = {}) {
  let after = from;
  const items = [];
  let conversation = null;
  for (let page = 0; page < maxPages; page += 1) {
    const data = await fetchPage(after);
    conversation = data.conversation || conversation;
    const got = data.items || [];
    items.push(...got);
    if (got.length) after = Math.max(after, got[got.length - 1].id);
    if (!data.hasMore || !got.length) break;
  }
  return { items, after, conversation };
}

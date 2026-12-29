// One Server-Sent Events connection that always comes back.
//
// A browser's EventSource retries by itself only after a dropped connection.
// When the server answers with an error (a deploy, a restart, a timeout at the
// proxy) it gives up for good. And when the server restarts behind the website's
// proxy, or a laptop sleeps, it sits "open" on a dead connection without any
// error. Both used to leave a page silent until it was reloaded. This reopens
// it in both cases; the server says "connected" on every new
// connection, so listeners know to fetch what they missed.

const CLOSED = 2;
export const RETRY_MIN_MS = 2_000;
export const RETRY_MAX_MS = 60_000;
// The server sends "ping" every 25 seconds.
export const SILENT_MS = 58_000;
const CHECK_EVERY_MS = 10_000;

/** How long to wait before try number `attempt` (0 = the first), with some spread. */
export function retryDelay(attempt, random = Math.random) {
  const base = Math.min(RETRY_MAX_MS, RETRY_MIN_MS * 2 ** Math.min(attempt, 10));
  return Math.round(base * (0.75 + random() * 0.5));
}

export function createLiveStream({
  url,
  onEvent,
  EventSourceClass = globalThis.EventSource,
  win = globalThis.window,
  doc = globalThis.document,
  now = () => Date.now(),
} = {}) {
  const names = new Set();
  let source = null;
  let attempts = 0;
  let retryTimer = null;
  let lastSignal = now();
  let stopped = false;

  const listen = (name) => {
    source.addEventListener(name, (event) => {
      lastSignal = now();
      attempts = 0;
      if (!names.has(name)) return;
      let data;
      try {
        data = JSON.parse(event.data || "{}");
      } catch {
        return; // ignore malformed payloads
      }
      onEvent(data, name);
    });
  };

  const open = () => {
    clearTimeout(retryTimer);
    retryTimer = null;
    source?.close();
    lastSignal = now();
    source = new EventSourceClass(url, { withCredentials: true });
    const mine = source;
    for (const name of new Set([...names, "ping", "connected"])) listen(name);
    source.onerror = () => {
      if (stopped || mine !== source || source.readyState !== CLOSED || retryTimer) return;
      retryTimer = setTimeout(open, retryDelay(attempts));
      attempts += 1;
    };
  };

  // Back on this tab, or back online: don't sit out the wait.
  const checkNow = () => {
    if (stopped || doc?.visibilityState === "hidden") return;
    if (retryTimer || source.readyState === CLOSED || now() - lastSignal > SILENT_MS) open();
  };

  open();
  const checker = setInterval(checkNow, CHECK_EVERY_MS);
  doc?.addEventListener?.("visibilitychange", checkNow);
  win?.addEventListener?.("online", checkNow);

  return {
    /** Starts passing on events with this name. */
    add(name) {
      if (names.has(name)) return;
      names.add(name);
      if (name !== "ping" && name !== "connected") listen(name);
    },
    close() {
      stopped = true;
      clearTimeout(retryTimer);
      clearInterval(checker);
      doc?.removeEventListener?.("visibilitychange", checkNow);
      win?.removeEventListener?.("online", checkNow);
      source.close();
    },
  };
}

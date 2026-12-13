// Like setInterval, but only while the tab is visible. Every poll of the API
// costs Redis commands on the backend (the session is read and refreshed), and
// tabs left open in the background were a large share of that. When the tab
// comes back into view the callback runs once straight away, then resumes.
// Returns a function that stops the interval.
export function setVisibleInterval(callback, delayMs, { doc = globalThis.document } = {}) {
  let timer = null;
  const isVisible = () => !doc || doc.visibilityState !== "hidden";

  const start = () => {
    if (timer === null) timer = setInterval(callback, delayMs);
  };
  const pause = () => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };
  const onVisibilityChange = () => {
    if (!isVisible()) {
      pause();
      return;
    }
    if (timer === null) {
      callback();
      start();
    }
  };

  if (isVisible()) start();
  doc?.addEventListener?.("visibilitychange", onVisibilityChange);

  return () => {
    pause();
    doc?.removeEventListener?.("visibilitychange", onVisibilityChange);
  };
}

// lib/keptCopy.mjs
//
// The materials library takes seconds to fetch and changes a few times a day.
// This keeps one copy per server: people get it at once, and when it is no
// longer fresh it is renewed in the background for the next visitor.
export function createKeptCopy({ load, freshMs, maxStaleMs, store = {}, now = Date.now }) {
  const copy = store;
  copy.data ??= null;
  copy.fetchedAt ??= 0;
  copy.inflight ??= null;

  function refresh() {
    copy.inflight ||= Promise.resolve()
      .then(load)
      .then((data) => {
        copy.data = data;
        copy.fetchedAt = now();
        return data;
      })
      .finally(() => {
        copy.inflight = null;
      });
    return copy.inflight;
  }

  return async function get() {
    const age = now() - copy.fetchedAt;
    if (copy.data && age < freshMs) return copy.data;
    if (copy.data && age < maxStaleMs) {
      void refresh().catch(() => {});
      return copy.data;
    }
    try {
      return await refresh();
    } catch (error) {
      // An old library is better than none.
      if (copy.data) return copy.data;
      throw error;
    }
  };
}

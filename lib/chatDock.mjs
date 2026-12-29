// What the Messages dock has open: the list, and one small window per person.
// A plain store, so a "Message" button anywhere can open a window and the dock
// keeps its windows while moving between pages (and after a reload).

export const MAX_WINDOWS = 3;
const EMPTY = Object.freeze({ mounted: false, listOpen: false, windows: [] });
const listeners = new Set();
let state = EMPTY;
let owner = null;

const storageKey = (userId) => `spx-chat-dock:${userId}`;

function storage() {
  try {
    return globalThis.sessionStorage || null;
  } catch {
    return null; // blocked by the browser
  }
}

function set(next) {
  state = next;
  if (owner) {
    try {
      storage()?.setItem(storageKey(owner), JSON.stringify({
        listOpen: state.listOpen,
        windows: state.windows.map(({ personId, minimized }) => ({ personId, minimized })),
      }));
    } catch { /* full or blocked: only the reload memory is lost */ }
  }
  listeners.forEach((listener) => listener());
}

export const chatDock = {
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get: () => state,
  empty: () => EMPTY,

  /** The dock is on the page for this person. `restore` brings back what was open. */
  mount(userId, { restore = true } = {}) {
    owner = userId;
    let saved = null;
    if (restore) {
      try { saved = JSON.parse(storage()?.getItem(storageKey(userId)) || "null"); } catch { /* start closed */ }
    }
    const windows = (Array.isArray(saved?.windows) ? saved.windows : [])
      .filter((w) => Number.isSafeInteger(w?.personId) && w.personId > 0)
      .slice(0, MAX_WINDOWS)
      .map((w) => ({ personId: w.personId, minimized: Boolean(w.minimized), sessionId: null }));
    set({ mounted: true, listOpen: Boolean(saved?.listOpen), windows });
  },
  /** Leaves the saved state alone, so it comes back on the next page with a dock. */
  unmount() {
    owner = null;
    set(EMPTY);
  },

  toggleList: () => set({ ...state, listOpen: !state.listOpen }),
  setList: (listOpen) => set({ ...state, listOpen }),

  /**
   * Opens (or brings back) the window for a person. Returns false when there
   * is no dock on this page, so a link can do its normal thing instead.
   */
  open(personId, { sessionId = null, max = MAX_WINDOWS } = {}) {
    if (!state.mounted || !personId) return false;
    const existing = state.windows.find((w) => w.personId === personId);
    if (existing) {
      // It stays where it is: windows that jump around are hard to follow.
      set({ ...state, windows: state.windows.map((w) => (w === existing ? { ...w, minimized: false, sessionId: sessionId ?? w.sessionId, focus: (w.focus || 0) + 1 } : w)) });
    } else {
      set({ ...state, windows: [{ personId, sessionId, minimized: false, focus: 1 }, ...state.windows].slice(0, Math.max(1, max)) });
    }
    return true;
  },
  minimize(personId, minimized = true) {
    set({ ...state, windows: state.windows.map((w) => (w.personId === personId ? { ...w, minimized } : w)) });
  },
  close(personId) {
    set({ ...state, windows: state.windows.filter((w) => w.personId !== personId) });
  },
};

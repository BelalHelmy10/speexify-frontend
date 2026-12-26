// Files opened in this lesson, newest first, for as long as the tab is open.
const RECENT_LIMIT = 6;
const recentStorageKey = (sessionId) =>
  `speexify_classroom_recent_${sessionId}`;

export function loadRecentResourceIds(sessionId) {
  if (typeof window === "undefined" || !sessionId) return [];
  try {
    const raw = sessionStorage.getItem(recentStorageKey(sessionId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, RECENT_LIMIT) : [];
  } catch {
    return [];
  }
}

export function pushRecentResourceId(sessionId, resourceId) {
  if (typeof window === "undefined" || !sessionId || !resourceId) return [];
  try {
    const current = loadRecentResourceIds(sessionId);
    const next = [resourceId, ...current.filter((id) => id !== resourceId)].slice(
      0,
      RECENT_LIMIT
    );
    sessionStorage.setItem(recentStorageKey(sessionId), JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

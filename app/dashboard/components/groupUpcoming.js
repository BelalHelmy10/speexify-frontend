// Splits upcoming sessions into Today / Tomorrow / Next 7 days / Later,
// counted in the viewer's own timezone. Groups keep the order they came in.

const DAY_MS = 24 * 60 * 60 * 1000;

function dayNumber(date, timezone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone || undefined,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day")) / DAY_MS;
}

export const UPCOMING_GROUPS = ["today", "tomorrow", "week", "later"];

export function groupUpcoming(sessions, timezone, now = new Date()) {
  let today;
  try {
    today = dayNumber(now, timezone);
  } catch {
    timezone = undefined;
    today = dayNumber(now, timezone);
  }
  const groups = Object.fromEntries(UPCOMING_GROUPS.map((key) => [key, []]));
  for (const session of sessions || []) {
    const start = new Date(session?.startAt);
    const ahead = Number.isNaN(start.getTime()) ? 99 : dayNumber(start, timezone) - today;
    // A session already running started "today" or earlier.
    const key = ahead <= 0 ? "today" : ahead === 1 ? "tomorrow" : ahead < 7 ? "week" : "later";
    groups[key].push(session);
  }
  return UPCOMING_GROUPS.map((key) => ({ key, sessions: groups[key] })).filter((g) => g.sessions.length);
}

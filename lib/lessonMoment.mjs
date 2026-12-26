// lib/lessonMoment.mjs
//
// When a lesson is, the way people say it: now, today, tomorrow, or the day.
function dayNumber(date, timeZone) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date);
  const get = (type) => Number(parts.find((part) => part.type === type).value);
  return Date.UTC(get("year"), get("month") - 1, get("day")) / 86400000;
}

/** Returns { kind: "now" | "today" | "tomorrow" | "day", time, day }, or null. */
export function lessonMoment(startAt, { timeZone, intlLocale = "en-US", now = new Date() } = {}) {
  const start = new Date(startAt);
  if (!startAt || Number.isNaN(start.getTime())) return null;
  const zone = timeZone || undefined;
  const time = new Intl.DateTimeFormat(intlLocale, { timeZone: zone, hour: "numeric", minute: "2-digit", hour12: true }).format(start);
  const days = dayNumber(start, zone) - dayNumber(now, zone);
  const day = new Intl.DateTimeFormat(
    intlLocale,
    days < 7 ? { timeZone: zone, weekday: "long" } : { timeZone: zone, weekday: "short", day: "numeric", month: "short" }
  ).format(start);
  const kind = start <= now ? "now" : days <= 0 ? "today" : days === 1 ? "tomorrow" : "day";
  return { kind, time, day };
}

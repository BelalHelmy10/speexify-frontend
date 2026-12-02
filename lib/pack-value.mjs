// Pack facts shared by the packages, home, login, signup and checkout pages.
// Prices always come from the backend catalog; nothing here sets a price.

/** "4 sessions" / "4 جلسات" / "12 جلسة" with correct plural forms. */
export function formatSessionCount(count, locale = "en") {
  if (locale !== "ar") return `${count} ${count === 1 ? "session" : "sessions"}`;
  if (count === 1) return "جلسة واحدة";
  if (count === 2) return "جلستين";
  return `${count} ${count >= 3 && count <= 10 ? "جلسات" : "جلسة"}`;
}

/**
 * How much a pack saves compared with buying the same number of sessions at
 * the base pack's per-session rate. Returns null when there is nothing to show.
 */
export function getPackSaving(plan, basePlan) {
  const total = plan?.pricing?.displayAmount;
  const baseTotal = basePlan?.pricing?.displayAmount;
  const currency = plan?.pricing?.displayCurrency;
  if (
    !(total > 0) ||
    !(baseTotal > 0) ||
    !plan.sessionsPerPack ||
    !basePlan.sessionsPerPack ||
    currency !== basePlan.pricing.displayCurrency
  ) {
    return null;
  }

  const atBaseRate = (baseTotal / basePlan.sessionsPerPack) * plan.sessionsPerPack;
  const displayAmount = Math.round(atBaseRate - total);
  return displayAmount > 0 ? { displayAmount, displayCurrency: currency } : null;
}

/** Cheapest priced plan, or null while prices are unavailable. */
export function getLowestPricedPlan(plans) {
  return plans.reduce((lowest, plan) => {
    const amount = plan?.pricing?.displayAmount;
    if (!(amount > 0)) return lowest;
    return !lowest || amount < lowest.pricing.displayAmount ? plan : lowest;
  }, null);
}

export function getPlanFormat(planId) {
  if (String(planId || "").startsWith("1on1-")) return "1on1";
  if (String(planId || "").startsWith("group-")) return "group";
  return null;
}

/** The pack a visitor chose, read from the login/signup `next` path. */
export function readCheckoutPlanId(nextPath) {
  if (typeof nextPath !== "string" || !nextPath.startsWith("/") || nextPath.startsWith("//")) {
    return "";
  }
  try {
    const url = new URL(nextPath, "https://speexify.local");
    if (url.origin !== "https://speexify.local") return "";
    if (!/^(?:\/ar)?\/checkout\/?$/.test(url.pathname)) return "";
    const planId = url.searchParams.get("planId") || "";
    return /^(?:1on1|group)-\d{1,3}$/.test(planId) ? planId : "";
  } catch {
    return "";
  }
}

/**
 * Session lengths every pack in a format offers, shortest first. The backend
 * lists them per pack (`sessionLengths`); an empty list means no choice.
 */
export function getSessionLengths(plans) {
  const lists = plans.map((plan) => plan?.sessionLengths || []);
  if (!lists.length || lists.some((list) => list.length < 2)) return [];
  return lists[0].filter((m) => lists.every((list) => list.includes(m))).sort((a, b) => a - b);
}

/** The pack's coaching time split into sessions of `minutes`. */
export function getSessionsForLength(plan, minutes) {
  const base = plan?.durationMin;
  const sessions = plan?.sessionsPerPack;
  if (!minutes || !base || minutes === base) return sessions;
  const split = (sessions * base) / minutes;
  return Number.isInteger(split) ? split : sessions;
}

/** A length from a link, kept only when the pack really offers it. */
export function readSessionLength(value, lengths) {
  const minutes = Number(value);
  return Array.isArray(lengths) && lengths.includes(minutes) ? minutes : null;
}

/**
 * Translation key and values for a pack's title at a session count, e.g.
 * "24 one-on-one sessions" when 12 hour-long sessions are split in two.
 */
export function packTitleKey(planId, sessions, packSessions, locale = "en") {
  if (sessions === packSessions || getPlanFormat(planId) !== "1on1") {
    return [`plan_${planId}_title`, {}];
  }
  return ["plan_1on1_count_title", { count: sessions, sessions: formatSessionCount(sessions, locale) }];
}

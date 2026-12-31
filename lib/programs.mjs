// Programs are sold stage by stage: A0, then A1.1 and A1.2, A2.1 and A2.2,
// and so on to C1.2. Each stage is 12 units of the curriculum. Following
// Cambridge English's guided learning hours, a stage at Beginner and
// Elementary takes 24 sessions (2 a unit) and from Intermediate up it takes
// 48 (4 a unit). Starter (A0) is a short 12-session stage.
//
// Learners pay Speexify directly, at once or in 2, 3, 4 or 6 payments.
// Splitting never changes the price, it only divides it. Each payment covers
// a block of sessions and is due before that block starts, so the last one is
// always paid before the stage ends, whatever the pace. Stages can't be bought online yet: a learner starts one
// by WhatsApp, so these prices are the quote the team honours. When stage
// checkout is built, they move to the backend catalog, like the packs'.

export const FORMATS = Object.freeze({
  "1on1": Object.freeze({ id: "1on1", minutes: 60 }),
  group: Object.freeze({ id: "group", minutes: 90 }),
});

// The price of one session, by the visitor's country. Countries not listed
// pay the Egyptian price. The Gulf rows are launch prices; the packs' prices
// for the same countries live in the backend (src/config/regionalPrices.js).
// Every row divides into 2, 3, 4 and 6 payments without rounding, except the
// Egyptian group price.
const PRICES = Object.freeze({
  EG: Object.freeze({ currency: "EGP", ar: "جنيه", "1on1": 220, group: 157.5 }),
  SA: Object.freeze({ currency: "SAR", ar: "ريال", "1on1": 52, group: 33 }),
  AE: Object.freeze({ currency: "AED", ar: "درهم", "1on1": 57, group: 37 }),
  KW: Object.freeze({ currency: "KWD", ar: "دينار", "1on1": 4.25, group: 2.75 }),
  QA: Object.freeze({ currency: "QAR", ar: "ريال", "1on1": 55, group: 35 }),
  OM: Object.freeze({ currency: "OMR", ar: "ريال", "1on1": 4.5, group: 3 }),
  BH: Object.freeze({ currency: "BHD", ar: "دينار", "1on1": 4.5, group: 3 }),
});

export const PRICED_COUNTRIES = Object.freeze(Object.keys(PRICES));

function pricesFor(country) {
  const code = String(country || "").toUpperCase();
  return Object.hasOwn(PRICES, code) ? PRICES[code] : PRICES.EG;
}

/** The currency as it reads beside an amount: "SAR", «ريال». */
export function currencyLabel(country, locale = "en") {
  const prices = pricesFor(country);
  return locale === "ar" ? prices.ar : prices.currency;
}

/** Pounds stay whole; other currencies keep their fractions (12.75 KWD). */
function roundMoney(amount, currency) {
  return currency === "EGP" ? Math.round(amount) : Math.round(amount * 100) / 100;
}

export const PACES = Object.freeze([
  Object.freeze({ id: "light", perWeek: 1 }),
  Object.freeze({ id: "standard", perWeek: 2 }),
  Object.freeze({ id: "fast", perWeek: 3 }),
]);

/**
 * How many times a learner can pay for a stage: 1 is all at once. Every
 * option divides 12, 24 and 48 sessions into equal blocks (5 would not).
 */
export const PAYMENT_OPTIONS = Object.freeze([1, 2, 3, 4, 6]);
// Start on the full price: visitors took a single instalment for the total.
export const DEFAULT_PAYMENTS = 1;

const STAGE_SESSIONS = Object.freeze({
  starter: 12,
  beginner: 24,
  elementary: 24,
  intermediate: 48,
  upper: 48,
  advanced: 48,
});

export const LEVELS = Object.freeze([
  Object.freeze({ id: "starter", cefr: "A0", stages: Object.freeze(["A0"]) }),
  Object.freeze({ id: "beginner", cefr: "A1", stages: Object.freeze(["A1.1", "A1.2"]) }),
  Object.freeze({ id: "elementary", cefr: "A2", stages: Object.freeze(["A2.1", "A2.2"]) }),
  Object.freeze({ id: "intermediate", cefr: "B1", stages: Object.freeze(["B1.1", "B1.2"]) }),
  Object.freeze({ id: "upper", cefr: "B2", stages: Object.freeze(["B2.1", "B2.2"]) }),
  Object.freeze({ id: "advanced", cefr: "C1", stages: Object.freeze(["C1.1", "C1.2"]) }),
]);

/** Every stage in order. `number` is 1 or 2 within its level (null for A0). */
export const STAGES = Object.freeze(
  LEVELS.flatMap((level) =>
    level.stages.map((id, index) =>
      Object.freeze({
        id,
        levelId: level.id,
        number: level.stages.length > 1 ? index + 1 : null,
        sessions: STAGE_SESSIONS[level.id],
      }),
    ),
  ),
);

export function findLevel(id) {
  return LEVELS.find((level) => level.id === id) || null;
}

export function findStage(id) {
  return STAGES.find((stage) => stage.id === id) || null;
}

export function stagesOf(levelId) {
  return STAGES.filter((stage) => stage.levelId === levelId);
}

export function findPace(id) {
  return PACES.find((pace) => pace.id === id) || PACES[1];
}

/** Sessions in the whole level: both of its stages. */
export function levelSessions(level) {
  return level.stages.length * STAGE_SESSIONS[level.id];
}

/** Weeks the whole level takes at a pace (2 a week unless given). */
export function levelWeeks(level, perWeek = 2) {
  return levelSessions(level) / perWeek;
}

/**
 * Everything the price card shows for one stage, format, pace and number of
 * payments. The total never changes with the number of payments: it is only
 * split into equal parts, one before each equal block of sessions.
 */
export function quoteStage({ stageId, formatId = "1on1", paceId = "standard", payments = DEFAULT_PAYMENTS, country = "EG" } = {}) {
  const prices = pricesFor(country);
  const stage = findStage(stageId) || findStage("A2.1");
  const format = FORMATS[formatId] || FORMATS["1on1"];
  const perWeek = findPace(paceId).perWeek;
  const count = PAYMENT_OPTIONS.includes(payments) ? payments : DEFAULT_PAYMENTS;
  const sessions = stage.sessions;
  const total = roundMoney(sessions * prices[format.id], prices.currency);

  return {
    stageId: stage.id,
    levelId: stage.levelId,
    formatId: format.id,
    minutes: format.minutes,
    sessions,
    perWeek,
    weeks: sessions / perWeek,
    payments: count,
    perPayment: roundMoney(total / count, prices.currency),
    sessionsPerPayment: sessions / count,
    weeksPerPayment: sessions / count / perWeek,
    total,
    currency: prices.currency,
  };
}

/** The smallest Egyptian payment for a 24-session stage. */
export function lowestPayment() {
  const most = Math.max(...PAYMENT_OPTIONS);
  return Math.min(...Object.values(FORMATS).map((format) => Math.round((24 * PRICES.EG[format.id]) / most)));
}

/** "6 weeks" stays in weeks; whole months (4 weeks each) become months. */
export function durationParts(weeks) {
  if (weeks >= 44) return { unit: "year", count: Math.round(weeks / 48) };
  if (weeks % 4 === 0) return { unit: "months", count: weeks / 4 };
  return { unit: "weeks", count: weeks };
}

/** The number alone; the page's text adds the currency beside it. */
export function formatAmount(amount, locale = "en") {
  const value = Number(amount) || 0;
  return new Intl.NumberFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-US", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}

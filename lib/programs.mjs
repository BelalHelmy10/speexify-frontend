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
  "1on1": Object.freeze({ id: "1on1", minutes: 60, perSession: 220 }),
  group: Object.freeze({ id: "group", minutes: 90, perSession: 157.5 }),
});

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
export const DEFAULT_PAYMENTS = 3;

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
export function quoteStage({ stageId, formatId = "1on1", paceId = "standard", payments = DEFAULT_PAYMENTS } = {}) {
  const stage = findStage(stageId) || findStage("A2.1");
  const format = FORMATS[formatId] || FORMATS["1on1"];
  const perWeek = findPace(paceId).perWeek;
  const count = PAYMENT_OPTIONS.includes(payments) ? payments : DEFAULT_PAYMENTS;
  const sessions = stage.sessions;
  const total = Math.round(sessions * format.perSession);

  return {
    stageId: stage.id,
    levelId: stage.levelId,
    formatId: format.id,
    minutes: format.minutes,
    sessions,
    perWeek,
    weeks: sessions / perWeek,
    payments: count,
    perPayment: Math.round(total / count),
    sessionsPerPayment: sessions / count,
    weeksPerPayment: sessions / count / perWeek,
    total,
  };
}

/** The smallest payment for a 24-session stage, for "pay in parts from …". */
export function lowestPayment() {
  const most = Math.max(...PAYMENT_OPTIONS);
  return Math.min(...Object.values(FORMATS).map((format) => Math.round((24 * format.perSession) / most)));
}

/** "6 weeks" stays in weeks; whole months (4 weeks each) become months. */
export function durationParts(weeks) {
  if (weeks >= 44) return { unit: "year", count: Math.round(weeks / 48) };
  if (weeks % 4 === 0) return { unit: "months", count: weeks / 4 };
  return { unit: "weeks", count: weeks };
}

export function formatEgp(amount, locale = "en") {
  const value = Number(amount) || 0;
  return new Intl.NumberFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-US", {
    maximumFractionDigits: 0,
  }).format(value);
}

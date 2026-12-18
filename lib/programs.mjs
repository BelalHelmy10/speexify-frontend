// Programs: 24 sessions each. At Beginner and Elementary one program covers
// one 12-unit stage of the curriculum (2 sessions a unit); from Intermediate up
// a stage takes two programs. This follows Cambridge English's guided learning
// hours per level.
//
// Programs can't be bought online yet: a learner starts one by WhatsApp and
// pays Speexify directly, monthly or at once. So these prices are the quote
// the team honours. When program checkout is built, they move to the backend
// catalog, like the packs' prices.

export const PROGRAM_SESSIONS = 24;

export const FORMATS = Object.freeze({
  "1on1": Object.freeze({ id: "1on1", minutes: 60, monthlyPerSession: 245, atOncePerSession: 220 }),
  group: Object.freeze({ id: "group", minutes: 90, monthlyPerSession: 175, atOncePerSession: 157.5, perWeek: 2 }),
});

export const PACES = Object.freeze([
  Object.freeze({ id: "light", perWeek: 1 }),
  Object.freeze({ id: "standard", perWeek: 2 }),
  Object.freeze({ id: "fast", perWeek: 3 }),
]);

// `programs` is how many 24-session programs the whole level takes.
export const LEVELS = Object.freeze([
  Object.freeze({ id: "starter", cefr: "A0", stages: ["A0"], programs: 0.5, groups: false }),
  Object.freeze({ id: "beginner", cefr: "A1", stages: ["A1.1", "A1.2"], programs: 2, groups: true }),
  Object.freeze({ id: "elementary", cefr: "A2", stages: ["A2.1", "A2.2"], programs: 2, groups: true }),
  Object.freeze({ id: "intermediate", cefr: "B1", stages: ["B1.1", "B1.2"], programs: 4, groups: true }),
  Object.freeze({ id: "upper", cefr: "B2", stages: ["B2.1", "B2.2"], programs: 4, groups: true }),
  Object.freeze({ id: "advanced", cefr: "C1", stages: ["C1.1", "C1.2"], programs: 4, groups: true }),
]);

export function findLevel(id) {
  return LEVELS.find((level) => level.id === id) || null;
}

export function findPace(id) {
  return PACES.find((pace) => pace.id === id) || PACES[1];
}

/** Sessions in one program of this level: Starter is half a program. */
export function programSessions(level) {
  return level?.id === "starter" ? PROGRAM_SESSIONS / 2 : PROGRAM_SESSIONS;
}

/** Whether this level can be taken in this format (no Starter groups). */
export function formatAvailable(level, formatId) {
  return formatId !== "group" || !level || level.groups;
}

/**
 * Everything the price card shows for one choice of level, format and pace.
 * Paying monthly splits the program into one instalment per 4 weeks; a
 * program that ends within 4 weeks can only be paid at once.
 */
export function quoteProgram({ levelId, formatId = "1on1", paceId = "standard" } = {}) {
  const level = findLevel(levelId) || LEVELS[2];
  const format = FORMATS[formatId] || FORMATS["1on1"];
  const perWeek = format.perWeek || findPace(paceId).perWeek;
  const sessions = programSessions(level);
  const weeks = sessions / perWeek;
  const instalments = Math.ceil(weeks / 4);
  const monthlyTotal = sessions * format.monthlyPerSession;
  const atOnce = Math.round(sessions * format.atOncePerSession);

  return {
    levelId: level.id,
    formatId: format.id,
    minutes: format.minutes,
    sessions,
    perWeek,
    weeks,
    instalments,
    monthlyAvailable: instalments >= 2,
    instalment: Math.round(monthlyTotal / instalments),
    monthlyTotal,
    atOnce,
    saving: monthlyTotal - atOnce,
  };
}

/** The lowest monthly instalment of any program, for "from … a month". */
export function lowestInstalment() {
  return Math.min(
    ...LEVELS.flatMap((level) =>
      Object.keys(FORMATS).flatMap((formatId) =>
        PACES.map((pace) => quoteProgram({ levelId: level.id, formatId, paceId: pace.id }))
          .filter((quote) => quote.monthlyAvailable && formatAvailable(level, formatId))
          .map((quote) => quote.instalment),
      ),
    ),
  );
}

/** Weeks a whole level takes at a pace (2 a week unless given). */
export function levelWeeks(level, perWeek = 2) {
  return (level.programs * PROGRAM_SESSIONS) / perWeek;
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

// lib/learnerPlaces.mjs
//
// Where each upcoming learner stopped, worked out from lessons already taught:
// the last library file opened with them is the unit they are on.
import { lastPlace } from "./materialsLibrary.mjs";

const MAX_LEARNERS = 6;
const LESSONS_BACK = 3; // a missed lesson has no materials, so look a bit further

const isTaught = (session) => String(session?.status || "").toLowerCase() !== "canceled";
export const learnersOf = (session) => (session?.learners || []).filter((learner) => learner?.id != null);

// "Abd El Rahman Ali" is not "Abd": keep the parts that belong together.
const JOINED = /^(?:abd|abdel|abdul|abu|abo|umm|om|el|al|عبد|أبو|ابو|أم|ام)$/i;
export function firstName(learner) {
  const words = String(learner?.name || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return String(learner?.email || "").split("@")[0];
  let end = 1;
  while (end < words.length && JOINED.test(words[end - 1])) end += 1;
  return words.slice(0, end).join(" ");
}

/** The learners of the coming lessons, soonest first, each once. */
export function upcomingLearners(upcoming = [], limit = MAX_LEARNERS) {
  const seen = new Map();
  (upcoming || []).filter(isTaught).forEach((session) => {
    learnersOf(session).forEach((learner) => {
      if (!seen.has(learner.id) && seen.size < limit) seen.set(learner.id, { learner, session });
    });
  });
  return [...seen.values()];
}

/** The lessons to look through for one learner, latest first. */
export function lessonsWith(past = [], learnerId = null) {
  return (past || [])
    .filter(isTaught)
    .filter((session) => learnerId == null || learnersOf(session).some((learner) => String(learner.id) === String(learnerId)))
    .slice(0, LESSONS_BACK);
}

/**
 * The last place in those lessons. `getUsed(sessionId)` returns the lesson's
 * materials; a lesson that can't be read counts as having none.
 */
export async function findPlace(library, lessons, getUsed) {
  for (const session of lessons) {
    let used = [];
    try {
      used = await getUsed(session.id);
    } catch {
      used = [];
    }
    const place = lastPlace(library, used);
    if (place) return place;
  }
  return null;
}

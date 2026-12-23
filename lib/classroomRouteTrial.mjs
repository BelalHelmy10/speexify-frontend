// lib/classroomRouteTrial.mjs
//
// Optional trial: send some two-person calls through the video server instead
// of directly between the two people. The backend selects the route via
// CLASSROOM_BRIDGE_TRIAL_PERCENT. This browser-only fallback is used by
// older backends that do not send useBridge in the lesson pass.
//
// The server route connected about a second faster in tests, but detailed
// video started at a lower frame rate. Only real lessons can show which is
// better: the collector records the route and quality of every call.

/** The share of lessons in the trial; anything invalid means none. */
export function readBridgeTrialPercent(value = process.env.NEXT_PUBLIC_CLASSROOM_BRIDGE_TRIAL_PERCENT) {
  const text = String(value ?? "").trim();
  const percent = Number(text);
  return text && Number.isFinite(percent) && percent > 0 ? Math.min(100, percent) : 0;
}

/**
 * Whether this lesson is in the trial. Chosen from the lesson's id, so
 * everyone in it, and anyone who rejoins, always gets the same answer.
 */
export function isBridgeTrialLesson(sessionId, percent = readBridgeTrialPercent()) {
  if (!percent) return false;
  // FNV-1a: spreads consecutive ids evenly.
  let hash = 0x811c9dc5;
  for (const character of `bridge-trial:${sessionId}`) {
    hash = Math.imul(hash ^ character.codePointAt(0), 0x01000193) >>> 0;
  }
  return (hash % 10000) / 100 < percent;
}

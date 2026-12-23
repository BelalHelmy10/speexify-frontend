// Small rules for leaving, rejoining and remembering the mute choice in a
// classroom call. Kept apart from the component so they can be tested.

const LEAVE_TIMEOUT_MS = 1200;

/**
 * Leaves a Jitsi call and waits until the video service knows about it.
 * Removing the iframe straight after "hangup" loses the message, and the
 * others then see a frozen extra tile for about a minute.
 */
export function leaveJitsiCall(call, { timeoutMs = LEAVE_TIMEOUT_MS, environment = globalThis } = {}) {
  if (!call || typeof call.executeCommand !== "function") return Promise.resolve(false);
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const finish = (confirmed) => {
      if (settled) return;
      settled = true;
      environment.clearTimeout(timer);
      call.removeListener?.("videoConferenceLeft", onLeft);
      call.removeListener?.("readyToClose", onLeft);
      resolve(confirmed);
    };
    const onLeft = () => finish(true);
    timer = environment.setTimeout(() => finish(false), timeoutMs);
    try {
      call.addListener?.("videoConferenceLeft", onLeft);
      call.addListener?.("readyToClose", onLeft);
      call.executeCommand("hangup");
    } catch {
      finish(false);
    }
  });
}

// Waits between automatic attempts to rejoin a call that ended unexpectedly.
export const REJOIN_DELAYS_MS = Object.freeze([1500, 4000, 10000]);
// After this long in the call, a new drop starts again from the first wait.
export const REJOIN_RESET_MS = 60000;

/** Delay before automatic attempt number `attempt` (0-based), or null to stop. */
export function nextRejoinDelay(attempt) {
  return Number.isInteger(attempt) && attempt >= 0 && attempt < REJOIN_DELAYS_MS.length
    ? REJOIN_DELAYS_MS[attempt]
    : null;
}

// Joining again cannot fix these: the room is full, closed, or being joined
// by someone who is not allowed in.
const FINAL_CALL_ERRORS = new Set([
  "conference.destroyed",
  "conference.kicked",
  "conference.max_users",
  "conference.connectionError.accessDenied",
  "conference.connectionError.notAllowed",
  "conference.passwordRequired",
  "conference.connectionError.membersOnly",
  "connection.notLiveError",
]);

// Jitsi marks these "not fatal" because it expects to show its own dialog,
// but for the classroom the call is over until it is joined again.
const REJOINABLE_CALL_ERRORS = new Set([
  // The video token expired. The server checks it again each time a dropped
  // connection comes back, not only at the first join.
  "connection.passwordRequired",
  "conference.authenticationRequired",
  "conference.connectionError",
]);

/**
 * Sorts a Jitsi `errorOccurred` event. The details, including `isFatal`, are
 * nested in `error`; older builds put them at the top level.
 *
 * - "ignore": nothing ended, or Jitsi handles it by itself.
 * - "rejoin": the call ended, and joining again (with a new token) can help.
 * - "final": the call ended and only a person can decide what to do.
 */
export function classifyCallError(event) {
  const detail = event?.error && typeof event.error === "object" ? event.error : event || {};
  const name = String(detail.name || event?.name || (typeof event?.error === "string" ? event.error : ""));
  const type = String(detail.type || event?.type || "");
  const isFatal = detail.isFatal ?? event?.isFatal;
  const result = (action) => ({ action, name, type });
  if (FINAL_CALL_ERRORS.has(name)) return result("final");
  if (REJOINABLE_CALL_ERRORS.has(name)) return result("rejoin");
  if (isFatal === false) return result("ignore");
  if (/^(connection|conference)\./.test(name) || type === "CONNECTION") return result("rejoin");
  return result(isFatal === true || event?.error ? "final" : "ignore");
}

/**
 * Whether asking the backend for video access again could work. A refusal
 * (removed, locked, ended, signed out) is an answer; no answer is not.
 */
export function isVideoAccessRetryable(error) {
  const status = Number(error?.status) || 0;
  return status === 0 || status === 408 || status === 429 || status >= 500;
}

/** True when this client itself was taken out of the call. */
export function wasLocalParticipantKicked(event) {
  const kicked = event?.kicked || event?.data?.kicked;
  return kicked?.local === true;
}

const mediaChoiceKey = (sessionId) => `speexify_classroom_media_${sessionId}`;

function storageOrNull(storage) {
  if (storage !== undefined) return storage;
  try {
    return globalThis.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * The mute choice made in this lesson, in this tab. Everyone still starts a
 * lesson with both on; this only stops a Reconnect or page reload from
 * turning a microphone or camera back on after it was turned off, whether by
 * the person or by the teacher. `null` means no choice was made.
 */
export function readMediaChoice(sessionId, storage) {
  const none = { audio: null, video: null };
  try {
    const saved = JSON.parse(storageOrNull(storage)?.getItem(mediaChoiceKey(sessionId)) || "null");
    const pick = (value) => (typeof value === "boolean" ? value : null);
    return saved && typeof saved === "object" ? { audio: pick(saved.audio), video: pick(saved.video) } : none;
  } catch {
    return none;
  }
}

export function saveMediaChoice(sessionId, choice, storage) {
  try {
    storageOrNull(storage)?.setItem(mediaChoiceKey(sessionId), JSON.stringify(choice));
  } catch {
    // Private browsing: the choice still holds until the page is reloaded.
  }
}

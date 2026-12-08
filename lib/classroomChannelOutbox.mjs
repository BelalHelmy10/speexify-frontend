// lib/classroomChannelOutbox.mjs
//
// Classroom events created while the live-sync socket is not joined (the
// first moments after connecting, or a reconnect) used to be dropped. The
// outbox keeps the ones that still matter and sends them once the server
// confirms the room join.

// Transient signals: stale by the time a connection comes back.
const EPHEMERAL_TYPES = new Set([
  "TEACHER_POINTER_MOVE",
  "TEACHER_POINTER_HIDE",
  "LEARNER_POINTER_MOVE",
  "LEARNER_POINTER_HIDE",
  "CHAT_TYPING",
  "CHAT_PRIVATE_TYPING",
  "CAPTION",
  "REACTION",
  "ANNOTATION_STROKE_PROGRESS",
  "MODERATION_MUTE",
  "MODERATION_UNMUTE_REQUEST",
  "MODERATION_REMOVE",
  // "Joined" / "left" notices. Sent late they are wrong: a connection that
  // dropped and came back would tell the class that person had left.
  "CHAT_SYSTEM",
  // About this very moment.
  "VIDEO_LEAVING",
  "CALL_CHECK",
  "CALL_CHECK_REPLY",
]);

// Only the newest event of these kinds is meaningful (per resource when the
// event carries one).
const LATEST_WINS_TYPES = new Set([
  "LAYOUT_STATE",
  "SET_RESOURCE",
  "CONTENT_SCROLL",
  "PDF_SCROLL",
  "PDF_SET_PAGE",
  "PDF_FIT_TO_PAGE",
  "AUDIO_STATE",
  "ANNOTATION_STATE",
  "SCREEN_SHARE_ALLOW",
  "CLASSROOM_LOCK",
  "SESSION_NOTES_UPDATE",
  "RAISE_HAND",
  "RAISE_HAND_REQUEST",
  "REQUEST_RESOURCE",
  "REQUEST_LAYOUT",
  "PDF_VIEW_REQUEST",
  "SCREEN_SHARE_ALLOW_REQUEST",
  "VIDEO_PARTICIPANT",
  "VIDEO_PARTICIPANT_REQUEST",
]);

// Questions are asked again on every connect, so they are never replayed.
const REQUEST_TYPES = new Set([
  "REQUEST_RESOURCE",
  "REQUEST_LAYOUT",
  "PDF_VIEW_REQUEST",
  "SCREEN_SHARE_ALLOW_REQUEST",
  "VIDEO_PARTICIPANT_REQUEST",
  "RAISE_HAND_REQUEST",
]);
// Safe to deliver twice: each carries an id the receiver already checks.
const REPEATABLE_TYPES = new Set(["ANNOTATION_STROKE_ADD", "CHAT_MESSAGE", "CHAT_DELETE"]);

export const OUTBOX_LIMIT = 100;
export const SENT_LOG_LIMIT = 60;

function latestKey(event) {
  const resource = event?.resourceId == null ? "" : String(event.resourceId);
  // A teacher lowering two people's hands is two changes, not one.
  const person = event?.type === "RAISE_HAND" && event.targetUserId != null ? String(event.targetUserId) : "";
  return `${event.type}|${resource}|${person}`;
}

/** Returns the new outbox after queueing `event` (pure; never mutates). */
export function enqueueOutboxEvent(outbox, event, limit = OUTBOX_LIMIT) {
  if (!event || typeof event.type !== "string") return outbox;
  if (EPHEMERAL_TYPES.has(event.type)) return outbox;

  let next = outbox;
  if (LATEST_WINS_TYPES.has(event.type)) {
    const key = latestKey(event);
    next = outbox.filter((queued) => !(LATEST_WINS_TYPES.has(queued.type) && latestKey(queued) === key));
  }
  next = [...next, event];
  return next.length > limit ? next.slice(next.length - limit) : next;
}

function isReplayable(event) {
  if (REQUEST_TYPES.has(event?.type)) return false;
  return LATEST_WINS_TYPES.has(event?.type) || REPEATABLE_TYPES.has(event?.type);
}

/** Remembers what was just sent, newest last (pure; never mutates). */
export function recordSentEvents(log, events, at, limit = SENT_LOG_LIMIT) {
  const added = events.filter(isReplayable).map((event) => ({ event, at }));
  return added.length ? [...log, ...added].slice(-limit) : log;
}

/**
 * A connection can die without closing. Until that is noticed (up to about
 * 20 s) the browser accepts everything that is sent and loses it, for example
 * a change of lesson page. Once the connection is replaced, anything sent
 * since the server was last heard is put in front of the waiting events.
 */
export function restoreUnconfirmedEvents(outbox, log, lastHeardAt) {
  let restored = [];
  for (const { event, at } of log) {
    if (at >= lastHeardAt) restored = enqueueOutboxEvent(restored, event);
  }
  for (const event of outbox) restored = enqueueOutboxEvent(restored, event);
  return restored;
}

/**
 * Wait before reconnect attempt `attempt` (1-based): doubling up to `maxMs`,
 * then spread by up to a quarter, so a whole class does not come back at the
 * same instant after the server restarts.
 */
export function reconnectDelay(attempt, { maxMs = 15000, random = Math.random } = {}) {
  const base = Math.min(maxMs, 1000 * 2 ** Math.min(20, Math.max(0, attempt - 1)));
  return Math.round(base * (0.75 + random() * 0.25));
}

export function isEphemeralClassroomEvent(event) {
  return EPHEMERAL_TYPES.has(event?.type);
}

/**
 * Splits events into WebSocket frames whose JSON stays under `maxBytes`, so a
 * burst of events never exceeds the server's per-message limit.
 */
export function chunkEventsForSend(events, maxBytes = 200 * 1024) {
  const frames = [];
  let current = [];
  let size = 0;
  for (const event of events) {
    const length = JSON.stringify(event).length + 1;
    if (current.length && size + length > maxBytes) {
      frames.push(current);
      current = [];
      size = 0;
    }
    current.push(event);
    size += length;
  }
  if (current.length) frames.push(current);
  return frames;
}

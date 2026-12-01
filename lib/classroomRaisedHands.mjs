// lib/classroomRaisedHands.mjs
//
// Who has a hand up. Hands belong to accounts, using the sender the server
// stamped on each event (`_from`): keyed by display name, two people with the
// same name shared one hand, and anyone could lower anyone else's.

const PRIVILEGED_ROLES = new Set(["teacher", "admin"]);

/** The key for a person's hand; the name is only used when there is no account id. */
export function raisedHandKey(userId, userName) {
  return userId == null || userId === "" ? `name:${String(userName || "").trim()}` : `user:${userId}`;
}

/**
 * Applies a RAISE_HAND event to `hands` (Map of key -> { key, userId,
 * userName, raisedAt }). Returns the same Map when nothing changed, so a
 * repeated announcement keeps its place in the queue.
 */
export function applyRaisedHand(hands, event, now = Date.now()) {
  if (event?.type !== "RAISE_HAND") return hands;
  const senderId = event._from?.userId ?? null;
  const userName = String(event.userName || "").slice(0, 120);
  const senderKey = raisedHandKey(senderId, userName);

  if (event.isRaised) {
    if (hands.has(senderKey) || (senderId == null && !userName)) return hands;
    return new Map(hands).set(senderKey, { key: senderKey, userId: senderId, userName, raisedAt: now });
  }

  let keys = [senderKey];
  if (PRIVILEGED_ROLES.has(String(event._from?.role || ""))) {
    if (event.targetUserId != null) {
      keys = [raisedHandKey(event.targetUserId)];
    } else if (!hands.has(senderKey)) {
      // A teacher on an older version names the learner instead.
      keys = [...hands.values()].filter((hand) => hand.userName === userName).map((hand) => hand.key);
    }
  }
  const present = keys.filter((key) => hands.has(key));
  if (!present.length) return hands;
  const next = new Map(hands);
  for (const key of present) next.delete(key);
  return next;
}

/** Longest-waiting first. */
export function sortRaisedHands(hands) {
  return [...hands.values()].sort((a, b) => a.raisedAt - b.raisedAt);
}

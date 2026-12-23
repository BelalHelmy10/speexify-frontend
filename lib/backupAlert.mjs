// Plan B alerts: which notices open the alert, and the two signals around it.

export const LEARNER_ON_BACKUP = "learner_on_backup";
export const BACKUP_REQUESTED = "backup_requested";
export const LESSON_MOVED = "class_backup_meeting";
export const BACKUP_NOTICE_TYPES = new Set([LEARNER_ON_BACKUP, BACKUP_REQUESTED, LESSON_MOVED]);

const MEET_OPENED_EVENT = "speexify:meet-opened";

function classroomIdIn(pathname) {
  return String(pathname || "").match(/^\/(?:ar\/)?classroom\/(\d+)\/?$/)?.[1] || null;
}

/** The notice to show on this page, or null. */
export function backupNoticeFor(notification, pathname) {
  if (!BACKUP_NOTICE_TYPES.has(notification?.type) || !notification?.data?.sessionId) return null;
  // The classroom itself already covers the lesson with a Join card.
  if (notification.type === LESSON_MOVED && classroomIdIn(pathname) === String(notification.data.sessionId)) return null;
  return notification;
}

/** Tell the classroom, if it is open here, to hang up: the lesson goes on in Meet. */
export function announceMeetOpened(sessionId) {
  window.dispatchEvent(new CustomEvent(MEET_OPENED_EVENT, { detail: { sessionId: String(sessionId) } }));
}

export function onMeetOpened(sessionId, handler) {
  const listener = (event) => {
    if (event.detail?.sessionId === String(sessionId)) handler();
  };
  window.addEventListener(MEET_OPENED_EVENT, listener);
  return () => window.removeEventListener(MEET_OPENED_EVENT, listener);
}

/** Two rising pairs of notes: clear over a lesson, still not an alarm. */
export function playBackupChime() {
  try {
    const context = new (window.AudioContext || window.webkitAudioContext)();
    const start = context.currentTime;
    [[660, 0], [880, 0.14], [660, 0.5], [880, 0.64]].forEach(([frequency, at]) => {
      const tone = context.createOscillator();
      const volume = context.createGain();
      tone.type = "sine";
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0.0001, start + at);
      volume.gain.exponentialRampToValueAtTime(0.16, start + at + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + at + 0.3);
      tone.connect(volume).connect(context.destination);
      tone.start(start + at);
      tone.stop(start + at + 0.32);
    });
    window.setTimeout(() => context.close().catch(() => {}), 1500);
  } catch {
    // No sound available: the alert itself is on screen.
  }
}

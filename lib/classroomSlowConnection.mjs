// lib/classroomSlowConnection.mjs
//
// "Slow internet mode" limits the video this person sends, so their voice gets
// through. The call sends as much video as it can. When an upload suddenly
// slows down, that video fills the queue and the voice waits behind it.
//
// Measured with a 150 kbps upload, 3 runs each: audible gaps while the call
// adjusted fell from 16-24% to 6-13%, and sound played 0.23-0.41 s behind
// instead of 0.48-0.61 s. On a fast connection it costs picture quality (25
// frames a second instead of 30), so it is not on for everyone. A lower audio
// bitrate, backup audio (RED) and other video formats did not clearly help.

const STORAGE_KEY = "speexify_classroom_slow_internet";
const SLOW_TYPES = new Set(["slow-2g", "2g", "3g"]);

/** Bits per second, by picture size. */
export const SLOW_VIDEO_BITRATES = Object.freeze({ low: 100_000, standard: 200_000, high: 500_000 });

/** Jitsi's `videoQuality` limits for every video format it may choose. */
export function slowVideoQuality() {
  return Object.fromEntries(
    ["av1", "vp9", "vp8", "h264"].map((codec) => [codec, { maxBitratesVideo: { ...SLOW_VIDEO_BITRATES } }])
  );
}

function storageOrNull(storage) {
  if (storage !== undefined) return storage;
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

/**
 * The person's own choice on this device. If they made none, on when the
 * browser reports a slow connection or data saving (Safari and Firefox do not
 * report either, so there it stays off until chosen).
 */
export function readSlowConnectionMode({ storage, connection = globalThis.navigator?.connection } = {}) {
  try {
    const saved = storageOrNull(storage)?.getItem(STORAGE_KEY);
    if (saved === "on" || saved === "off") return saved === "on";
  } catch {
    // Private browsing: use what the browser reports.
  }
  return connection?.saveData === true || SLOW_TYPES.has(connection?.effectiveType);
}

/** False when the choice could not be kept (private browsing). */
export function saveSlowConnectionMode(on, { storage } = {}) {
  try {
    const store = storageOrNull(storage);
    if (!store) return false;
    store.setItem(STORAGE_KEY, on ? "on" : "off");
    return true;
  } catch {
    return false;
  }
}

// How the teacher's page and the slides window talk while presenting. Both are
// on the teacher's own computer, so nothing is sent through the internet.

export const channelName = (id) => `speexify-lesson-${id}`;

/** A slide number that exists. */
export const clampSlide = (at, count) => Math.max(0, Math.min(Number.isInteger(at) ? at : 0, count - 1));

/** Which way a key moves: 1, -1 or 0. Page Up and Down come from slide clickers. */
export function keyStep(key) {
  if (["ArrowRight", "PageDown", " "].includes(key)) return 1;
  if (["ArrowLeft", "PageUp"].includes(key)) return -1;
  return 0;
}

/** 760 seconds → "12:40"; over an hour → "1:02:05". */
export function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const two = (n) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}

// One animation loop for the whole page. Everything that moves with the scroll
// or the voice subscribes here instead of starting its own.
const subscribers = new Set();
let handle = 0;
let last = 0;

function tick(now) {
  const elapsed = Math.min(60, now - last);
  last = now;
  for (const fn of subscribers) fn(now, elapsed);
  handle = subscribers.size ? requestAnimationFrame(tick) : 0;
}

/** Calls `fn(now, elapsedMs)` every frame until the returned function runs. */
export function onFrame(fn) {
  subscribers.add(fn);
  if (!handle) {
    last = performance.now();
    handle = requestAnimationFrame(tick);
  }
  return () => {
    subscribers.delete(fn);
  };
}

export const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
export const mix = (from, to, amount) => from + (to - from) * amount;
export const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** How far a pinned section has been scrolled, 0 to 1. Null while it is far away. */
export function pinProgress(element) {
  const box = element.getBoundingClientRect();
  const height = window.innerHeight;
  if (box.bottom < -height || box.top > height * 1.2) return null;
  return clamp(-box.top / Math.max(1, box.height - height));
}

export const prefersStill = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

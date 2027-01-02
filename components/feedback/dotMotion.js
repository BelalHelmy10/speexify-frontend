// The coral dot is the coach's pen: it leaves the end of the sentence, strikes
// the wrong words, and comes back as the full stop of the right sentence.
const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const pause = (ms) => wait(reduced() ? 0 : ms);

// Background tabs hold animations still, so every step also has a time limit.
export async function play(element, frames, ms, easing = "cubic-bezier(.5,0,.2,1)", fill = "forwards") {
  if (!element?.animate) return;
  const duration = reduced() ? 1 : ms;
  const animation = element.animate(frames, { duration, easing, fill });
  await Promise.race([animation.finished.catch(() => {}), wait(duration + 80)]);
}

const SIZE = 20;
const centre = (rect) => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, d: rect.height });
const pose = (p) => `translate(${p.x - SIZE / 2}px,${p.y - SIZE / 2}px) scale(${p.d / SIZE})`;

/** One travelling dot, drawn above the page while it moves. */
export function createDot() {
  const element = document.createElement("i");
  element.className = "fsp-fly";
  element.setAttribute("aria-hidden", "true");
  document.body.append(element);
  let at = null;
  const moveTo = async (to, ms, lift = 0, easing) => {
    const from = at || to;
    at = to;
    const top = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - lift, d: (from.d + to.d) / 2 };
    const path = lift ? [from, top, to] : [from, to];
    await play(element, path.map((p) => ({ transform: pose(p) })), ms, easing || (lift ? "ease-in-out" : undefined));
  };
  return {
    get position() {
      return at;
    },
    moveTo,
    lift(seat) {
      at = centre(seat.getBoundingClientRect());
      element.style.background = window.getComputedStyle(seat).backgroundColor;
      element.style.transform = pose(at);
      element.style.opacity = "1";
      seat.style.visibility = "hidden";
    },
    async land(seat, ms, lift) {
      seat.style.visibility = "hidden";
      element.style.background = window.getComputedStyle(seat).backgroundColor;
      await moveTo(centre(seat.getBoundingClientRect()), ms, lift);
      seat.style.visibility = "";
      element.style.opacity = "0";
    },
    hide() {
      element.style.opacity = "0";
    },
    remove() {
      element.remove();
    },
  };
}

/** Strikes and swaps every wrong word inside one sentence. */
export async function correctSentence(root, dot) {
  const seat = root.querySelector(".fsp-dot");
  if (dot && seat) dot.lift(seat);
  for (const swap of root.querySelectorAll(".fsp-swap")) {
    const wrong = swap.querySelector(".fsp-wrong");
    const right = swap.querySelector(".fsp-right");
    const lines = [...wrong.getClientRects()].filter((r) => r.width > 1);
    if (lines.length) {
      const strike = play(wrong, [{ backgroundSize: "0% .1em" }, { backgroundSize: `${wrong.classList.contains("has-space") ? "calc(100% - .28em)" : "100%"} .1em` }], 420, "linear");
      if (dot) {
        const middle = (r) => r.top + r.height * 0.56;
        await dot.moveTo({ x: lines[0].left - 4, y: middle(lines[0]), d: dot.position.d }, 380, 34);
        for (const r of lines) {
          await dot.moveTo({ x: r.left, y: middle(r), d: dot.position.d }, 1);
          const end = wrong.classList.contains("has-space") ? r.right - r.height * 0.22 : r.right + 3;
          await dot.moveTo({ x: end, y: middle(r), d: dot.position.d }, 420 / lines.length, 0, "linear");
        }
      }
      await strike;
      await pause(140);
    }
    if (swap.classList.contains("is-long")) {
      await play(wrong, [{ opacity: 1 }, { opacity: 0 }], 200);
      swap.classList.add("is-swapped");
      await play(right, [{ opacity: 0 }, { opacity: 1 }], 260);
    } else {
      const width = swap.getBoundingClientRect().width;
      swap.classList.add("is-measuring");
      const next = right.getBoundingClientRect().width;
      swap.classList.remove("is-measuring");
      swap.style.width = `${width}px`;
      void swap.offsetWidth;
      swap.classList.add("is-rolling");
      swap.style.width = `${next}px`;
      await pause(440);
    }
  }
  return seat;
}

/** Clears what the animation left behind once React draws the finished line. */
export function settleSentence(root) {
  root.querySelectorAll(".fsp-swap").forEach((swap) => {
    swap.classList.remove("is-rolling", "is-swapped", "is-measuring");
    swap.style.width = "";
    swap.querySelectorAll("*").forEach((el) => el.getAnimations?.().forEach((a) => a.cancel()));
  });
}

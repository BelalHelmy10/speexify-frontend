// components/materials/shelfEngine.mjs
//
// Moves the spines. All 40-odd books share the width of the shelf; the ones
// near the pointer swell, the ones that don't match a filter sink, and all of
// them ride the Speexify wave. It writes to the DOM directly, one frame at a
// time, and stops as soon as everything is still.

const GAP = 32;
const GAP_NARROW = 26;
const NARROW_SPINE = 46;
const MIN_WIDTH = 1300;
const SPREAD = 1.35; // how many neighbours swell with the book under the pointer
const RISE_STAGGER = 14; // ms between two books when the shelf first fills

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default class ShelfEngine {
  /**
   * box: the element the spines stand in; wave: the <path> under them;
   * read(): { books, hits, home, spines, labels } as they are right now, where
   * hits is a Set of matching book indexes, or null when nothing is filtered.
   */
  constructor({ box, wave, read }) {
    this.box = box;
    this.wave = wave;
    this.read = read;
    this.focus = 0.5; // the book in the middle of the swell, as a position
    this.swell = 0;
    this.pan = 0;
    this.phase = 0;
    this.energy = 0;
    this.stand = []; // 0 = sunk, 1 = standing, per book
    this.centers = [];
    this.pointer = null;
    this.frameId = 0;
    this.lastTime = 0;
    this.keepUntil = 0;
    this.startedAt = 0;
    this.observer = new ResizeObserver(() => this.wake(60));
    this.observer.observe(box.parentElement);
    this.focus = this.read().home + 0.5;
    this.wake(300);
  }

  destroy() {
    cancelAnimationFrame(this.frameId);
    this.observer.disconnect();
  }

  wake(ms = 0) {
    this.keepUntil = Math.max(this.keepUntil, performance.now() + ms);
    if (this.frameId) return;
    const step = (time) => {
      this.frameId = 0;
      if (!this.tick(time)) this.frameId = requestAnimationFrame(step);
    };
    this.frameId = requestAnimationFrame(step);
  }

  /** A filter, a search or an opened book sends a ripple along the wave. */
  ripple() {
    this.energy = reducedMotion() ? 0 : 1;
    this.wake(750);
  }

  /** x inside the shelf, or null when the pointer has left. */
  point(x) {
    this.pointer = x;
    this.wake();
  }

  /** On phones the shelf scrolls: bring a book to the middle. */
  center(index) {
    const view = this.box.parentElement;
    if (!this.narrow || !this.centers[index]) return;
    view.scrollTo({
      left: this.centers[index] - view.clientWidth / 2 + 16,
      behavior: reducedMotion() ? "auto" : "smooth",
    });
  }

  // Widths and positions with the swell centred on `focus`.
  layout(focus, swell, width, books) {
    const gap = this.narrow ? GAP_NARROW : GAP;
    const widths = [];
    const lefts = [];
    let sum = 0;
    let gaps = 0;
    books.forEach((book, i) => {
      const distance = (i + 0.5 - focus) / SPREAD;
      const own = book.wide ? 1.28 : 1;
      const filtered = this.filtering ? 0.62 + 1.1 * (this.stand[i] || 0) : 1;
      widths[i] = (own + swell * Math.exp(-distance * distance)) * filtered;
      sum += widths[i];
      if (i && book.group !== books[i - 1].group) gaps += gap;
    });
    const unit = (width - gaps - 12) / sum;
    let left = 0;
    books.forEach((book, i) => {
      if (i && book.group !== books[i - 1].group) left += gap;
      lefts[i] = left;
      widths[i] *= unit;
      left += widths[i];
    });
    return { widths, lefts };
  }

  // Which focus keeps the book under the pointer under the pointer.
  solve(x, swell, width, books) {
    let low = 0;
    let high = books.length;
    for (let k = 0; k < 13; k += 1) {
      const middle = (low + high) / 2;
      const { widths, lefts } = this.layout(middle, swell, width, books);
      const i = Math.min(books.length - 1, Math.floor(middle));
      if (lefts[i] + (middle - i) * widths[i] < x) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  }

  waveAt(x, width) {
    const distance = (x - (this.rippleAt || 0)) / 130;
    return (
      -13 -
      Math.sin((x / width) * Math.PI * 6) * 9 -
      Math.sin(x * 0.03 - this.phase * 0.012) * 13 * this.energy * Math.exp(-distance * distance * 0.3)
    );
  }

  // One frame. Returns true when nothing moves any more.
  tick(time) {
    const { books, hits, home, spines, labels } = this.read();
    const { box } = this;
    const view = box.parentElement;
    if (!view || !books.length) return true;
    if (!view.clientWidth || !box.clientHeight) return true; // hidden: the observer wakes it

    const elapsed = Math.min(40, time - (this.lastTime || time - 16));
    this.lastTime = time;
    if (!this.startedAt) this.startedAt = time;
    const still = reducedMotion();
    const ease = still ? 1 : 1 - 0.988 ** elapsed;

    const viewWidth = view.clientWidth;
    this.narrow = viewWidth < 820 || (viewWidth < 1100 && window.matchMedia("(pointer: coarse)").matches);
    const room = viewWidth - 2 * box.offsetLeft;
    const width = this.narrow ? books.length * NARROW_SPINE + 200 : Math.max(room, MIN_WIDTH);
    this.filtering = Boolean(hits);
    view.style.overflowX = this.narrow ? "auto" : "";
    box.style.width = `${width}px`;

    const height = box.clientHeight;
    const small = height < 200;
    const floor = small ? 14 : 40;
    const maxHeight = height - (small ? 38 : 58) - (small ? 26 : 40);
    const maxWidth = small ? 108 : 122;
    const fullSwell = Math.max(0.4, (maxWidth * books.length - width) / (width - 2.39 * maxWidth));

    const over = this.pointer !== null && !this.narrow;
    const targetSwell = this.narrow ? 0.0001 : over ? fullSwell : fullSwell * (small ? 0.75 : 0.62);
    // Wider than the screen: the shelf pans with the pointer.
    const targetPan = over
      ? clamp(this.pointer / room, 0, 1) * (width - room)
      : clamp((this.centers[home] || 0) - room / 2, 0, width - room);
    const targetFocus = over ? this.solve(this.pointer + targetPan, fullSwell, width, books) : home + 0.5;
    const quick = Math.min(1, ease * 1.5);
    this.pan = this.narrow ? 0 : this.pan + (targetPan - this.pan) * quick;
    this.focus += (targetFocus - this.focus) * quick;
    this.swell += (targetSwell - this.swell) * ease;
    this.phase += elapsed;
    this.energy = this.energy < 0.01 ? 0 : this.energy * 0.9966 ** elapsed;

    let moving =
      (!this.narrow && Math.abs(targetPan - this.pan) > 0.4) ||
      Math.abs(targetFocus - this.focus) > 0.003 ||
      Math.abs(targetSwell - this.swell) > 0.004;

    const { widths, lefts } = this.layout(this.focus, this.swell, width, books);
    const narrowest = Math.min(...widths);
    const middle = clamp(Math.floor(this.focus), 0, books.length - 1);
    this.rippleAt = lefts[middle] + widths[middle] / 2;
    const groups = {};

    books.forEach((book, i) => {
      const spine = spines[i];
      if (!spine) return;

      const target = !hits || hits.has(i) ? 1 : 0;
      const now = this.stand[i] ?? target;
      this.stand[i] = Math.abs(target - now) < 0.004 || still ? target : now + (target - now) * ease * 0.8;
      if (this.stand[i] !== target) moving = true;

      // The first time, the books rise out of the shelf one after the other.
      const risen = still ? 1 : clamp((time - this.startedAt - i * RISE_STAGGER) / 520, 0, 1);
      if (risen < 1) moving = true;
      const rise = 1 - (1 - risen) ** 3;

      const near = this.narrow
        ? 0
        : clamp((widths[i] - narrowest) / Math.max(1, maxWidth - narrowest), 0, 1);
      const center = lefts[i] + widths[i] / 2;
      this.centers[i] = center;
      const left = lefts[i] - this.pan;
      const tall = maxHeight * (book.rise * (0.42 + 0.58 * this.stand[i]) + (1 - book.rise) * near) * rise;

      const { style } = spine;
      style.width = `${Math.max(4, widths[i] - 3).toFixed(1)}px`;
      style.height = `${tall.toFixed(1)}px`;
      style.transform = `translate(${left.toFixed(1)}px,${(this.waveAt(center, width) - floor).toFixed(1)}px)`;
      style.opacity = (0.3 + 0.7 * this.stand[i]).toFixed(2);
      style.setProperty("--near", near.toFixed(3));
      // The name has to fit the height of its spine.
      const letters = Math.max(1, book.label.length) * 0.54;
      style.setProperty("--name", `${Math.min(14 + 17 * near, Math.max(12, (maxHeight * book.rise - 66 - 34 * near) / letters)).toFixed(1)}px`);
      style.setProperty("--code", widths[i] > 3.5 + book.code.length * 5.6 ? "1" : "0");

      const group = (groups[book.group] ||= { from: left, to: left });
      group.to = left + widths[i];
    });

    Object.entries(labels).forEach(([id, label]) => {
      const group = groups[id];
      if (!label || !group) return;
      const half = label.offsetWidth / 2;
      const at = clamp((group.from + group.to) / 2 - half, -this.pan, width - this.pan - half * 2);
      label.style.transform = `translateX(${at.toFixed(1)}px)`;
    });

    if (this.wave) {
      const edge = this.narrow ? 0 : box.offsetLeft;
      const end = (this.narrow ? width : room) + edge + 8;
      let line = "";
      for (let x = -edge; x <= end; x += 8) {
        line += `${line ? "L" : "M"}${x.toFixed(0)} ${(height - floor + 5 + this.waveAt(x + this.pan, width)).toFixed(1)}`;
      }
      this.wave.setAttribute("d", line);
    }
    box.dataset.ready = "true";

    const done = !moving && !this.energy && time > this.keepUntil;
    if (done) this.lastTime = 0;
    return done;
  }
}

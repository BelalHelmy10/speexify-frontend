// The pencil tray's rules, without any screen code: which tools and colours
// there are, how each mark is stored, and how marks are found, moved,
// recoloured and removed.
//
// Marks live in the six lists the classroom has always saved and sent
// (strokes, lines, boxes, textBoxes, stickyNotes, masks). New kinds of marks
// are stored as shapes older screens and the phone app can already draw:
//   - stamps, circles and arrows are pen strokes whose points form the shape,
//     with `stamp` or `shape` saying what they are,
//   - a cover is a mask; once lifted it becomes a `lifted` box (an outline),
//     so a screen that knows nothing about covers still shows the answer.

export const TOOL_NONE = "none";
export const TOOL_PEN = "pen";
export const TOOL_HIGHLIGHTER = "highlighter";
export const TOOL_NOTE = "note";
export const TOOL_POINTER = "pointer";
export const TOOL_ERASER = "eraser";
export const TOOL_TEXT = "text";
export const TOOL_MASK = "mask";
export const TOOL_SELECT = "select";
export const TOOL_SHAPE = "shape";
export const TOOL_STAMP = "stamp";

export const COVER_COLOR = "#f25c2e";
export const BLACK = "#14203a";
export const WHITE = "#ffffff";

export const TRAY_COLORS = [
  { key: "black", value: BLACK },
  { key: "white", value: WHITE },
  { key: "red", value: "#e8323c" },
  { key: "orange", value: "#ff8a1f" },
  { key: "yellow", value: "#ffd21f" },
  { key: "green", value: "#1fae5a" },
  { key: "blue", value: "#2f80f7" },
  { key: "purple", value: "#9a5cf0" },
  { key: "pink", value: "#ff5c9d" },
];

export const TRAY_TOOLS = [
  { id: TOOL_SELECT, name: "move", shortcut: "V" },
  { id: TOOL_PEN, name: "pen", shortcut: "P" },
  { id: TOOL_HIGHLIGHTER, name: "highlight", shortcut: "H" },
  { id: TOOL_ERASER, name: "eraser", shortcut: "E" },
  { id: TOOL_POINTER, name: "laser", shortcut: "L" },
  { id: TOOL_TEXT, name: "text", shortcut: "T" },
  { id: TOOL_NOTE, name: "note", shortcut: "N" },
  { id: TOOL_SHAPE, name: "shape", shortcut: "S" },
  { id: TOOL_STAMP, name: "stamp", shortcut: "K" },
  { id: TOOL_MASK, name: "cover", shortcut: "M" },
];

// Widths are thousandths of the page (see strokeUnit); text sizes are for a
// page 800 pixels wide.
export const TRAY_OPTIONS = {
  [TOOL_PEN]: [
    { id: "thin", value: 2.5 },
    { id: "medium", value: 5 },
    { id: "thick", value: 10 },
  ],
  [TOOL_HIGHLIGHTER]: [
    { id: "thin", value: 16 },
    { id: "medium", value: 28 },
    { id: "thick", value: 42 },
  ],
  [TOOL_TEXT]: [
    { id: "small", value: 14 },
    { id: "medium", value: 20 },
    { id: "big", value: 30 },
  ],
  [TOOL_SHAPE]: [{ id: "circle" }, { id: "arrow" }, { id: "line" }, { id: "box" }],
  [TOOL_STAMP]: [{ id: "tick" }, { id: "cross" }, { id: "star" }, { id: "question" }],
};

export function defaultTraySettings({ isTeacher = true } = {}) {
  const ink = isTeacher ? "#e8323c" : "#2f80f7";
  return {
    colors: {
      [TOOL_PEN]: ink,
      [TOOL_HIGHLIGHTER]: "#ffd21f",
      [TOOL_TEXT]: "#2f80f7",
      [TOOL_NOTE]: "#ffd21f",
      [TOOL_SHAPE]: ink,
      "stamp:tick": "#1fae5a",
      "stamp:cross": "#e8323c",
      "stamp:star": "#ffd21f",
      "stamp:question": "#2f80f7",
    },
    options: {
      [TOOL_PEN]: "medium",
      [TOOL_HIGHLIGHTER]: "medium",
      [TOOL_TEXT]: "medium",
      [TOOL_SHAPE]: "circle",
      [TOOL_STAMP]: "tick",
    },
  };
}

/** Remembered settings, with anything missing or unknown put back to normal. */
export function readTraySettings(saved, context) {
  const settings = defaultTraySettings(context);
  if (!saved || typeof saved !== "object") return settings;
  for (const key of Object.keys(settings.colors)) {
    const value = saved.colors?.[key];
    if (canUseColor(key, value)) settings.colors[key] = value;
  }
  for (const tool of Object.keys(settings.options)) {
    const value = saved.options?.[tool];
    if (TRAY_OPTIONS[tool].some((option) => option.id === value)) settings.options[tool] = value;
  }
  return settings;
}

/** Black and white can't highlight: one hides the words, the other shows nothing. */
export function canUseColor(tool, color) {
  if (!TRAY_COLORS.some((item) => item.value === color)) return false;
  return tool !== TOOL_HIGHLIGHTER || (color !== BLACK && color !== WHITE);
}

export function colorKey(tool, options) {
  return tool === TOOL_STAMP ? `stamp:${options[TOOL_STAMP]}` : tool;
}

export function toolColor(tool, settings) {
  return settings.colors[colorKey(tool, settings.options)] || null;
}

export function toolSize(tool, settings) {
  return TRAY_OPTIONS[tool]?.find((option) => option.id === settings.options[tool])?.value;
}

// ─── Marks ──────────────────────────────────────────────────────────────────

export const LISTS = {
  stroke: "strokes",
  line: "lines",
  box: "boxes",
  text: "textBoxes",
  note: "stickyNotes",
  mask: "masks",
};

let counter = 0;
/** The time inside the id is what puts newer marks on top. */
export function markId(kind) {
  counter = (counter + 1) % 100000;
  return `${kind}_${Date.now()}_${counter.toString(36)}${Math.random().toString(16).slice(2, 10)}`;
}

export function onPage(item, page) {
  return !item.page || item.page === page;
}

export function markTime(item) {
  const match = /_(\d+)_/.exec(item?.id || "");
  return match ? Number(match[1]) : 0;
}

/** One pen-width unit in pixels. The phone app uses the same formula. */
export function strokeUnit(width, height) {
  return Math.sqrt(Math.max(0, width * height)) / 1000;
}

const clamp = (value, min, max) => Math.max(min, Math.min(Math.max(min, max), value));
const round = (value) => Math.round(value * 10000) / 10000;
const toPoints = (pairs, size) => pairs.map(([x, y]) => ({ x: round(x / size.width), y: round(y / size.height) }));

function ellipse(start, end) {
  const cx = (start.x + end.x) / 2;
  const cy = (start.y + end.y) / 2;
  const rx = Math.abs(end.x - start.x) / 2;
  const ry = Math.abs(end.y - start.y) / 2;
  return Array.from({ length: 41 }, (_, i) => {
    const angle = (i / 40) * 2 * Math.PI;
    return { x: round(cx + rx * Math.cos(angle)), y: round(cy + ry * Math.sin(angle)) };
  });
}

function arrow(start, end, size) {
  const x1 = start.x * size.width;
  const y1 = start.y * size.height;
  const x2 = end.x * size.width;
  const y2 = end.y * size.height;
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const head = Math.min(size.width * 0.026, Math.hypot(x2 - x1, y2 - y1) * 0.6);
  const wing = (side) => [x2 - head * Math.cos(angle + side), y2 - head * Math.sin(angle + side)];
  // Corners are repeated so older screens, which round corners, keep them sharp.
  return toPoints([[x1, y1], [x2, y2], [x2, y2], wing(-0.5), wing(-0.5), [x2, y2], [x2, y2], wing(0.5)], size);
}

const SHAPE_WIDTH = 5;

/** Returns { type, item } for a shape dragged from start to end, or null when too small. */
export function buildShape(kind, { start, end, color, page, size, id = markId("shape") }) {
  const dx = Math.abs(end.x - start.x) * size.width;
  const dy = Math.abs(end.y - start.y) * size.height;
  if (kind === "line" || kind === "arrow" ? Math.hypot(dx, dy) < 8 : dx < 8 || dy < 8) return null;
  if (kind === "line") {
    return { type: "line", item: { id, x1: start.x, y1: start.y, x2: end.x, y2: end.y, color, page, strokeWidth: SHAPE_WIDTH } };
  }
  if (kind === "box") {
    return {
      type: "box",
      item: { id, x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y), color, page, strokeWidth: SHAPE_WIDTH },
    };
  }
  return {
    type: "stroke",
    item: { id, tool: TOOL_PEN, shape: kind, color, page, strokeWidth: SHAPE_WIDTH, points: kind === "arrow" ? arrow(start, end, size) : ellipse(start, end) },
  };
}

// Drawn in a box from -1 to 1. Repeated points keep corners sharp, as above.
const star = Array.from({ length: 11 }, (_, i) => {
  const angle = -Math.PI / 2 + (i * Math.PI) / 5;
  const radius = i % 2 ? 0.46 : 1;
  return [radius * Math.cos(angle), radius * Math.sin(angle)];
}).flatMap((point) => [point, point]);
const STAMP_PATHS = {
  tick: [[-0.8, 0.05], [-0.25, 0.65], [-0.25, 0.65], [0.85, -0.7]],
  cross: [[-0.7, -0.7], [0.7, 0.7], [0.7, 0.7], [0, 0], [0, 0], [0.7, -0.7], [0.7, -0.7], [-0.7, 0.7]],
  star,
  question: [[-0.45, -0.45], [-0.35, -0.8], [0, -0.95], [0.4, -0.8], [0.5, -0.42], [0.3, -0.1], [0.02, 0.12], [0, 0.4]],
};

/** Half a stamp's height, in pixels. */
export function stampRadius(size) {
  return Math.max(9, size.width * 0.026);
}

export function buildStamp(kind, { at, color, page, size, id = markId("stamp") }) {
  const r = stampRadius(size);
  const cx = clamp(at.x * size.width, r, size.width - r);
  const cy = clamp(at.y * size.height, r, size.height - r);
  return {
    id, tool: TOOL_PEN, stamp: kind, color, page, strokeWidth: 9,
    points: toPoints(STAMP_PATHS[kind].map(([x, y]) => [cx + x * r, cy + y * r]), size),
  };
}

/** The dot under a question mark, which one line can't draw. */
export function stampDot(stroke) {
  if (stroke.stamp !== "question" || stroke.points.length < 2) return null;
  const last = stroke.points[stroke.points.length - 1];
  const first = stroke.points[2] || stroke.points[0];
  return { x: last.x, y: last.y + (last.y - first.y) * 0.37 };
}

export function buildCover({ start, end, page, size, id = markId("mask") }) {
  const width = Math.abs(end.x - start.x);
  const height = Math.abs(end.y - start.y);
  if (width * size.width < 10 || height * size.height < 10) return null;
  return { id, x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width, height, page, cover: true };
}

/** Lifts a cover, or puts a lifted one back. Returns the two lists that change. */
export function toggleCover(state, id) {
  const mask = state.masks.find((item) => item.id === id);
  if (mask) {
    return {
      masks: state.masks.filter((item) => item.id !== id),
      boxes: [...state.boxes, { ...mask, lifted: true, color: COVER_COLOR }],
    };
  }
  const box = state.boxes.find((item) => item.id === id && item.lifted);
  if (!box) return null;
  const { lifted: _lifted, color: _color, ...cover } = box;
  return { boxes: state.boxes.filter((item) => item.id !== id), masks: [...state.masks, cover] };
}

export function toggleAllCovers(state, page) {
  const down = state.masks.filter((item) => onPage(item, page));
  const targets = down.length ? down : state.boxes.filter((item) => item.lifted && onPage(item, page));
  if (!targets.length) return null;
  return targets.reduce((next, item) => ({ ...next, ...toggleCover(next, item.id) }), { masks: state.masks, boxes: state.boxes });
}

// ─── Finding marks ──────────────────────────────────────────────────────────

function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length ? clamp(((px - ax) * dx + (py - ay) * dy) / length, 0, 1) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** A mark's edges in pixels. `measure(type, id)` gives the size on screen of text and notes. */
export function markBounds({ type, item }, size, measure) {
  const { width: w, height: h } = size;
  if (type === "text" || type === "note") {
    const seen = measure?.(type, item.id);
    if (seen) return seen;
    const halfW = type === "note" ? 85 : (item.width || 120) / 2;
    return { left: item.x * w - halfW, right: item.x * w + halfW, top: item.y * h - 20, bottom: item.y * h + 20 };
  }
  if (type === "box" || type === "mask") {
    return { left: item.x * w, right: (item.x + item.width) * w, top: item.y * h, bottom: (item.y + item.height) * h };
  }
  const points = type === "line" ? [{ x: item.x1, y: item.y1 }, { x: item.x2, y: item.y2 }] : item.points || [];
  const xs = points.map((p) => p.x * w);
  const ys = points.map((p) => p.y * h);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

function isHit({ type, item }, x, y, size, { reach, measure, liftedInside }) {
  const inside = (box, by = 0) => x >= box.left - by && x <= box.right + by && y >= box.top - by && y <= box.bottom + by;
  const bounds = markBounds({ type, item }, size, measure);
  if (type === "mask") return inside(bounds);
  if (type === "text" || type === "note") return inside(bounds, 3);
  if (type === "stroke" && item.stamp) return inside(bounds, reach / 2);
  const width = ((item.strokeWidth || (type === "stroke" ? 3 : 2)) * strokeUnit(size.width, size.height)) / 2;
  const near = width + reach;
  if (type === "box") {
    if (item.lifted && liftedInside && inside(bounds)) return true;
    const { left, right, top, bottom } = bounds;
    return [[left, top, right, top], [right, top, right, bottom], [right, bottom, left, bottom], [left, bottom, left, top]]
      .some(([ax, ay, bx, by]) => segmentDistance(x, y, ax, ay, bx, by) <= near);
  }
  if (type === "line") {
    return segmentDistance(x, y, item.x1 * size.width, item.y1 * size.height, item.x2 * size.width, item.y2 * size.height) <= near;
  }
  const points = item.points || [];
  if (!points.length || !inside(bounds, near)) return false;
  if (points.length === 1) return true;
  for (let i = 1; i < points.length; i += 1) {
    if (segmentDistance(x, y, points[i - 1].x * size.width, points[i - 1].y * size.height, points[i].x * size.width, points[i].y * size.height) <= near) return true;
  }
  return false;
}

/** Marks on this page, the top one first. */
export function marksOnPage(state, page, { covers = true } = {}) {
  const marks = [];
  for (const [type, list] of Object.entries(LISTS)) {
    for (const item of state[list] || []) {
      if (!onPage(item, page)) continue;
      if (!covers && (type === "mask" || item.lifted)) continue;
      marks.push({ type, item, order: marks.length });
    }
  }
  return marks.sort((a, b) => markTime(b.item) - markTime(a.item) || b.order - a.order);
}

/** The top mark under a point (a share of the page), or null. */
export function findMark(state, point, { page, size, reach = 8, measure, covers = true, liftedInside = false }) {
  const x = point.x * size.width;
  const y = point.y * size.height;
  return marksOnPage(state, page, { covers })
    .find((mark) => isHit(mark, x, y, size, { reach, measure, liftedInside })) || null;
}

/** Marks touched by a rectangle dragged between two points. */
export function findMarksInArea(state, a, b, { page, size, measure, covers = true }) {
  const area = {
    left: Math.min(a.x, b.x) * size.width, right: Math.max(a.x, b.x) * size.width,
    top: Math.min(a.y, b.y) * size.height, bottom: Math.max(a.y, b.y) * size.height,
  };
  return marksOnPage(state, page, { covers }).filter((mark) => {
    const box = markBounds(mark, size, measure);
    return box.left <= area.right && box.right >= area.left && box.top <= area.bottom && box.bottom >= area.top;
  });
}

// ─── Changing marks ─────────────────────────────────────────────────────────

function shift(type, item, dx, dy) {
  if (type === "stroke") return { ...item, points: item.points.map((p) => ({ ...p, x: round(p.x + dx), y: round(p.y + dy) })) };
  if (type === "line") return { ...item, x1: item.x1 + dx, y1: item.y1 + dy, x2: item.x2 + dx, y2: item.y2 + dy };
  return { ...item, x: item.x + dx, y: item.y + dy };
}

/**
 * Moves marks by a share of the page, from where they were when the drag
 * began, and keeps the whole group on the page. Returns only changed lists.
 */
export function moveMarks(state, started, dx, dy, size, measured) {
  const edges = started.map((mark) => measured?.get(mark.item.id) || markBounds(mark, size));
  const left = Math.min(...edges.map((e) => e.left)) / size.width;
  const right = Math.max(...edges.map((e) => e.right)) / size.width;
  const top = Math.min(...edges.map((e) => e.top)) / size.height;
  const bottom = Math.max(...edges.map((e) => e.bottom)) / size.height;
  const x = clamp(dx, Math.min(0, -left), Math.max(0, 1 - right));
  const y = clamp(dy, Math.min(0, -top), Math.max(0, 1 - bottom));
  const moved = new Map(started.map(({ type, item }) => [item.id, shift(type, item, x, y)]));
  return changeMarks(state, started, (_type, item) => {
    const next = moved.get(item.id);
    // Keep anything that changed meanwhile (typing), and take the new place.
    if (item.points) return { ...item, points: next.points };
    if ("x1" in item) return { ...item, x1: next.x1, y1: next.y1, x2: next.x2, y2: next.y2 };
    return { ...item, x: next.x, y: next.y };
  });
}

function changeMarks(state, marks, change) {
  const ids = new Map(marks.map((mark) => [mark.item?.id ?? mark.id, mark.type]));
  const partial = {};
  for (const [type, list] of Object.entries(LISTS)) {
    if (![...ids.values()].includes(type)) continue;
    let touched = false;
    const next = [];
    for (const item of state[list]) {
      const result = ids.get(item.id) === type ? change(type, item) : item;
      if (result !== item) touched = true;
      if (result) next.push(result);
    }
    if (touched) partial[list] = next;
  }
  return partial;
}

/** `marks` are { type, id }. Covers keep their colour. */
export function recolorMarks(state, marks, color) {
  return changeMarks(state, marks, (type, item) => {
    if (type === "mask" || item.lifted) return item;
    if (item.tool === TOOL_HIGHLIGHTER) return canUseColor(TOOL_HIGHLIGHTER, color) ? { ...item, color, tint: color } : item;
    if (type === "text") return { ...item, color, colorRuns: [] };
    return { ...item, color };
  });
}

export function removeMarks(state, marks) {
  return changeMarks(state, marks, () => null);
}

/** Empties one page. Learners can't take covers away with it. */
export function clearPage(state, page, { covers = true } = {}) {
  const next = {};
  for (const [type, list] of Object.entries(LISTS)) {
    next[list] = (state[list] || []).filter((item) =>
      (item.page ?? 1) !== page || (!covers && (type === "mask" || item.lifted)));
  }
  return next;
}

/** Old highlighter marks were always yellow, whatever colour they carry. */
export function highlighterColor(stroke) {
  return stroke.tint || "#FFEB3B";
}

/** Whether loaded marks belong to a tool we draw. */
export function isInk(stroke) {
  return stroke?.tool === TOOL_PEN || stroke?.tool === TOOL_HIGHLIGHTER;
}

/** A note's paper is a soft version of its colour, so the writing stays easy to read. */
export function noteColors(color) {
  if (!color) return { background: "#fef08a", text: "#1f2937" };
  if (color === BLACK) return { background: BLACK, text: WHITE };
  const channel = (at) => Math.round(parseInt(color.slice(at, at + 2), 16) * 0.62 + 255 * 0.38);
  return { background: `rgb(${channel(1)}, ${channel(3)}, ${channel(5)})`, text: BLACK };
}

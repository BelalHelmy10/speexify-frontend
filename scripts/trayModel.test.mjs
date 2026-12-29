import test from "node:test";
import assert from "node:assert/strict";
import {
  BLACK, WHITE, COVER_COLOR, TOOL_HIGHLIGHTER, TOOL_PEN, TOOL_STAMP, TRAY_COLORS,
  buildCover, buildShape, buildStamp, canUseColor, clearPage, defaultTraySettings, findMark, findMarksInArea,
  highlighterColor, isInk, markBounds, moveMarks, readTraySettings, recolorMarks, removeMarks, toggleAllCovers, toggleCover, toolColor,
} from "../app/resources/prep/trayModel.mjs";

const size = { width: 1000, height: 500 };
const empty = () => ({ strokes: [], lines: [], boxes: [], textBoxes: [], stickyNotes: [], masks: [] });
const cover = (id = "mask_5_a", page = 1) => ({ ...buildCover({ start: { x: 0.1, y: 0.1 }, end: { x: 0.4, y: 0.4 }, page, size, id }) });

test("black and white are both there, and neither can highlight", () => {
  const values = TRAY_COLORS.map((color) => color.value);
  assert.ok(values.includes(BLACK) && values.includes(WHITE));
  assert.equal(canUseColor(TOOL_PEN, WHITE), true);
  assert.equal(canUseColor(TOOL_HIGHLIGHTER, WHITE), false);
  assert.equal(canUseColor(TOOL_HIGHLIGHTER, BLACK), false);
});

test("remembered settings are used, and broken ones are ignored", () => {
  const settings = readTraySettings({ colors: { pen: WHITE, highlighter: BLACK, text: "javascript:x" }, options: { pen: "thick", shape: "blob" } }, { isTeacher: true });
  const normal = defaultTraySettings({ isTeacher: true });
  assert.equal(settings.colors.pen, WHITE);
  assert.equal(settings.colors.highlighter, normal.colors.highlighter);
  assert.equal(settings.colors.text, normal.colors.text);
  assert.equal(settings.options.pen, "thick");
  assert.equal(settings.options.shape, "circle");
  assert.deepEqual(readTraySettings(null, { isTeacher: true }), normal);
});

test("each stamp keeps its own colour", () => {
  const settings = defaultTraySettings();
  const tick = toolColor(TOOL_STAMP, settings);
  settings.options.stamp = "cross";
  assert.notEqual(toolColor(TOOL_STAMP, settings), tick);
});

test("stamps, circles and arrows are ordinary pen ink that older screens can draw", () => {
  const items = [
    ...["tick", "cross", "star", "question"].map((kind) => buildStamp(kind, { at: { x: 0.5, y: 0.5 }, color: BLACK, page: 1, size })),
    ...["circle", "arrow"].map((kind) => buildShape(kind, { start: { x: 0.2, y: 0.2 }, end: { x: 0.6, y: 0.6 }, color: BLACK, page: 1, size }).item),
  ];
  for (const item of items) {
    assert.equal(item.tool, "pen");
    assert.ok(isInk(item));
    assert.ok(item.points.length > 2);
    assert.ok(item.points.every((p) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1));
  }
});

test("a stamp near the corner stays on the page and is as tall as it is wide", () => {
  const stamp = buildStamp("cross", { at: { x: 0, y: 0 }, color: BLACK, page: 1, size });
  const box = markBounds({ type: "stroke", item: stamp }, size);
  assert.ok(box.left >= 0 && box.top >= 0);
  assert.ok(Math.abs((box.right - box.left) - (box.bottom - box.top)) < 1);
});

test("a tiny slip of the hand makes no shape or cover", () => {
  const start = { x: 0.5, y: 0.5 };
  assert.equal(buildShape("box", { start, end: { x: 0.501, y: 0.6 }, color: BLACK, page: 1, size }), null);
  assert.equal(buildShape("line", { start, end: { x: 0.503, y: 0.5 }, color: BLACK, page: 1, size }), null);
  assert.equal(buildCover({ start, end: { x: 0.502, y: 0.502 }, page: 1, size }), null);
});

test("lifting a cover leaves no mask, so a screen without covers shows the answer too", () => {
  const before = { ...empty(), masks: [cover()] };
  const lifted = { ...before, ...toggleCover(before, "mask_5_a") };
  assert.equal(lifted.masks.length, 0);
  assert.equal(lifted.boxes[0].lifted, true);
  assert.equal(lifted.boxes[0].color, COVER_COLOR);
  const back = { ...lifted, ...toggleCover(lifted, "mask_5_a") };
  assert.deepEqual(back.masks, before.masks);
  assert.deepEqual(back.boxes, []);
  assert.equal(toggleCover(before, "missing"), null);
});

test("lift all works on this page only, then covers them again", () => {
  const before = { ...empty(), masks: [cover("mask_1_a"), cover("mask_2_b"), cover("mask_3_c", 2)] };
  const lifted = { ...before, ...toggleAllCovers(before, 1) };
  assert.deepEqual(lifted.masks.map((m) => m.id), ["mask_3_c"]);
  assert.equal(lifted.boxes.length, 2);
  const back = { ...lifted, ...toggleAllCovers(lifted, 1) };
  assert.equal(back.masks.length, 3);
  assert.equal(toggleAllCovers(empty(), 1), null);
});

test("the newest mark is found first, and other pages are left alone", () => {
  const line = (id, page = 1) => ({ id, x1: 0.1, y1: 0.5, x2: 0.9, y2: 0.5, color: BLACK, page });
  const state = { ...empty(), lines: [line("line_20_b"), line("line_10_a"), line("line_30_c", 2)] };
  assert.equal(findMark(state, { x: 0.5, y: 0.5 }, { page: 1, size }).item.id, "line_20_b");
  assert.equal(findMark(state, { x: 0.5, y: 0.7 }, { page: 1, size }), null);
});

test("ink is found between its points, not only on them", () => {
  const state = { ...empty(), strokes: [{ id: "stroke_1_a", tool: "pen", page: 1, points: [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.1 }] }] };
  assert.ok(findMark(state, { x: 0.5, y: 0.1 }, { page: 1, size }));
});

test("learners can't reach covers", () => {
  const state = { ...empty(), masks: [cover()] };
  assert.ok(findMark(state, { x: 0.2, y: 0.2 }, { page: 1, size }));
  assert.equal(findMark(state, { x: 0.2, y: 0.2 }, { page: 1, size, covers: false }), null);
  assert.equal(findMarksInArea(state, { x: 0, y: 0 }, { x: 1, y: 1 }, { page: 1, size, covers: false }).length, 0);
  assert.equal(clearPage(state, 1, { covers: false }).masks.length, 1);
  assert.equal(clearPage(state, 1).masks.length, 0);
});

test("inside a lifted cover you can write, unless the tool is for covers", () => {
  const state = { ...empty(), boxes: [{ ...cover(), lifted: true, color: COVER_COLOR }] };
  const at = { x: 0.25, y: 0.25 };
  assert.equal(findMark(state, at, { page: 1, size }), null);
  assert.ok(findMark(state, at, { page: 1, size, liftedInside: true }));
});

test("moving stops at the edge of the page and keeps newer text", () => {
  const box = { id: "text_1_a", x: 0.5, y: 0.5, width: 100, text: "I am", page: 1 };
  const started = [{ type: "text", item: box }];
  const measured = new Map([[box.id, { left: 450, right: 550, top: 240, bottom: 260 }]]);
  const state = { ...empty(), textBoxes: [{ ...box, text: "I am happy" }] };
  const near = moveMarks(state, started, 0.1, -0.1, size, measured).textBoxes[0];
  assert.ok(Math.abs(near.x - 0.6) < 1e-9 && Math.abs(near.y - 0.4) < 1e-9);
  assert.equal(near.text, "I am happy");
  const far = moveMarks(state, started, 5, 5, size, measured).textBoxes[0];
  assert.ok(Math.abs(far.x - 0.95) < 1e-9 && Math.abs(far.y - 0.98) < 1e-9);
});

test("recolouring changes text, notes and ink, but not covers or unusable highlighter colours", () => {
  const state = {
    ...empty(),
    strokes: [{ id: "a", tool: "pen", color: BLACK, points: [] }, { id: "h", tool: TOOL_HIGHLIGHTER, color: BLACK, points: [] }],
    textBoxes: [{ id: "t", color: BLACK, colorRuns: [{ start: 0, end: 1, color: BLACK }] }],
    masks: [cover("m")],
  };
  const marks = [{ type: "stroke", id: "a" }, { type: "stroke", id: "h" }, { type: "text", id: "t" }, { type: "mask", id: "m" }];
  const blue = recolorMarks(state, marks, "#2f80f7");
  assert.equal(blue.strokes[0].color, "#2f80f7");
  assert.equal(highlighterColor(blue.strokes[1]), "#2f80f7");
  assert.deepEqual(blue.textBoxes[0].colorRuns, []);
  assert.equal(blue.masks, undefined);
  assert.equal(highlighterColor(recolorMarks(state, marks, WHITE).strokes[1]), "#FFEB3B");
});

test("removing marks touches only the lists they are in", () => {
  const state = { ...empty(), lines: [{ id: "x" }, { id: "y" }], boxes: [{ id: "x" }] };
  assert.deepEqual(removeMarks(state, [{ type: "line", id: "x" }]), { lines: [{ id: "y" }] });
});

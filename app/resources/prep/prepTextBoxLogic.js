// app/resources/prep/prepTextBoxLogic.js

import { isTextRTL } from "./prepAnnotationUtils";
import { markId } from "./trayModel.mjs";

const TEXT_RESIZE_PADDING_PX = 8;
const TEXT_RESIZE_MIN_WIDTH_PX = 56;
const TEXT_RESIZE_MIN_FONT_SIZE = 8;
const TEXT_RESIZE_MAX_FONT_SIZE = 120;

function clampNumber(value, min, max) {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

function roundToTenth(value) {
  return Math.round(value * 10) / 10;
}

function roundNormalized(value) {
  return Math.round(value * 100000) / 100000;
}

function getTextResizeFrame(box, rect, annotationScale = 1) {
  const containerWidth = Math.max(rect?.width || 1000, 1);
  const scale = annotationScale > 0 ? annotationScale : 1;
  const padding = Math.min(TEXT_RESIZE_PADDING_PX, Math.max(0, containerWidth / 4));
  const maxWidth = Math.max(TEXT_RESIZE_MIN_WIDTH_PX, containerWidth - padding * 2);
  const minWidth = Math.min(
    Math.max((box.minWidth || TEXT_RESIZE_MIN_WIDTH_PX) * scale, TEXT_RESIZE_MIN_WIDTH_PX),
    maxWidth
  );
  const startWidth = clampNumber((box.width || 150) * scale, minWidth, maxWidth);
  const startCenterPx = clampNumber(
    (box.x ?? 0.5) * containerWidth,
    startWidth / 2,
    containerWidth - startWidth / 2
  );

  return {
    containerWidth,
    scale,
    padding,
    minWidth,
    maxWidth,
    startWidth,
    startCenterPx,
    startBoxX: startCenterPx / containerWidth,
    startLeft: startCenterPx - startWidth / 2,
    startRight: startCenterPx + startWidth / 2,
  };
}

function getResizedBoxFromEdges(leftPx, rightPx, state) {
  const width = clampNumber(rightPx - leftPx, state.minWidth, state.maxWidth);
  const centerPx = leftPx + width / 2;
  const x = clampNumber(centerPx / state.containerWidth, 0, 1);

  return {
    x: roundNormalized(x),
    width: Math.round(width / state.scale),
  };
}

function mergeColorRuns(runs) {
  return runs.reduce((merged, run) => {
    if (!run || run.end <= run.start) return merged;
    const color = run.color || "#111111";
    const previous = merged[merged.length - 1];

    if (previous && previous.color === color && previous.end === run.start) {
      previous.end = run.end;
      return merged;
    }

    merged.push({ start: run.start, end: run.end, color });
    return merged;
  }, []);
}

export function normalizePrepTextColorRuns(text = "", colorRuns = [], fallbackColor = "#111111") {
  const length = String(text).length;
  if (length === 0) return [];

  const normalizedRuns = Array.isArray(colorRuns)
    ? colorRuns
      .map((run) => ({
        start: clampNumber(Number(run.start) || 0, 0, length),
        end: clampNumber(Number(run.end) || 0, 0, length),
        color: run.color || fallbackColor,
      }))
      .filter((run) => run.end > run.start)
      .sort((a, b) => a.start - b.start || a.end - b.end)
    : [];

  const filled = [];
  let cursor = 0;

  normalizedRuns.forEach((run) => {
    if (run.start > cursor) {
      filled.push({ start: cursor, end: run.start, color: fallbackColor });
    }

    const start = Math.max(run.start, cursor);
    const end = Math.max(start, run.end);
    if (end > start) {
      filled.push({ start, end, color: run.color || fallbackColor });
      cursor = end;
    }
  });

  if (cursor < length) {
    filled.push({ start: cursor, end: length, color: fallbackColor });
  }

  return mergeColorRuns(filled);
}

export function getPrepTextColorSegments(text = "", colorRuns = [], fallbackColor = "#111111") {
  const value = String(text);
  return normalizePrepTextColorRuns(value, colorRuns, fallbackColor)
    .map((run) => ({
      color: run.color || fallbackColor,
      text: value.slice(run.start, run.end),
    }))
    .filter((segment) => segment.text.length > 0);
}

function updateTextColorRunsForTextChange({
  oldText,
  newText,
  colorRuns,
  insertColor,
  fallbackColor,
}) {
  const oldValue = String(oldText || "");
  const newValue = String(newText || "");

  if (newValue.length === 0) return [];
  if (oldValue === newValue) {
    return normalizePrepTextColorRuns(newValue, colorRuns, fallbackColor);
  }

  let prefixLength = 0;
  const sharedPrefixLimit = Math.min(oldValue.length, newValue.length);
  while (
    prefixLength < sharedPrefixLimit &&
    oldValue[prefixLength] === newValue[prefixLength]
  ) {
    prefixLength += 1;
  }

  let suffixLength = 0;
  while (
    suffixLength < oldValue.length - prefixLength &&
    suffixLength < newValue.length - prefixLength &&
    oldValue[oldValue.length - 1 - suffixLength] ===
      newValue[newValue.length - 1 - suffixLength]
  ) {
    suffixLength += 1;
  }

  const oldReplaceEnd = oldValue.length - suffixLength;
  const newReplaceEnd = newValue.length - suffixLength;
  const insertedLength = Math.max(0, newReplaceEnd - prefixLength);
  const delta = newValue.length - oldValue.length;
  const oldRuns = normalizePrepTextColorRuns(oldValue, colorRuns, fallbackColor);
  const nextRuns = [];

  oldRuns.forEach((run) => {
    if (run.end <= prefixLength) {
      nextRuns.push(run);
      return;
    }

    if (run.start >= oldReplaceEnd) {
      nextRuns.push({
        ...run,
        start: run.start + delta,
        end: run.end + delta,
      });
      return;
    }

    if (run.start < prefixLength) {
      nextRuns.push({ ...run, end: prefixLength });
    }

    if (run.end > oldReplaceEnd) {
      nextRuns.push({
        ...run,
        start: newReplaceEnd,
        end: run.end + delta,
      });
    }
  });

  if (insertedLength > 0) {
    nextRuns.push({
      start: prefixLength,
      end: prefixLength + insertedLength,
      color: insertColor || fallbackColor,
    });
  }

  return mergeColorRuns(
    nextRuns
      .map((run) => ({
        start: clampNumber(run.start, 0, newValue.length),
        end: clampNumber(run.end, 0, newValue.length),
        color: run.color || fallbackColor,
      }))
      .filter((run) => run.end > run.start)
      .sort((a, b) => a.start - b.start || a.end - b.end)
  );
}

export function applyPrepTextColorRange(box, start, end, color) {
  const text = String(box?.text || "");
  const length = text.length;
  const rangeStart = clampNumber(Math.min(start, end), 0, length);
  const rangeEnd = clampNumber(Math.max(start, end), 0, length);

  if (!box || rangeStart === rangeEnd) return box;

  const fallbackColor = box.color || color || "#111111";
  const runs = normalizePrepTextColorRuns(text, box.colorRuns, fallbackColor);
  const nextRuns = [];

  runs.forEach((run) => {
    if (run.end <= rangeStart || run.start >= rangeEnd) {
      nextRuns.push(run);
      return;
    }

    if (run.start < rangeStart) {
      nextRuns.push({ ...run, end: rangeStart });
    }

    nextRuns.push({
      start: Math.max(run.start, rangeStart),
      end: Math.min(run.end, rangeEnd),
      color,
    });

    if (run.end > rangeEnd) {
      nextRuns.push({ ...run, start: rangeEnd });
    }
  });

  const colorRuns = mergeColorRuns(
    nextRuns
      .filter((run) => run.end > run.start)
      .sort((a, b) => a.start - b.start || a.end - b.end)
  );

  return {
    ...box,
    color: rangeStart === 0 && rangeEnd === length ? color : box.color,
    colorRuns,
  };
}

/** New text starts where the page was pressed; its place is stored as its middle. */
export function createPrepTextBox(point, { color, fontSize, page }) {
  const width = 120;
  const half = width / 2 / 800;
  return {
    id: markId("text"),
    x: Math.min(1 - half, point.x + half),
    y: point.y,
    text: "",
    color,
    colorRuns: [],
    fontSize,
    width,
    minWidth: 60,
    autoWidth: true,
    dir: "ltr",
    page,
  };
}

export function updatePrepTextBoxText(id, text, ctx) {
  const {
    setTextBoxes,
    autoFitTextBoxWidthIfNeeded,
    scheduleSaveAnnotations,
    scheduleBroadcastAnnotations,
    autoResizeTextarea,
  } = ctx;

  setTextBoxes((prev) => {
    const updated = prev.map((tbox) => {
      if (tbox.id !== id) return tbox;

      let detectedDir = tbox.dir || "ltr";
      if (text && text.length > 0 && (!tbox.text || tbox.text.length === 0)) {
        detectedDir = isTextRTL(text) ? "rtl" : "ltr";
      }

      const withText = {
        ...tbox,
        text,
        dir: detectedDir,
        colorRuns: updateTextColorRunsForTextChange({
          oldText: tbox.text,
          newText: text,
          colorRuns: tbox.colorRuns,
          insertColor: tbox.color,
          fallbackColor: tbox.color,
        }),
      };
      return autoFitTextBoxWidthIfNeeded(withText, text);
    });

    scheduleSaveAnnotations({ textBoxes: updated });
    scheduleBroadcastAnnotations({ textBoxes: updated });

    return updated;
  });

  setTimeout(() => autoResizeTextarea(id), 0);
}

export function startPrepFontSizeResize(e, box, ctx) {
  const {
    containerRef,
    canvasRef,
    setWidthResizeState,
    setTextBoxes,
    setResizeState,
    annotationScale,
  } = ctx;

  e.stopPropagation();
  e.preventDefault();

  const container = containerRef.current || canvasRef.current;
  const rect = container?.getBoundingClientRect();
  const frame = getTextResizeFrame(box, rect, annotationScale);

  setWidthResizeState(null);
  setTextBoxes((prev) =>
    prev.map((t) => (t.id === box.id ? { ...t, autoWidth: false } : t))
  );

  setResizeState({
    id: box.id,
    startX: e.clientX,
    startY: e.clientY,
    startFontSize: box.fontSize || 16,
    ...frame,
  });
}

export function handlePrepFontSizeResize(e, ctx) {
  const {
    resizeState,
    setTextBoxes,
    scheduleSaveAnnotations,
    scheduleBroadcastAnnotations,
    autoResizeTextarea,
  } = ctx;

  if (!resizeState) return;

  const deltaX = e.clientX - resizeState.startX;
  const deltaY = e.clientY - resizeState.startY;
  const newFontSize = clampNumber(
    resizeState.startFontSize + (deltaY * 0.16 + deltaX * 0.04) / resizeState.scale,
    TEXT_RESIZE_MIN_FONT_SIZE,
    TEXT_RESIZE_MAX_FONT_SIZE
  );

  const fixedLeft = clampNumber(
    resizeState.startLeft,
    resizeState.padding,
    resizeState.containerWidth - resizeState.minWidth - resizeState.padding
  );
  const rightLimit = resizeState.containerWidth - resizeState.padding;
  const movingRight = clampNumber(
    resizeState.startRight + deltaX,
    fixedLeft + resizeState.minWidth,
    rightLimit
  );
  const resizedBox = getResizedBoxFromEdges(fixedLeft, movingRight, resizeState);

  setTextBoxes((prev) => {
    const updated = prev.map((tbox) => {
      if (tbox.id !== resizeState.id) return tbox;

      return {
        ...tbox,
        ...resizedBox,
        fontSize: roundToTenth(newFontSize),
        autoWidth: false,
      };
    });

    scheduleSaveAnnotations({ textBoxes: updated });
    scheduleBroadcastAnnotations({ textBoxes: updated });
    return updated;
  });

  setTimeout(() => autoResizeTextarea(resizeState.id), 0);
}

export function stopPrepFontSizeResize(ctx) {
  const { resizeState, setResizeState, saveAnnotations, broadcastAnnotations } = ctx;

  if (!resizeState) return;
  setResizeState(null);
  saveAnnotations({}, { includeCanvas: true });
  broadcastAnnotations({}, { includeCanvas: true });
}

export function startPrepWidthResize(e, box, direction, ctx) {
  const {
    containerRef,
    canvasRef,
    setWidthResizeState,
    setTextBoxes,
    annotationScale,
  } = ctx;

  e.stopPropagation();
  e.preventDefault();

  const container = containerRef.current || canvasRef.current;
  const rect = container?.getBoundingClientRect();
  const frame = getTextResizeFrame(box, rect, annotationScale);

  setWidthResizeState({
    id: box.id,
    startX: e.clientX,
    direction,
    ...frame,
  });

  setTextBoxes((prev) =>
    prev.map((tbox) =>
      tbox.id === box.id ? { ...tbox, autoWidth: false } : tbox
    )
  );
}

export function handlePrepWidthResize(e, ctx) {
  const {
    widthResizeState,
    setTextBoxes,
    scheduleSaveAnnotations,
    scheduleBroadcastAnnotations,
    autoResizeTextarea,
  } = ctx;

  if (!widthResizeState) return;

  const deltaX = e.clientX - widthResizeState.startX;

  setTextBoxes((prev) => {
    const updated = prev.map((tbox) => {
      if (tbox.id !== widthResizeState.id) return tbox;

      let leftPx = widthResizeState.startLeft;
      let rightPx = widthResizeState.startRight;

      if (widthResizeState.direction === "right") {
        leftPx = clampNumber(
          widthResizeState.startLeft,
          widthResizeState.padding,
          widthResizeState.containerWidth - widthResizeState.minWidth - widthResizeState.padding
        );
        rightPx = clampNumber(
          widthResizeState.startRight + deltaX,
          leftPx + widthResizeState.minWidth,
          widthResizeState.containerWidth - widthResizeState.padding
        );
      } else {
        rightPx = clampNumber(
          widthResizeState.startRight,
          widthResizeState.minWidth + widthResizeState.padding,
          widthResizeState.containerWidth - widthResizeState.padding
        );
        leftPx = clampNumber(
          widthResizeState.startLeft + deltaX,
          widthResizeState.padding,
          rightPx - widthResizeState.minWidth
        );
      }

      return {
        ...tbox,
        ...getResizedBoxFromEdges(leftPx, rightPx, widthResizeState),
        autoWidth: false,
      };
    });

    scheduleSaveAnnotations({ textBoxes: updated });
    scheduleBroadcastAnnotations({ textBoxes: updated });
    return updated;
  });

  setTimeout(() => autoResizeTextarea(widthResizeState.id), 0);
}

export function stopPrepWidthResize(ctx) {
  const {
    widthResizeState,
    setWidthResizeState,
    saveAnnotations,
    broadcastAnnotations,
  } = ctx;

  if (!widthResizeState) return;
  setWidthResizeState(null);
  saveAnnotations({}, { includeCanvas: true });
  broadcastAnnotations({}, { includeCanvas: true });
}

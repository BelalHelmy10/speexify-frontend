// app/resources/prep/prepAnnotationUtils.js

import {
  COVER_COLOR, TOOL_HIGHLIGHTER, highlighterColor, noteColors, stampDot, strokeUnit,
} from "./trayModel.mjs";

export const POINTER_COLORS = [
  "#ef4444",
  "#3b82f6",
  "#15803d",
  "#f97316",
  "#a855f7",
  "#06b6d4",
  "#eab308",
];

// Text and notes are sized for a page this wide.
const REFERENCE_WIDTH = 800;
const FONT = 'Outfit, Inter, system-ui, sans-serif';

export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export function smoothPathCatmullRom(points, tension = 0.5) {
  if (!points || points.length < 2) return "";
  if (points.length === 2) {
    return `M ${points[0].x},${points[0].y} L ${points[1].x},${points[1].y}`;
  }

  const pts = points;
  const n = pts.length;
  let path = `M ${pts[0].x},${pts[0].y}`;

  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[Math.min(n - 1, i + 1)];
    const p3 = pts[Math.min(n - 1, i + 2)];

    const cp1x = p1.x + ((p2.x - p0.x) * tension) / 6;
    const cp1y = p1.y + ((p2.y - p0.y) * tension) / 6;
    const cp2x = p2.x - ((p3.x - p1.x) * tension) / 6;
    const cp2y = p2.y - ((p3.y - p1.y) * tension) / 6;

    path += ` C ${cp1x},${cp1y} ${cp2x},${cp2y} ${p2.x},${p2.y}`;
  }

  return path;
}

export function getZIndexFromId(id) {
  const timestamp = getTimestampFromId(id);
  if (!timestamp) return 10000;

  return 10000 + (timestamp % 1000000000);
}

export function getTimestampFromId(id) {
  if (!id) return 0;
  const match = id.match(/_(\d+)_/);
  if (!match) return 0;
  return parseInt(match[1], 10);
}

export function isTextRTL(text) {
  if (!text || text.length === 0) return false;
  const trimmed = text.trimStart();
  if (!trimmed) return false;
  const rtlPattern = /^[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB00-\uFDFF\uFE70-\uFEFF\u0700-\u074F]/;
  return rtlPattern.test(trimmed);
}

export function colorForId(id) {
  const s = String(id || "");
  let hash = 0;
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  return POINTER_COLORS[hash % POINTER_COLORS.length];
}

export function getDetectedShape(points) {
  if (!points || points.length < 10) return null;

  const start = points[0];
  const end = points[points.length - 1];
  const dist = Math.hypot(start.x - end.x, start.y - end.y);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  points.forEach((p) => {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  });
  const width = maxX - minX;
  const height = maxY - minY;
  if (width === 0 || height === 0) return null;
  const diag = Math.hypot(width, height);

  if (dist > diag * 0.25) return null;

  let totalDistToEdge = 0;
  points.forEach((p) => {
    const dx = Math.min(Math.abs(p.x - minX), Math.abs(p.x - maxX));
    const dy = Math.min(Math.abs(p.y - minY), Math.abs(p.y - maxY));
    totalDistToEdge += Math.min(dx, dy);
  });
  const avgDistToEdge = totalDistToEdge / points.length;

  if (avgDistToEdge < ((width + height) / 2) * 0.08) {
    return [
      { x: minX, y: minY },
      { x: maxX, y: minY },
      { x: maxX, y: maxY },
      { x: minX, y: maxY },
      { x: minX, y: minY },
    ];
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = width / 2;
  const ry = height / 2;

  let errorSum = 0;
  points.forEach((p) => {
    const val = Math.pow((p.x - cx) / rx, 2) + Math.pow((p.y - cy) / ry, 2);
    errorSum += Math.abs(val - 1);
  });
  const avgError = errorSum / points.length;

  if (avgError < 0.2) {
    const newPoints = [];
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const theta = (i / steps) * 2 * Math.PI;
      newPoints.push({
        x: cx + rx * Math.cos(theta),
        y: cy + ry * Math.sin(theta),
      });
    }
    return newPoints;
  }

  return null;
}

function drawStroke(ctx, stroke, width, height) {
  if (!stroke.points?.length) return;
  const highlight = stroke.tool === TOOL_HIGHLIGHTER;
  const color = highlight ? highlighterColor(stroke) : stroke.color || "#111111";
  const lineWidth = (stroke.strokeWidth || (highlight ? 12 : 3)) * strokeUnit(width, height);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  if (highlight) {
    ctx.globalAlpha = 0.6;
    ctx.globalCompositeOperation = "multiply";
  }
  ctx.beginPath();
  stroke.points.forEach((p, index) => {
    if (index === 0) ctx.moveTo(p.x * width, p.y * height);
    else ctx.lineTo(p.x * width, p.y * height);
  });
  if (stroke.stamp === "star") ctx.fill();
  ctx.stroke();
  const dot = stampDot(stroke);
  if (dot) {
    ctx.beginPath();
    ctx.arc(dot.x * width, dot.y * height, lineWidth * 0.62, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function markWidth(item, width, height) {
  return item.strokeWidth ? item.strokeWidth * strokeUnit(width, height) : (2 * width) / REFERENCE_WIDTH;
}

function drawLineOnContext(ctx, line, width, height) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(line.x1 * width, line.y1 * height);
  ctx.lineTo(line.x2 * width, line.y2 * height);
  ctx.strokeStyle = line.color || "#111111";
  ctx.lineWidth = markWidth(line, width, height);
  ctx.stroke();
  ctx.restore();
}

function drawBoxOnContext(ctx, box, width, height) {
  if (box.lifted) return; // the answer is showing; its outline is only for the lesson
  ctx.save();
  ctx.lineJoin = "round";
  ctx.strokeStyle = box.color || "#111111";
  ctx.lineWidth = markWidth(box, width, height);
  ctx.strokeRect(box.x * width, box.y * height, box.width * width, box.height * height);
  ctx.restore();
}

function sanitizeExportName(name) {
  return String(name || "speexify-export")
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80) || "speexify-export";
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.download = fileName;
  link.href = url;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Failed to create export blob"));
      },
      type,
      quality
    );
  });
}

function concatUint8Arrays(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  parts.forEach((part) => {
    out.set(part, offset);
    offset += part.length;
  });
  return out;
}

function makePdfObject(id, body) {
  return `${id} 0 obj\n${body}\nendobj\n`;
}

async function createPdfBlobFromCanvas(canvas) {
  const encoder = new TextEncoder();
  const jpegBlob = await canvasToBlob(canvas, "image/jpeg", 0.94);
  const imageBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const pageWidth = Math.round(canvas.width);
  const pageHeight = Math.round(canvas.height);
  const content = `q\n${pageWidth} 0 0 ${pageHeight} 0 0 cm\n/Im0 Do\nQ`;

  const objects = [
    encoder.encode(makePdfObject(1, "<< /Type /Catalog /Pages 2 0 R >>")),
    encoder.encode(makePdfObject(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>")),
    encoder.encode(
      makePdfObject(
        3,
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`
      )
    ),
    concatUint8Arrays([
      encoder.encode(
        `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pageWidth} /Height ${pageHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imageBytes.length} >>\nstream\n`
      ),
      imageBytes,
      encoder.encode("\nendstream\nendobj\n"),
    ]),
    encoder.encode(
      makePdfObject(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`)
    ),
  ];

  const header = encoder.encode("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const offsets = [0];
  let cursor = header.length;
  objects.forEach((obj) => {
    offsets.push(cursor);
    cursor += obj.length;
  });

  const xrefStart = cursor;
  const xrefRows = ["xref", `0 ${objects.length + 1}`, "0000000000 65535 f "];
  for (let i = 1; i <= objects.length; i += 1) {
    xrefRows.push(`${String(offsets[i]).padStart(10, "0")} 00000 n `);
  }
  const trailer = [
    ...xrefRows,
    "trailer",
    `<< /Size ${objects.length + 1} /Root 1 0 R >>`,
    "startxref",
    String(xrefStart),
    "%%EOF",
  ].join("\n");

  return new Blob([header, ...objects, encoder.encode(trailer)], {
    type: "application/pdf",
  });
}

function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, options = {}) {
  const preserveBreaks = options.preserveBreaks ?? true;
  const paragraphs = preserveBreaks ? String(text || "").split(/\r\n|\r|\n/) : [String(text || "")];
  let cursorY = y;

  paragraphs.forEach((paragraph, paragraphIndex) => {
    const words = paragraph.split(/(\s+)/).filter(Boolean);
    let line = "";

    if (!words.length) {
      cursorY += lineHeight;
      return;
    }

    words.forEach((word) => {
      const test = `${line}${word}`;
      if (line && ctx.measureText(test).width > maxWidth) {
        ctx.fillText(line.trimEnd(), x, cursorY);
        line = word.trimStart();
        cursorY += lineHeight;
      } else {
        line = test;
      }
    });

    if (line) {
      ctx.fillText(line.trimEnd(), x, cursorY);
      cursorY += lineHeight;
    }

    if (paragraphIndex < paragraphs.length - 1) {
      cursorY += lineHeight * 0.15;
    }
  });

  return cursorY;
}

function normalizeCanvasTextColorRuns(text = "", colorRuns = [], fallbackColor = "black") {
  const value = String(text || "");
  const length = value.length;
  if (!length) return [];

  const runs = Array.isArray(colorRuns)
    ? colorRuns
      .map((run) => ({
        start: Math.max(0, Math.min(length, Number(run.start) || 0)),
        end: Math.max(0, Math.min(length, Number(run.end) || 0)),
        color: run.color || fallbackColor,
      }))
      .filter((run) => run.end > run.start)
      .sort((a, b) => a.start - b.start || a.end - b.end)
    : [];

  const filled = [];
  let cursor = 0;

  runs.forEach((run) => {
    if (run.start > cursor) {
      filled.push({ start: cursor, end: run.start, color: fallbackColor });
    }

    const start = Math.max(run.start, cursor);
    if (run.end > start) {
      filled.push({ start, end: run.end, color: run.color || fallbackColor });
      cursor = run.end;
    }
  });

  if (cursor < length) {
    filled.push({ start: cursor, end: length, color: fallbackColor });
  }

  return filled.reduce((merged, run) => {
    const previous = merged[merged.length - 1];
    if (previous && previous.color === run.color && previous.end === run.start) {
      previous.end = run.end;
      return merged;
    }
    merged.push(run);
    return merged;
  }, []);
}

function getCanvasTextColorSegments(text = "", colorRuns = [], fallbackColor = "black") {
  const value = String(text || "");
  return normalizeCanvasTextColorRuns(value, colorRuns, fallbackColor)
    .map((run) => ({
      color: run.color || fallbackColor,
      text: value.slice(run.start, run.end),
    }))
    .filter((segment) => segment.text.length > 0);
}

function drawInlineColorSegments(ctx, segments, x, y) {
  let cursorX = x;

  segments.forEach((segment) => {
    ctx.fillStyle = segment.color || "black";
    ctx.fillText(segment.text, cursorX, y);
    cursorX += ctx.measureText(segment.text).width;
  });
}

function drawRichWrappedText(ctx, segments, x, y, maxWidth, lineHeight) {
  let cursorX = x;
  let cursorY = y;
  const right = x + maxWidth;

  const newLine = () => {
    cursorX = x;
    cursorY += lineHeight;
  };

  const drawToken = (token, color) => {
    if (!token) return;

    ctx.fillStyle = color || "black";
    const isWhitespace = /^\s+$/.test(token);
    const tokenWidth = ctx.measureText(token).width;

    if (isWhitespace && cursorX === x) return;

    if (!isWhitespace && cursorX > x && cursorX + tokenWidth > right) {
      newLine();
    }

    if (!isWhitespace && tokenWidth > maxWidth) {
      Array.from(token).forEach((char) => {
        const charWidth = ctx.measureText(char).width;
        if (cursorX > x && cursorX + charWidth > right) newLine();
        ctx.fillText(char, cursorX, cursorY);
        cursorX += charWidth;
      });
      return;
    }

    ctx.fillText(token, cursorX, cursorY);
    cursorX += tokenWidth;
  };

  segments.forEach((segment) => {
    String(segment.text || "")
      .split(/(\r\n|\r|\n|\s+)/)
      .filter((token) => token.length > 0)
      .forEach((token) => {
        if (/^\r\n$|^\r$|^\n$/.test(token)) {
          newLine();
          return;
        }
        drawToken(token, segment.color);
      });
  });

  return cursorY + lineHeight;
}

function drawTextBoxOnContext(ctx, tb, width, height, exportScale = 1) {
  const fontSize = (tb.fontSize || 16) * exportScale;
  const boxWidth = (tb.width || 150) * exportScale;
  const boxHeight = tb.height ? tb.height * exportScale : null;
  const x = tb.x * width - boxWidth / 2;
  const y = tb.y * height - (boxHeight || fontSize * 1.2) / 2;
  const text = tb.text || "";
  const hasManualLineBreaks = /[\r\n]/.test(text);
  const shouldWrap = hasManualLineBreaks || !tb.autoWidth;

  ctx.save();
  if (boxHeight) {
    ctx.beginPath();
    ctx.rect(x, y, boxWidth, boxHeight);
    ctx.clip();
  }
  ctx.font = `600 ${fontSize}px ${FONT}`;
  ctx.textBaseline = "top";
  const colorSegments = getCanvasTextColorSegments(
    text,
    tb.colorRuns,
    tb.color || "black"
  );

  if (shouldWrap) {
    drawRichWrappedText(ctx, colorSegments, x, y, boxWidth, fontSize * 1.2);
  } else {
    drawInlineColorSegments(ctx, colorSegments, x, y);
  }
  ctx.restore();
}

function drawMaskOnContext(ctx, mask, width, height, exportScale = 1) {
  const x = mask.x * width;
  const y = mask.y * height;
  const w = mask.width * width;
  const h = mask.height * height;
  ctx.save();
  ctx.fillStyle = mask.cover ? COVER_COLOR : "#ffffff";
  ctx.strokeStyle = "rgba(15, 23, 42, 0.18)";
  ctx.lineWidth = Math.max(1, exportScale);
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

function drawStickyNoteOnContext(ctx, note, width, height, scale) {
  const { background, text: ink } = noteColors(note.color);
  const noteWidth = 136 * scale;
  const padding = 10 * scale;
  const fontSize = 14 * scale;
  const lineHeight = fontSize * 1.3;
  const text = note.text || "";
  ctx.save();
  ctx.font = `500 ${fontSize}px ${FONT}`;
  ctx.textBaseline = "top";
  // Measure first, off the page, so the paper fits the words.
  const textHeight = drawWrappedText(ctx, text, -10000, 0, noteWidth - padding * 2, lineHeight);
  const noteHeight = Math.max(92 * scale, textHeight + padding * 2);
  const x = note.x * width - noteWidth / 2;
  const y = note.y * height - noteHeight / 2;
  ctx.shadowColor = "rgba(0, 0, 0, 0.22)";
  ctx.shadowBlur = 10 * scale;
  ctx.shadowOffsetY = 4 * scale;
  ctx.fillStyle = background;
  roundRect(ctx, x, y, noteWidth, noteHeight, 4 * scale);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = ink;
  drawWrappedText(ctx, text, x + padding, y + padding, noteWidth - padding * 2, lineHeight);
  ctx.restore();
}

function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function isVisibleOnPage(item, isPdf, pdfCurrentPage) {
  return !isPdf || (item.page ?? 1) === pdfCurrentPage;
}

function drawStackedPageAnnotations(ctx, width, height, {
  isPdf,
  pdfCurrentPage,
  strokes,
  lines,
  boxes,
  textBoxes,
  stickyNotes,
  masks,
  exportScale,
}) {
  const layeredItems = [
    ...strokes
      .filter((item) => isVisibleOnPage(item, isPdf, pdfCurrentPage))
      .map((item) => ({ type: "stroke", item })),
    ...lines
      .filter((item) => isVisibleOnPage(item, isPdf, pdfCurrentPage))
      .map((item) => ({ type: "line", item })),
    ...boxes
      .filter((item) => isVisibleOnPage(item, isPdf, pdfCurrentPage))
      .map((item) => ({ type: "box", item })),
    ...textBoxes
      .filter((item) => isVisibleOnPage(item, isPdf, pdfCurrentPage))
      .map((item) => ({ type: "text", item })),
    ...stickyNotes
      .filter((item) => isVisibleOnPage(item, isPdf, pdfCurrentPage))
      .map((item) => ({ type: "note", item })),
    ...masks
      .filter((item) => isVisibleOnPage(item, isPdf, pdfCurrentPage))
      .map((item) => ({ type: "mask", item })),
  ].sort((a, b) => getTimestampFromId(a.item.id) - getTimestampFromId(b.item.id));

  layeredItems.forEach(({ type, item }) => {
    if (type === "stroke") {
      drawStroke(ctx, item, width, height);
    } else if (type === "line") {
      drawLineOnContext(ctx, item, width, height);
    } else if (type === "box") {
      drawBoxOnContext(ctx, item, width, height);
    } else if (type === "text") {
      drawTextBoxOnContext(ctx, item, width, height, width / REFERENCE_WIDTH);
    } else if (type === "note") {
      drawStickyNoteOnContext(ctx, item, width, height, width / REFERENCE_WIDTH);
    } else if (type === "mask") {
      drawMaskOnContext(ctx, item, width, height, exportScale);
    }
  });
}

function composeAnnotatedPageCanvas({
  container,
  canvas,
  isPdf,
  pdfCurrentPage,
  strokes,
  lines,
  boxes,
  textBoxes,
  stickyNotes = [],
  masks = [],
}) {
  const pdfCanvas = isPdf
    ? container?.querySelector?.(".cpv-page-canvas")
    : null;
  const baseEl = pdfCanvas || container || canvas;
  if (!baseEl) throw new Error("Nothing is available to export.");

  const rect = baseEl.getBoundingClientRect?.();
  const cssWidth = Math.max(
    1,
    Math.round(baseEl.clientWidth || rect?.width || canvas?.width || 1)
  );
  const cssHeight = Math.max(
    1,
    Math.round(baseEl.clientHeight || rect?.height || canvas?.height || 1)
  );
  const exportScale = Math.min(2, Math.max(1, window.devicePixelRatio || 1));

  const out = document.createElement("canvas");
  out.width = Math.round(cssWidth * exportScale);
  out.height = Math.round(cssHeight * exportScale);
  const ctx = out.getContext("2d");
  if (!ctx) throw new Error("Could not prepare export canvas.");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, out.width, out.height);

  if (pdfCanvas) {
    ctx.drawImage(pdfCanvas, 0, 0, out.width, out.height);
  }

  drawStackedPageAnnotations(ctx, out.width, out.height, {
    isPdf,
    pdfCurrentPage,
    strokes,
    lines,
    boxes,
    textBoxes,
    stickyNotes,
    masks,
    exportScale,
  });

  return out;
}

export async function exportAnnotatedPage({
  format = "png",
  container,
  canvas,
  isPdf,
  pdfCurrentPage,
  strokes,
  lines,
  boxes,
  textBoxes,
  stickyNotes,
  masks,
  fileBaseName,
}) {
  const out = composeAnnotatedPageCanvas({
    container,
    canvas,
    isPdf,
    pdfCurrentPage,
    strokes,
    lines,
    boxes,
    textBoxes,
    stickyNotes,
    masks,
  });

  const suffix = isPdf ? `page-${pdfCurrentPage}` : "annotations";
  const baseName = `${sanitizeExportName(fileBaseName)}-${suffix}`;

  if (format === "pdf") {
    const pdfBlob = await createPdfBlobFromCanvas(out);
    downloadBlob(pdfBlob, `${baseName}.pdf`);
    return;
  }

  const pngBlob = await canvasToBlob(out, "image/png");
  downloadBlob(pngBlob, `${baseName}.png`);
}

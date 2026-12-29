// app/resources/prep/PrepSvgAnnotationsLayer.jsx

import { getZIndexFromId, smoothPathCatmullRom } from "./prepAnnotationUtils";
import { COVER_COLOR, TOOL_HIGHLIGHTER, TOOL_MASK, TOOL_SELECT, buildShape, highlighterColor, onPage, stampDot, strokeUnit } from "./trayModel.mjs";

const FILL = { position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" };
const ON_TOP = 1900000000;

function Sheet({ size, z, blend, children }) {
  // Pixels, not shares of the page, so lines are as thick across as down.
  // The blend is on the sheet itself: inside it there is no page to mix with.
  return (
    <svg className="annotation-svg-layer" viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none"
      style={{ ...FILL, zIndex: z, mixBlendMode: blend }} aria-hidden="true">
      {children}
    </svg>
  );
}

function strokePath(stroke, size) {
  const points = stroke.points.map((p) => ({ x: p.x * size.width, y: p.y * size.height }));
  if (points.length > 2 && !stroke.shape && !stroke.stamp && stroke.tool !== TOOL_HIGHLIGHTER) return smoothPathCatmullRom(points, 0.5);
  return `M ${points.map((p) => `${p.x},${p.y}`).join(" L ")}${points.length === 1 ? " h 0.1" : ""}`;
}

function Ink({ stroke, size, unit, picked }) {
  const highlight = stroke.tool === TOOL_HIGHLIGHTER;
  const width = (stroke.strokeWidth || (highlight ? 12 : 3)) * unit;
  const d = strokePath(stroke, size);
  const dot = stampDot(stroke);
  const color = highlight ? highlighterColor(stroke) : stroke.color || "#111";
  const round = { strokeLinecap: "round", strokeLinejoin: "round" };
  return (
    <>
      {picked && <path d={d} fill="none" stroke={COVER_COLOR} strokeOpacity="0.35" strokeWidth={width + 10} {...round} />}
      <path d={d} fill={stroke.stamp === "star" ? color : "none"} stroke={color} strokeOpacity={highlight ? 0.6 : 1} strokeWidth={width} {...round} />
      {dot && <circle cx={dot.x * size.width} cy={dot.y * size.height} r={width * 0.62} fill={color} />}
    </>
  );
}

function Line({ line, size, unit, picked }) {
  const at = { x1: line.x1 * size.width, y1: line.y1 * size.height, x2: line.x2 * size.width, y2: line.y2 * size.height, strokeLinecap: "round" };
  const width = line.strokeWidth ? line.strokeWidth * unit : 2;
  return (
    <>
      {picked && <line {...at} stroke={COVER_COLOR} strokeOpacity="0.35" strokeWidth={width + 10} />}
      <line {...at} stroke={line.color || "#111"} strokeWidth={width} />
    </>
  );
}

function Box({ box, size, unit, picked }) {
  const at = { x: box.x * size.width, y: box.y * size.height, width: box.width * size.width, height: box.height * size.height };
  if (box.lifted) {
    return <rect {...at} rx="6" fill={COVER_COLOR} fillOpacity="0.05" stroke={COVER_COLOR} strokeWidth={picked ? 3 : 1.6} strokeDasharray="1 6" strokeLinecap="round" />;
  }
  const width = box.strokeWidth ? box.strokeWidth * unit : 2;
  return (
    <>
      {picked && <rect {...at} fill="none" stroke={COVER_COLOR} strokeOpacity="0.35" strokeWidth={width + 10} strokeLinejoin="round" />}
      <rect {...at} fill="none" stroke={box.color || "#111"} strokeWidth={width} strokeLinejoin="round" />
    </>
  );
}

function Draft({ draft, size, unit, shape, color, page }) {
  const { start, end, kind } = draft;
  if (kind === TOOL_SELECT || kind === TOOL_MASK) {
    const at = {
      x: Math.min(start.x, end.x) * size.width, y: Math.min(start.y, end.y) * size.height,
      width: Math.abs(end.x - start.x) * size.width, height: Math.abs(end.y - start.y) * size.height,
    };
    return kind === TOOL_MASK
      ? <rect {...at} rx="6" fill={COVER_COLOR} fillOpacity="0.85" />
      : <rect {...at} fill={COVER_COLOR} fillOpacity="0.08" stroke={COVER_COLOR} strokeDasharray="4 4" />;
  }
  const made = buildShape(shape, { start, end, color, page, size, id: "draft" });
  if (!made) return null;
  if (made.type === "line") return <Line line={made.item} size={size} unit={unit} />;
  if (made.type === "box") return <Box box={made.item} size={size} unit={unit} />;
  return <Ink stroke={made.item} size={size} unit={unit} />;
}

export default function PrepSvgAnnotationsLayer({ strokes, lines, boxes, page, size, darkPage, selected, draft, shape, color }) {
  const unit = strokeUnit(size.width, size.height);
  const picked = (type, id) => selected.some((mark) => mark.type === type && mark.id === id);
  const sheet = (item, node, blend) => <Sheet key={item.id} size={size} z={getZIndexFromId(item.id)} blend={blend}>{node}</Sheet>;
  return (
    <>
      {strokes.filter((item) => onPage(item, page) && item.points?.length).map((item) => sheet(
        item,
        <Ink stroke={item} size={size} unit={unit} picked={picked("stroke", item.id)} />,
        item.tool === TOOL_HIGHLIGHTER ? (darkPage ? "screen" : "multiply") : undefined
      ))}
      {lines.filter((item) => onPage(item, page)).map((item) => sheet(item, <Line line={item} size={size} unit={unit} picked={picked("line", item.id)} />))}
      {boxes.filter((item) => onPage(item, page)).map((item) => sheet(item, <Box box={item} size={size} unit={unit} picked={picked("box", item.id)} />))}
      {draft && <Sheet size={size} z={ON_TOP}><Draft draft={draft} size={size} unit={unit} shape={shape} color={color} page={page} /></Sheet>}
    </>
  );
}

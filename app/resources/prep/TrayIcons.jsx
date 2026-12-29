// app/resources/prep/TrayIcons.jsx
//
// One line-icon set for the pencil tray, in the same style as the classroom's
// own buttons. The short bar under an icon shows the colour the tool holds.

import { COVER_COLOR, BLACK } from "./trayModel.mjs";

const PATHS = {
  move: <path d="M4 4l7 17 2.5-7.5L21 11z" />,
  pen: <><path d="M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.500-5.500z" /><path d="m15 5 4 4" /></>,
  highlight: <><path d="m9 11-6 6v3h9l3-3" /><path d="m22 12-4.600 4.600a2 2 0 0 1-2.800 0l-5.200-5.200a2 2 0 0 1 0-2.800L14 4" /></>,
  eraser: <><path d="m7 21-4.300-4.300a2.400 2.400 0 0 1 0-3.400l9.600-9.600a2.400 2.400 0 0 1 3.400 0l5.600 5.600a2.400 2.400 0 0 1 0 3.400L13 21" /><path d="M22 21H7M5 11l9 9" /></>,
  laser: <><circle cx="12" cy="12" r="2.5" fill="#ff3d3d" stroke="#ff3d3d" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.800 2.800M16.200 16.200 19 19M19 5l-2.800 2.800M7.800 16.200 5 19" /></>,
  text: <path d="M4 7V4h16v3M9 20h6M12 4v16" />,
  note: <><path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10l6-6V5a2 2 0 0 0-2-2z" /><path d="M21 15h-4a2 2 0 0 0-2 2v4" /></>,
  shape: <><circle cx="8.5" cy="8.5" r="6" /><path d="M17 10h3a1.500 1.500 0 0 1 1.500 1.500V20a1.500 1.500 0 0 1-1.500 1.500h-8.500A1.500 1.500 0 0 1 10 20v-3" /></>,
  stamp: <path d="M5 22h14M19.300 13.700A2.500 2.500 0 0 0 17.500 13H15c-1 0-1-1-1-2.500 0-2 1.500-2.500 1.500-5A3.500 3.500 0 0 0 12 2a3.500 3.500 0 0 0-3.500 3.500c0 2.500 1.500 3 1.500 5C10 12 10 13 9 13H6.500A2.500 2.500 0 0 0 4 15.500V17a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-1.500c0-.7-.3-1.300-.7-1.800z" />,
  cover: <path d="M10.700 5.100A10.700 10.700 0 0 1 21.900 11.700a1 1 0 0 1 0 .7 10.700 10.700 0 0 1-1.400 2.500M14.100 14.200a3 3 0 0 1-4.200-4.200M17.500 17.500A10.700 10.700 0 0 1 2.100 12.300a1 1 0 0 1 0-.7A10.700 10.700 0 0 1 6.500 6.500M2 2l20 20" />,
};

export function TrayToolIcon({ name, color }) {
  const ink = name === "cover" ? COVER_COLOR : color;
  return (
    <svg className="pencil-tray__icon" viewBox="-3 -1 30 33" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
      {ink === BLACK && <path d="M4 29h16" stroke="#eef1f8" strokeWidth="5" />}
      {ink && <path d="M4 29h16" stroke={ink} strokeWidth="3.2" />}
    </svg>
  );
}

const line = (width) => (
  <svg width="28" height="22" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" aria-hidden="true">
    <path d="M5 14c5-11 8 7 18-6" />
  </svg>
);
const mark = (d, fill = "none") => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

export const TRAY_OPTION_ICONS = {
  pen: { thin: line(1.8), medium: line(3.5), thick: line(6) },
  highlighter: { thin: line(3), medium: line(6), thick: line(9) },
  text: {
    small: <span style={{ fontSize: 13 }}>Aa</span>,
    medium: <span style={{ fontSize: 17 }}>Aa</span>,
    big: <span style={{ fontSize: 22 }}>Aa</span>,
  },
  shape: {
    circle: mark("M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0"),
    arrow: mark("M5 19 19 5M9 5h10v10"),
    line: mark("M5 19 19 5"),
    box: mark("M4 6h16v12H4z"),
  },
  stamp: {
    tick: mark("m4 13 5 5L20 6"),
    cross: mark("M6 6l12 12M18 6 6 18"),
    star: mark("m12 3 2.700 5.800 6.300.7-4.700 4.300 1.300 6.200-5.600-3.200L6.400 20l1.300-6.200L3 9.500l6.300-.7z", "currentColor"),
    question: mark("M8.500 9a3.500 3.500 0 1 1 5 3.200c-1 .6-1.500 1.200-1.500 2.300M12 18.500v.1"),
  },
};

const cursor = (svg, x, y, fallback) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${svg}</svg>`)}") ${x} ${y}, ${fallback}`;

/** The mouse pointer becomes the tool, in the colour it will draw. */
export function trayCursor(tool, color) {
  const rim = color === "#ffffff" ? BLACK : "#ffffff";
  if (tool === "pen") return cursor(`<path d="M2 30l3-10L23 2l7 7L12 27z" fill="${color}" stroke="${rim}" stroke-width="2"/><path d="M2 30l3-10 7 7z" fill="${color}" stroke="${BLACK}"/>`, 2, 30, "crosshair");
  if (tool === "highlighter") return cursor(`<path d="M3 25l5-9L21 3l8 8-13 13-9 5z" fill="${color}" stroke="${BLACK}" stroke-width="1.6"/>`, 5, 27, "crosshair");
  if (tool === "eraser") return cursor(`<circle cx="16" cy="16" r="11" fill="#ff9fb0" fill-opacity=".5" stroke="${BLACK}" stroke-width="2"/>`, 16, 16, "cell");
  if (tool === "pointer") return "none";
  if (tool === "text") return "text";
  if (tool === "stamp" || tool === "note") return "copy";
  if (tool === "select") return "default";
  return "crosshair";
}

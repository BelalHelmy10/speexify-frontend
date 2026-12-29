// app/resources/prep/PrepMarkTools.jsx
//
// Tools that come to the hand, on the page itself: a ring of colours where
// the page was right-clicked or held, and a small bar beside a picked mark.

import { useLayoutEffect, useRef } from "react";
import { useClassroomText } from "@/app/classroom/[sessionId]/classroomText";
import { TRAY_COLORS } from "./trayModel.mjs";
import { TrayColors } from "./PencilTray";

const RING = 93;

/** The part of the page that can be seen, in the page's own pixels. */
function visibleArea(layer) {
  const page = layer.getBoundingClientRect();
  const view = (layer.closest(".prep-pdf-main-inner") || layer).getBoundingClientRect();
  return {
    left: Math.max(0, view.left - page.left), top: Math.max(0, view.top - page.top),
    right: Math.min(page.width, view.right - page.left), bottom: Math.min(page.height, view.bottom - page.top),
  };
}

const within = (value, min, max) => (min > max ? (min + max) / 2 : Math.max(min, Math.min(max, value)));

export function ColorRing({ at, current, highlighting, onPick, onClose, isRelease }) {
  const ct = useClassroomText();
  const ref = useRef(null);
  useLayoutEffect(() => {
    const element = ref.current;
    const area = visibleArea(element.parentElement);
    element.style.left = `${within(at.x, area.left + RING, area.right - RING)}px`;
    element.style.top = `${within(at.y, area.top + RING, area.bottom - RING)}px`;
  }, [at]);
  return (
    <div className="prep-ring prep-mark-ui" ref={ref} role="group" aria-label={ct("cr_tray_colors")} dir="ltr"
      onClickCapture={(event) => { if (isRelease()) event.stopPropagation(); }}>
      <TrayColors className="prep-ring__color" current={current} highlighting={highlighting} onPick={onPick}
        style={(index) => {
          const angle = (index / TRAY_COLORS.length) * 2 * Math.PI - Math.PI / 2;
          return { left: `${67 * Math.cos(angle)}px`, top: `${67 * Math.sin(angle)}px` };
        }} />
      <button type="button" className="prep-ring__close" onClick={onClose}>{ct("cr_tray_close")}</button>
    </div>
  );
}

/** `getBounds` returns the picked marks' edges in the page's pixels. */
export function MarkBar({ getBounds, showColors, current, highlighting, cover, canEdit, onColor, onCover, onEdit, onRemove }) {
  const ct = useClassroomText();
  const ref = useRef(null);
  // Runs after every render: the marks move, and the page can be resized.
  useLayoutEffect(() => {
    const element = ref.current;
    const bounds = getBounds();
    if (!bounds) return;
    const area = visibleArea(element.parentElement);
    const half = element.offsetWidth / 2;
    const height = element.offsetHeight;
    const above = bounds.top - height - 12;
    element.style.left = `${within((bounds.left + bounds.right) / 2, area.left + half + 4, area.right - half - 4)}px`;
    element.style.top = `${above >= area.top + 2 ? above : within(bounds.bottom + 12, area.top + 2, area.bottom - height - 4)}px`;
  });
  return (
    <div className="prep-mark-bar prep-mark-ui" ref={ref} role="toolbar" aria-label={ct("cr_tray_mark_tools")}>
      {showColors && <TrayColors className="prep-mark-bar__color" current={current} highlighting={highlighting} onPick={onColor} />}
      {cover && <button type="button" className="prep-mark-bar__button" onClick={onCover}>{ct(cover === "down" ? "cr_tray_lift" : "cr_tray_cover_again")}</button>}
      {canEdit && <button type="button" className="prep-mark-bar__button" onClick={onEdit}>{ct("cr_tray_edit")}</button>}
      <button type="button" className="prep-mark-bar__button" onClick={onRemove}>{ct("cr_tray_remove")}</button>
    </div>
  );
}

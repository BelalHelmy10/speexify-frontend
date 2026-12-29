// app/resources/prep/prepInputHandlers.js
//
// Two fingers on a page that is not a PDF: zoom and move it.

import { clamp } from "./prepAnnotationUtils";

export function handlePrepTouchStartGesture(e, ctx) {
  const { gestureRef, viewport } = ctx;

  if (e.touches.length === 2) {
    const t1 = e.touches[0];
    const t2 = e.touches[1];
    const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
    const cx = (t1.clientX + t2.clientX) / 2;
    const cy = (t1.clientY + t2.clientY) / 2;

    gestureRef.current = {
      startDist: dist,
      startScale: viewport.scale,
      startX: cx,
      startY: cy,
      initialViewport: { ...viewport },
      active: true,
    };

    return true;
  }

  return false;
}

export function handlePrepGestureMove(e, ctx) {
  const { gestureRef, setViewport } = ctx;

  if (!gestureRef.current.active || e.touches.length !== 2) return;

  const t1 = e.touches[0];
  const t2 = e.touches[1];
  const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
  const cx = (t1.clientX + t2.clientX) / 2;
  const cy = (t1.clientY + t2.clientY) / 2;

  const scaleFactor = dist / (gestureRef.current.startDist || 1);
  const newScale = clamp(gestureRef.current.startScale * scaleFactor, 0.5, 5);

  const dx = cx - gestureRef.current.startX;
  const dy = cy - gestureRef.current.startY;

  setViewport({
    x: gestureRef.current.initialViewport.x + dx,
    y: gestureRef.current.initialViewport.y + dy,
    scale: newScale,
  });
}

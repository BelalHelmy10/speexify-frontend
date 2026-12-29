// app/resources/prep/useTrayInput.js
//
// What happens when a mouse, finger or stylus touches the page. One set of
// pointer handlers for all three; the rules live in trayModel.mjs.

import { useCallback, useEffect, useRef, useState } from "react";
import { quantizePoint, shouldAppendPoint } from "@/lib/classroomAnnotationSync.mjs";
import { getDetectedShape } from "./prepAnnotationUtils";
import {
  LISTS, TOOL_ERASER, TOOL_HIGHLIGHTER, TOOL_MASK, TOOL_NOTE, TOOL_PEN, TOOL_POINTER, TOOL_SELECT, TOOL_SHAPE,
  TOOL_STAMP, TOOL_TEXT, buildCover, buildShape, buildStamp, findMark, findMarksInArea, markBounds, markId,
  moveMarks, removeMarks, toggleCover, toolColor, toolSize,
} from "./trayModel.mjs";

const HOLD_MS = 480;
const DRAG_SEND_MS = 90;

export default function useTrayInput({
  layerRef, tool, settings, page, canCover, disabled,
  getState, commit, setLocal, pushHistory, sendDrag, onStrokeProgress, onStrokeFinished,
  setPointer, isEditing, endEditing, createText, createNote, editMark, onFinishedCover,
}) {
  const [selected, setSelected] = useState([]); // [{ type, id }]
  const [draft, setDraft] = useState(null); // a shape, cover or selection area being dragged
  const [ring, setRing] = useState(null); // { x, y } in the page's pixels
  const actionRef = useRef(null);
  const holdRef = useRef(null);
  const penUntilRef = useRef(0);
  const releasedRef = useRef(0); // when a finger last left the page itself
  const dragSentRef = useRef(0);

  const getSize = useCallback(() => {
    const rect = layerRef.current?.getBoundingClientRect();
    return rect?.width && rect.height ? { width: rect.width, height: rect.height, left: rect.left, top: rect.top } : null;
  }, [layerRef]);

  const getPoint = useCallback((event) => {
    const size = getSize();
    if (!size) return null;
    const share = (value) => Math.min(0.999, Math.max(0.001, value));
    return { x: share((event.clientX - size.left) / size.width), y: share((event.clientY - size.top) / size.height) };
  }, [getSize]);

  /** The real size on screen of text and notes. */
  const measure = useCallback((type, id) => {
    const layer = layerRef.current;
    const element = layer?.querySelector(`[data-mark="${type}:${CSS.escape(id)}"]`);
    if (!element) return null;
    const box = element.getBoundingClientRect();
    const origin = layer.getBoundingClientRect();
    return { left: box.left - origin.left, right: box.right - origin.left, top: box.top - origin.top, bottom: box.bottom - origin.top };
  }, [layerRef]);

  const findAt = (point, touch, options = {}) => findMark(getState(), point, {
    page, size: getSize(), measure, covers: canCover, reach: touch ? 13 : 7,
    liftedInside: tool === TOOL_SELECT || tool === TOOL_MASK, ...options,
  });

  const clearHold = () => {
    if (holdRef.current) clearTimeout(holdRef.current);
    holdRef.current = null;
  };

  const openRing = (clientX, clientY) => {
    const size = getSize();
    if (!size) return;
    cancelAction();
    setSelected([]);
    setRing({ x: clientX - size.left, y: clientY - size.top });
  };

  /** Drops whatever is being dragged (a second finger, a lost pointer). */
  function cancelAction() {
    clearHold();
    const action = actionRef.current;
    actionRef.current = null;
    setDraft(null);
    if (!action) return;
    if (action.strokeId) commit({ strokes: getState().strokes.filter((item) => item.id !== action.strokeId) });
    if (tool === TOOL_POINTER) setPointer(null);
  }

  useEffect(() => () => clearHold(), []);

  // A new tool, page or lesson starts clean.
  useEffect(() => {
    setSelected([]);
    setRing(null);
    setDraft(null);
    actionRef.current = null;
  }, [tool, page, disabled]);

  function startDragging(action, marks) {
    const state = getState();
    const started = marks
      .map(({ type, id }) => ({ type, item: state[LISTS[type]].find((item) => item.id === id) }))
      .filter((mark) => mark.item);
    const size = getSize();
    action.drag = { started, size, measured: new Map(started.map((mark) => [mark.item.id, markBounds(mark, size, measure)])) };
    pushHistory();
  }

  function dragTo(action, point) {
    const { started, size, measured } = action.drag;
    const partial = moveMarks(getState(), started, point.x - action.start.x, point.y - action.start.y, size, measured);
    setLocal(partial);
    action.partial = { ...action.partial, ...partial };
    const now = performance.now();
    if (now - dragSentRef.current > DRAG_SEND_MS) {
      dragSentRef.current = now;
      sendDrag(partial);
    }
  }

  function erase(point, touch, action) {
    const mark = findAt(point, touch, { liftedInside: false });
    if (!mark) return;
    if (!action.erased) pushHistory();
    action.erased = true;
    commit(removeMarks(getState(), [{ type: mark.type, id: mark.item.id }]));
  }

  function beginStroke(action) {
    pushHistory();
    const color = toolColor(tool, settings);
    const stroke = {
      id: markId("stroke"), tool, color, points: [quantizePoint(action.start)], page,
      strokeWidth: toolSize(tool, settings), ...(tool === TOOL_HIGHLIGHTER ? { tint: color } : {}),
    };
    action.strokeId = stroke.id;
    setLocal({ strokes: [...getState().strokes, stroke] });
  }

  function extendStroke(action, point) {
    // The highlighter keeps to the line it started on.
    const next = quantizePoint(tool === TOOL_HIGHLIGHTER ? { x: point.x, y: action.start.y } : point);
    setLocal({
      strokes: getState().strokes.map((stroke) => {
        if (stroke.id !== action.strokeId || !shouldAppendPoint(stroke.points.at(-1), next)) return stroke;
        return { ...stroke, points: [...stroke.points, next] };
      }),
    });
    onStrokeProgress(action.strokeId);
  }

  function finishStroke(action) {
    let { strokes } = getState();
    const stroke = strokes.find((item) => item.id === action.strokeId);
    if (!stroke) return;
    // A rough circle or box drawn with the pen is tidied up.
    const tidy = tool === TOOL_PEN ? getDetectedShape(stroke.points) : null;
    if (tidy) {
      const finished = { ...stroke, points: tidy };
      strokes = strokes.map((item) => (item.id === stroke.id ? finished : item));
      setLocal({ strokes });
      onStrokeFinished(finished);
    } else onStrokeFinished(stroke);
  }

  function onPointerDown(event) {
    if (disabled || event.target.closest?.(".prep-mark-ui, .is-editing")) return;
    const touch = event.pointerType === "touch";
    if (event.pointerType === "pen") penUntilRef.current = performance.now() + 500;
    else if (touch && performance.now() < penUntilRef.current) return; // the hand resting beside a stylus
    if (event.button !== 0 || actionRef.current) return;
    if (ring) { setRing(null); return; }
    if (isEditing()) { endEditing(); return; }
    const point = getPoint(event);
    if (!point) return;

    const hit = findAt(point, touch);
    const picked = hit && selected.some((mark) => mark.id === hit.item.id);
    if (selected.length && !picked) setSelected([]);
    const action = { pointerId: event.pointerId, touch, start: point, x: event.clientX, y: event.clientY, hit, picked, moved: false };
    actionRef.current = action;
    layerRef.current.setPointerCapture?.(event.pointerId);

    if (tool === TOOL_POINTER) { setPointer(point); return; }
    if (tool === TOOL_ERASER) { erase(point, touch, action); return; }
    if (touch) {
      const { clientX, clientY } = event;
      holdRef.current = setTimeout(() => {
        if (actionRef.current === action && !action.moved) openRing(clientX, clientY);
      }, HOLD_MS);
    }
  }

  function onPointerMove(event) {
    if (event.pointerType === "pen") penUntilRef.current = performance.now() + 500;
    const action = actionRef.current;
    if (!action) {
      if (disabled || event.pointerType !== "mouse") return;
      if (tool === TOOL_POINTER) setPointer(getPoint(event));
      if (tool === TOOL_TEXT && !isEditing()) {
        const over = !event.target.closest?.(".prep-mark-ui") && findAt(getPoint(event), false);
        layerRef.current.style.cursor = over && (over.type === "text" || over.type === "note") ? "grab" : "text";
      }
      return;
    }
    if (event.pointerId !== action.pointerId) return;
    if (!action.moved) {
      if (Math.hypot(event.clientX - action.x, event.clientY - action.y) < (action.touch ? 9 : 4)) return;
      action.moved = true;
      clearHold();
      const writes = tool === TOOL_TEXT || tool === TOOL_NOTE;
      const { hit } = action;
      if (action.drag) pushHistory();
      else if (hit && (tool === TOOL_SELECT || action.picked || (writes && (hit.type === "text" || hit.type === "note")))) {
        const marks = action.picked ? selected : [{ type: hit.type, id: hit.item.id }];
        if (!action.picked) setSelected(marks);
        startDragging(action, marks);
      } else if (tool === TOOL_PEN || tool === TOOL_HIGHLIGHTER) beginStroke(action);
    }
    // Every point the browser grouped into this event, so fast ink stays round.
    const events = action.strokeId ? event.nativeEvent.getCoalescedEvents?.() || [] : [];
    const point = getPoint(event);
    if (!point) return;
    if (action.drag) dragTo(action, point);
    else if (action.strokeId) (events.length ? events : [event]).forEach((item) => extendStroke(action, getPoint(item)));
    else if (tool === TOOL_POINTER) setPointer(point);
    else if (tool === TOOL_ERASER) erase(point, action.touch, action);
    else if (tool === TOOL_SHAPE || tool === TOOL_MASK) setDraft({ kind: tool, start: action.start, end: point });
    else if (tool === TOOL_SELECT && !action.touch) setDraft({ kind: TOOL_SELECT, start: action.start, end: point });
  }

  function tap(action) {
    const { hit, start } = action;
    const type = hit?.type;
    const target = hit && { type, id: hit.item.id };
    const add = (list, item) => { pushHistory(); commit({ [list]: [...getState()[list], item] }); };

    if (type === "mask" && tool !== TOOL_SELECT) { pushHistory(); commit(toggleCover(getState(), hit.item.id)); return; }
    if (hit?.item.lifted && tool === TOOL_MASK) { pushHistory(); commit(toggleCover(getState(), hit.item.id)); return; }
    if ((tool === TOOL_TEXT && type === "text") || (tool === TOOL_NOTE && type === "note")) { editMark(target, action); return; }
    if (tool === TOOL_TEXT) { createText(start); return; }
    if (tool === TOOL_NOTE) { createNote(start, getSize()); return; }
    if (tool === TOOL_STAMP) {
      add("strokes", buildStamp(settings.options[TOOL_STAMP], { at: start, color: toolColor(tool, settings), page, size: getSize() }));
      return;
    }
    if (target) { setSelected(action.picked && selected.length === 1 ? [] : [target]); return; }
    if (tool === TOOL_PEN) {
      const point = quantizePoint(start);
      add("strokes", {
        id: markId("stroke"), tool, color: toolColor(tool, settings), page, strokeWidth: toolSize(tool, settings) * 1.5,
        points: [point, { x: point.x + 0.0003, y: point.y }],
      });
    }
  }

  function onPointerUp(event) {
    clearHold();
    if (event.pointerType === "touch" && !event.target.closest?.(".prep-mark-ui")) releasedRef.current = performance.now();
    const action = actionRef.current;
    if (!action || event.pointerId !== action.pointerId) return;
    actionRef.current = null;
    setDraft(null);
    if (tool === TOOL_POINTER) { if (action.touch) setPointer(null); return; }
    if (tool === TOOL_ERASER) return;
    if (action.drag) { if (action.partial) commit(action.partial); return; }
    if (!action.moved) { tap(action); return; }
    if (action.strokeId) { finishStroke(action); return; }
    const end = getPoint(event);
    const size = getSize();
    if (!end || !size) return;
    if (tool === TOOL_SHAPE) {
      const made = buildShape(settings.options[TOOL_SHAPE], { start: action.start, end, color: toolColor(tool, settings), page, size });
      if (made) { pushHistory(); commit({ [LISTS[made.type]]: [...getState()[LISTS[made.type]], made.item] }); }
    } else if (tool === TOOL_MASK) {
      const cover = buildCover({ start: action.start, end, page, size });
      if (cover) { pushHistory(); commit({ masks: [...getState().masks, cover] }); onFinishedCover?.(); }
    } else if (tool === TOOL_SELECT && !action.touch) {
      setSelected(findMarksInArea(getState(), action.start, end, { page, size, measure, covers: canCover })
        .map((mark) => ({ type: mark.type, id: mark.item.id })));
    }
  }

  function onPointerCancel(event) {
    if (actionRef.current?.pointerId !== event.pointerId) return;
    const action = actionRef.current;
    if (action.drag && action.partial) commit(action.partial);
    // Ink already drawn is kept: the browser took the pointer, not the writer.
    if (action.strokeId) { actionRef.current = null; clearHold(); finishStroke(action); return; }
    cancelAction();
  }

  /** For the handle and edges around text being written. */
  function startHandleDrag(event, type, id) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const action = { pointerId: event.pointerId, touch: event.pointerType === "touch", start: getPoint(event), x: event.clientX, y: event.clientY, moved: false };
    const mark = { type, item: getState()[LISTS[type]].find((item) => item.id === id) };
    const size = getSize();
    if (!mark.item || !size) return;
    action.drag = { started: [mark], size, measured: new Map([[id, markBounds(mark, size, measure)]]) };
    actionRef.current = action;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  return {
    selected, setSelected, draft, ring, closeRing: () => setRing(null),
    // Lifting the finger that opened the ring can also count as a press on it.
    isRelease: () => performance.now() - releasedRef.current < 350,
    measure, getSize, cancelAction, startHandleDrag,
    handlers: {
      onPointerDown, onPointerMove, onPointerUp, onPointerCancel,
      onPointerLeave: (event) => { if (tool === TOOL_POINTER && event.pointerType === "mouse" && !actionRef.current) setPointer(null); },
      onContextMenu: (event) => {
        if (disabled || event.target.closest?.(".is-editing")) return;
        event.preventDefault();
        if (event.target.closest?.(".prep-mark-ui") || actionRef.current?.moved || ring) return;
        openRing(event.clientX, event.clientY);
      },
      onDoubleClick: (event) => {
        if (disabled || tool !== TOOL_SELECT || event.target.closest?.(".prep-mark-ui, .is-editing")) return;
        const hit = findAt(getPoint(event), false);
        if (hit?.type === "text" || hit?.type === "note") {
          setSelected([]);
          editMark({ type: hit.type, id: hit.item.id }, { x: event.clientX, y: event.clientY });
        }
      },
    },
  };
}

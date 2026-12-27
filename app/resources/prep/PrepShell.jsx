// app/resources/prep/PrepShell.jsx
"use client";

import { memo, useEffect, useRef, useState, useCallback } from "react";
import { flushSync } from "react-dom";
import { resizePrepTextEditor } from "./prepTextEditorDOM";
import PrepBreadcrumbs from "./PrepBreadcrumbs";
import PrepInfoSidebar from "./PrepInfoSidebar";
import PrepViewerFrame from "./PrepViewerFrame";
import PrepToolbar from "./PrepToolbar";
import { PenLine, X } from "lucide-react";
import PrepAnnotationsOverlay from "./PrepAnnotationsOverlay";
import PrepClearConfirmModal from "./PrepClearConfirmModal";
import {
  TOOL_NONE,
  TOOL_PEN,
  TOOL_HIGHLIGHTER,
  TOOL_NOTE,
  TOOL_POINTER,
  TOOL_ERASER,
  TOOL_TEXT,
  TOOL_MASK,
  TOOL_LINE,
  TOOL_BOX,
  TOOL_SELECT,
  STROKE_WIDTH_OPTIONS,
  PEN_COLORS,
  clamp,
  getDetectedShape,
  drawStrokesOnContext,
  exportAnnotatedPage,
} from "./prepAnnotationUtils";
import { handlePrepChannelMessage } from "./prepRealtimeSync";
import {
  applyStrokeEvent,
  buildStrokeAddMessage,
  buildStrokeProgressMessage,
  createAnnotationStateAssembler,
} from "@/lib/classroomAnnotationSync.mjs";
import { getAudioTargetTime, planAudioSync, shouldApplyAudioState } from "./audioSync.mjs";
import {
  buildPrepAudioTracks,
  getPrepCurrentToolIcon,
  getPrepCurrentToolLabel,
} from "./prepViewModel";
import {
  startPrepDrawing,
  drawPrepStrokeOrDrag,
  stopPrepDrawing,
} from "./prepDrawingLogic";
import {
  savePrepAnnotations,
  schedulePrepBroadcastAnnotations,
  schedulePrepSaveAnnotations,
  broadcastPrepAnnotations,
  broadcastPrepPointer,
  broadcastPrepPdfFitToPage,
  applyPrepRemoteAnnotations,
} from "./prepPersistenceLogic";
import { findPrepItemAtPoint, erasePrepAtPoint } from "./prepEraserLogic";
import {
  createPrepTextBox,
  updatePrepTextBoxText,
  deletePrepTextBox,
  applyPrepTextColorRange,
  startPrepTextDrag,
  startPrepFontSizeResize,
  handlePrepFontSizeResize,
  stopPrepFontSizeResize,
  startPrepWidthResize,
  handlePrepWidthResize,
  stopPrepWidthResize,
  startPrepHeightResize,
  handlePrepHeightResize,
  stopPrepHeightResize,
} from "./prepTextBoxLogic";
import {
  createPrepStickyNote,
  updatePrepStickyNoteText,
  deletePrepStickyNote,
  startPrepNoteDrag,
} from "./prepNoteLogic";
import {
  startPrepMaskMove,
  deletePrepMask,
  finalizePrepCreatingMask,
  finalizePrepCreatingShape,
} from "./prepMaskShapeLogic";
import {
  handlePrepSelectionPointerDown,
  handlePrepGroupDragMove,
  handlePrepSelectionBoxMove,
  finalizePrepGroupDrag,
  finalizePrepSelectionBox,
  deleteSelectedPrepItems,
} from "./prepSelectionLogic";
import {
  openPrepClearConfirm,
  closePrepClearConfirm,
  confirmPrepClearAll,
} from "./prepClearLogic";
import {
  getPrepNormalizedPoint,
  getPrepCanvasCoordinates,
  handlePrepTouchStartGesture,
  handlePrepGestureMove,
  handlePrepMouseDown,
  handlePrepMouseMove,
  handlePrepMouseUp,
  setPrepToolSafe,
} from "./prepInputHandlers";
import { getDictionary, t } from "@/app/i18n";
import useAuth from "@/hooks/useAuth";
import api from "@/lib/api";

function PrepShell(props) {
  const { resource, locale = "en" } = props;

  if (!resource) {
    const dict = getDictionary(locale, "resources");
    return (
      <div className="prep-empty-card">
        <h2 className="prep-empty-card__title">
          {t(dict, "resources_prep_empty_title")}
        </h2>
        <p className="prep-empty-card__text">
          {t(dict, "resources_prep_empty_text")}
        </p>
      </div>
    );
  }

  return <PrepShellContent {...props} />;
}

function PrepShellContent({
  resource,
  viewer,
  isActive = true,
  hideSidebar = false,
  hideBreadcrumbs = false,
  classroomChannel,
  isScreenShareActive = false,
  screenShareStream = null,
  isTeacher = false,
  // Live classroom learners: the teacher chooses pages and plays the audio.
  lockNavigation = false,
  sessionId = null,
  locale = "en",
  initialAudioState = null,
  initialPdfScroll = null,
  onClassroomStateChange,
  onExportReady,
  readOnly = false,
  annotationsEndpoint = null,
}) {
  const dict = getDictionary(locale, "resources");
  const prefix = locale === "ar" ? "/ar" : "";

  // ✅ Auth hook must be called before any early returns (React Rules of Hooks)
  const { user } = useAuth();
  const myUserId = user?._id || user?.id || null;
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;

  const annotationScope = sessionId
    ? `session_${sessionId}_user_${myUserId || "anonymous"}`
    : "resource";
  const storageKey = `prep_annotations_${annotationScope}_${resource._id}`;

  // ✅ define viewerUrl FIRST
  const viewerUrl = viewer?.viewerUrl || null;

  // ✅ then define isPdf/pdfViewerUrl
  const isPdf = viewer?.type === "pdf";
  const pdfViewerUrl = isPdf ? viewerUrl : null;

  const [tool, setTool] = useState(TOOL_NONE);
  const [isDrawing, setIsDrawing] = useState(false);
  // Teacher pointer is now per-page
  const [teacherPointerByPage, setTeacherPointerByPage] = useState({});
  // shape: { [pageNumber]: { x, y } }

  // Learner pointers are now per-page, per-user
  const [learnerPointersByPage, setLearnerPointersByPage] = useState({});
  // shape: { [pageNumber]: { [userId]: { x, y } } }

  const [stickyNotes, setStickyNotes] = useState([]);
  const [textBoxes, setTextBoxes] = useState([]);
  const [masks, setMasks] = useState([]); // white blocks to hide content
  const [lines, setLines] = useState([]); // [{id, x1, y1, x2, y2, color, page}]
  const [boxes, setBoxes] = useState([]); // [{id, x, y, width, height, color, page}]
  const [penColor, setPenColor] = useState(PEN_COLORS[0]);
  const [dragState, setDragState] = useState(null); // { kind: "note"|"text", id, offsetX, offsetY }
  const [resizeState, setResizeState] = useState(null); // { id, startY, startFontSize }
  const [widthResizeState, setWidthResizeState] = useState(null); // { id, startX, startWidth, direction }
  const [heightResizeState, setHeightResizeState] = useState(null); // { id, startY, startHeight, direction }
  const [maskDrag, setMaskDrag] = useState(null); // { mode: "creating"|"moving", ... }
  const [shapeDrag, setShapeDrag] = useState(null); // { mode: "creating", tool: "line"|"box", startX, startY, currentX, currentY }
  const [activeTextId, setActiveTextId] = useState(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [toolMenuOpen, setToolMenuOpen] = useState(false);
  const [colorMenuOpen, setColorMenuOpen] = useState(false);

  // ─────────────────────────────────────────────────────────────
  // P0-4: Text Box Focus Fix - Debounce blur to prevent accidental deactivation
  // P0-5: Clear All Confirmation Modal
  // ─────────────────────────────────────────────────────────────
  const blurDebounceRef = useRef(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  // ─────────────────────────────────────────────────────────────
  // P1 FEATURE STATE
  // ─────────────────────────────────────────────────────────────
  // P1-7: Track if last input was touch for larger hit areas
  const [lastInputWasTouch, setLastInputWasTouch] = useState(false);

  // P1-10: Pointer persistence timeout ref


  // P1-11: Stroke width for pen tool
  const [penStrokeWidth, setPenStrokeWidth] = useState(3);
  const [showWidthPicker, setShowWidthPicker] = useState(false);
  const widthPickerRef = useRef(null);

  // Smart Toolbar: Dropdown menu state
  const [drawMenuOpen, setDrawMenuOpen] = useState(false);
  const [phoneToolsOpen, setPhoneToolsOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const drawMenuRef = useRef(null);
  const moreMenuRef = useRef(null);

  // P1-6: Selection tool state
  const [selectedItems, setSelectedItems] = useState([]); // [{type: 'stroke'|'note'|'text'|'mask'|'line'|'box', id: string}]
  const [selectionBox, setSelectionBox] = useState(null); // {startX, startY, currentX, currentY} for box selection
  const [groupDrag, setGroupDrag] = useState(null); // {startX, startY, initialItems: Map<id, item>}
  const [showGrid, setShowGrid] = useState(false); // P2-14: Grid Toggle

  // P2-17: Zoom/Pan Viewport
  const [viewport, setViewport] = useState({ x: 0, y: 0, scale: 1 });
  const gestureRef = useRef({
    startDist: 0,
    startScale: 1,
    startX: 0,
    startY: 0,
    initialViewport: { x: 0, y: 0 },
    active: false
  });


  // P1-8: Palm rejection - track active stylus to ignore palm touches
  const activeStylusRef = useRef(false);
  const palmRejectionTimeoutRef = useRef(null);

  // ✅ Track container width for proportional scaling of annotations
  // Reference width is 800px (typical desktop PDF viewer width)
  const [containerWidth, setContainerWidth] = useState(800);
  const REFERENCE_WIDTH = 800; // Font sizes are designed for this width
  const annotationScale = containerWidth / REFERENCE_WIDTH;

  // PDF page tracking for per-page annotations
  const [pdfCurrentPage, setPdfCurrentPage] = useState(1);

  const handlePdfNavStateChange = useCallback((navState) => {
    if (!navState) return;

    // ✅ store full API so learners can be forced to page/position
    pdfNavApiRef.current = navState;

    if (navState.currentPage) {
      setPdfCurrentPage(navState.currentPage);
    }
  }, []);

  // ✅ Pointer must be tied to the current PDF page.
  // When the page changes, clear local pointer for previous page so it doesn't "travel".
  const prevPointerPageRef = useRef(null);

  // ✅ PDF scroll/page sync refs (teacher -> learners)
  const pdfScrollRef = useRef(null); // scroll container (mainRef inside PdfViewerWithSidebar)
  const pdfNavApiRef = useRef(null); // nav API from PdfViewerWithSidebar (setPage, etc.)
  const layoutResizeTimeoutRef = useRef(null);

  const applyingRemoteRef = useRef(false);

  useEffect(() => {
    const page = isPdf ? pdfCurrentPage : 1;
    const prevPage = prevPointerPageRef.current;

    if (prevPage !== null && prevPage !== page) {
      if (isTeacher) {
        setTeacherPointerByPage((prev) => {
          const next = { ...prev };
          delete next[prevPage];
          return next;
        });
        broadcastPointer(null);
      } else if (myUserId) {
        setLearnerPointersByPage((prev) => {
          const next = { ...prev };
          if (!next[prevPage]) return next;
          const perPage = { ...next[prevPage] };
          delete perPage[myUserId];
          if (Object.keys(perPage).length === 0) delete next[prevPage];
          else next[prevPage] = perPage;
          return next;
        });
        broadcastPointer(null);
      }
    }

    prevPointerPageRef.current = page;
  }, [isPdf, pdfCurrentPage, isTeacher, myUserId]);

  // stroke: { id, tool, color, points: [{ x,y } in [0,1]] }
  const [strokes, setStrokes] = useState([]);
  const [currentStrokeId, setCurrentStrokeId] = useState(null);

  // ─────────────────────────────────────────────────────────────
  // UNDO/REDO HISTORY SYSTEM
  // ─────────────────────────────────────────────────────────────
  const MAX_HISTORY_SIZE = 50;
  const [historyStack, setHistoryStack] = useState([]); // past states
  const [redoStack, setRedoStack] = useState([]); // future states for redo
  const historyRef = useRef(historyStack);
  const redoRef = useRef(redoStack);

  // Keep refs in sync
  useEffect(() => {
    historyRef.current = historyStack;
  }, [historyStack]);
  useEffect(() => {
    redoRef.current = redoStack;
  }, [redoStack]);

  // ✅ Refs to hold latest state values (avoids stale closures in async callbacks)
  const strokesRef = useRef(strokes);
  const stickyNotesRef = useRef(stickyNotes);
  const textBoxesRef = useRef(textBoxes);
  const masksRef = useRef(masks);
  const linesRef = useRef(lines);
  const boxesRef = useRef(boxes);

  // Keep refs in sync with state
  useEffect(() => {
    strokesRef.current = strokes;
  }, [strokes]);
  useEffect(() => {
    stickyNotesRef.current = stickyNotes;
  }, [stickyNotes]);
  useEffect(() => {
    textBoxesRef.current = textBoxes;
  }, [textBoxes]);
  useEffect(() => {
    masksRef.current = masks;
  }, [masks]);
  useEffect(() => {
    linesRef.current = lines;
  }, [lines]);
  useEffect(() => {
    boxesRef.current = boxes;
  }, [boxes]);

  const canvasRef = useRef(null);
  const containerRef = useRef(null); // element that matches the page (for normalized coords)
  const screenVideoRef = useRef(null);
  const audioRef = useRef(null);

  useEffect(() => {
    const el = screenVideoRef.current;
    if (!el) return;

    const stream =
      screenShareStream && typeof screenShareStream.getTracks === "function"
        ? screenShareStream
        : null;

    if (!stream) {
      if (el.srcObject) {
        el.srcObject = null;
      }
      return;
    }

    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
  }, [screenShareStream]);

  useEffect(() => {
    if (!isActive) {
      audioRef.current?.pause();
      return;
    }
    const frame = requestAnimationFrame(() => {
      window.dispatchEvent(new Event("resize"));
    });
    return () => cancelAnimationFrame(frame);
  }, [isActive]);

  // ✅ TEXTAREA REFS (for real-time autosize)
  const textAreaRefs = useRef({}); // { [textId]: HTMLTextAreaElement }
  const measureSpanRef = useRef(null); // shared measurer for auto width

  // ✅ AUDIO SYNC (teacher -> learners)
  const audioSeqRef = useRef(0); // monotonically increasing sequence (teacher)
  const ownAudioSentAtRef = useRef(0); // when this screen last sent audio state (teacher)
  const lastAppliedAudioSeqRef = useRef(-1); // last seq applied (learner)
  const lastAudioStateRef = useRef(null); // last received AUDIO_STATE for drift correction
  const pendingAudioTrackStateRef = useRef(null);
  const [needsAudioUnlock, setNeedsAudioUnlock] = useState(false);
  const audioUnlockedRef = useRef(false); // track if audio has been pre-unlocked on this device
  const channelReady = !!classroomChannel?.ready;
  const sendOnChannel = classroomChannel?.send;

  const pdfViewportPublishedRef = useRef(false);
  const pdfLiveViewReceivedRef = useRef(false);
  // Last view sent to learners. Re-renders (opening chat, any shell update)
  // re-publish the current view; only send it when it really changed, so the
  // class isn't nudged by sub-pixel differences.
  const lastPdfViewKeyRef = useRef("");
  const handlePdfViewportChange = useCallback((view, { force = false } = {}) => {
    if (!isActive || !isTeacher || !channelReady || !sendOnChannel) return;
    pdfViewportPublishedRef.current = true;
    const panel = pdfScrollRef.current;
    const scrollNorm = panel ? panel.scrollTop / Math.max(1, panel.scrollHeight - panel.clientHeight) : 0;
    const round = (value) => Math.round(Number(value || 0) * 1000);
    const region = view.region || {};
    const key = [resource._id, view.page, Boolean(view.manual), round(scrollNorm),
      round(region.x), round(region.y), round(region.width), round(region.height)].join("|");
    if (!force && key === lastPdfViewKeyRef.current) return;
    lastPdfViewKeyRef.current = key;
    const pdfScroll = { resourceId: resource._id, page: view.page, scrollNorm, view };
    sendOnChannel({type:'PDF_SCROLL',...pdfScroll});
    onClassroomStateChange?.({pdfScroll},{delay:1500});
  }, [isActive,isTeacher,channelReady,sendOnChannel,resource._id,onClassroomStateChange]);

  // A (re)connected channel or a newly shown lesson always gets the view.
  useEffect(() => {
    lastPdfViewKeyRef.current = "";
  }, [isActive, channelReady]);

  useEffect(() => {
    const view = pdfNavApiRef.current?.getView?.();
    if (view) handlePdfViewportChange(view);
  }, [isActive, channelReady, handlePdfViewportChange]);

  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [currentTrackIndex, setCurrentTrackIndex] = useState(0);
  const activeClipRef = useRef(null); // the listening button being played

  // ✅ PRE-UNLOCK AUDIO ON FIRST USER INTERACTION (fixes mobile autoplay)
  // Mobile browsers require user interaction before audio can play.
  // This effect listens for the first touch/click and "warms up" the audio.
  useEffect(() => {
    if (!isActive || typeof window === "undefined") return;
    if (isTeacher) return; // Only needed for learners
    if (audioUnlockedRef.current) return; // Already unlocked

    const unlockAudio = () => {
      if (audioUnlockedRef.current) return;

      const el = audioRef.current;
      if (!el) return;

      // An already playing lesson must never be paused by the unlock probe.
      if (!el.paused) {
        audioUnlockedRef.current = true;
        setNeedsAudioUnlock(false);
        return;
      }

      // A teacher play request may have been blocked by autoplay policy.
      // This user gesture can start it directly without a muted probe.
      if (lastAudioStateRef.current?.playing) {
        el.play().then(() => {
          audioUnlockedRef.current = true;
          setNeedsAudioUnlock(false);
          setIsAudioPlaying(true);
        }).catch(() => setNeedsAudioUnlock(true));
        return;
      }

      // Create a very short silent audio context to unlock audio
      try {
        // Method 1: Use AudioContext (works on most browsers)
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (AudioContext) {
          const ctx = new AudioContext();
          const buffer = ctx.createBuffer(1, 1, 22050);
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.connect(ctx.destination);
          source.start(0);
          // Also resume context if suspended
          if (ctx.state === "suspended") {
            ctx.resume();
          }
        }
      } catch (e) {
        // Ignore AudioContext errors
      }

      // Method 2: Try to play the actual audio element briefly (muted)
      try {
        const wasMuted = el.muted;
        const wasVolume = el.volume;
        el.muted = true;
        el.volume = 0;

        const playPromise = el.play();
        if (playPromise !== undefined) {
          playPromise.then(() => {
            el.muted = wasMuted;
            el.volume = wasVolume;
            if (!lastAudioStateRef.current?.playing) {
              el.pause();
              el.currentTime = 0;
            } else {
              setIsAudioPlaying(true);
            }
            audioUnlockedRef.current = true;
            setNeedsAudioUnlock(false);
          }).catch(() => {
            el.muted = wasMuted;
            el.volume = wasVolume;
            // If this fails, the unlock button will still show
          });
        }
      } catch (e) {
        // Ignore play errors
      }

      audioUnlockedRef.current = true;
    };

    // Listen for first interaction
    const events = ["touchstart", "touchend", "click", "keydown"];
    events.forEach((evt) => {
      document.addEventListener(evt, unlockAudio, { once: true, passive: true });
    });

    return () => {
      events.forEach((evt) => {
        document.removeEventListener(evt, unlockAudio);
      });
    };
  }, [isTeacher, isActive]);

  const sendAudioState = useCallback(
    ({ trackIndex, time, playing } = {}) => {
      if (!isTeacher) return;
      const el = audioRef.current;
      const nextTrack =
        typeof trackIndex === "number" ? trackIndex : currentTrackIndex;
      const nextTime =
        typeof time === "number"
          ? time
          : el && typeof el.currentTime === "number"
            ? el.currentTime
            : 0;
      const nextPlaying =
        typeof playing === "boolean" ? playing : el ? !el.paused : false;

      const seq = (audioSeqRef.current = (audioSeqRef.current || 0) + 1);

      const audioState = {
        type: "AUDIO_STATE",
        resourceId: resource._id,
        seq,
        sentAt: Date.now(),
        trackIndex: nextTrack,
        time: Math.max(0, nextTime),
        playing: !!nextPlaying,
      };
      ownAudioSentAtRef.current = audioState.sentAt;

      if (channelReady && sendOnChannel) {
        sendOnChannel(audioState);
      }

      if (typeof onClassroomStateChange === "function") {
        onClassroomStateChange(
          {
            audio: audioState,
          },
          { delay: nextPlaying ? 1200 : 0, immediate: !nextPlaying }
        );
      }
    },
    [
      channelReady,
      sendOnChannel,
      isTeacher,
      resource._id,
      currentTrackIndex,
      onClassroomStateChange,
    ]
  );

  const applyAudioState = useCallback((msg, { isSnapshot = false, afterTrackChange = false } = {}) => {
    const el = audioRef.current;
    if (!isActiveRef.current || !el || !msg) return;

    const seq = Number(msg.seq);
    const incomingSentAt = Number(msg.sentAt) || 0;
    const lastSentAt = lastAudioStateRef.current?.sentAt || 0;
    if (!shouldApplyAudioState({
      seq,
      sentAt: incomingSentAt,
      lastSeq: lastAppliedAudioSeqRef.current,
      lastSentAt,
      afterTrackChange,
    })) return;
    if (Number.isFinite(seq)) lastAppliedAudioSeqRef.current = seq;

    const nextIndex = Number(msg.trackIndex) || 0;
    const baseTime = Number(msg.time) || 0;
    const sentAt = Number(msg.sentAt) || Date.now();
    const playing = !!msg.playing;

    if (nextIndex !== currentTrackIndex && !afterTrackChange) {
      pendingAudioTrackStateRef.current = { msg, isSnapshot };
      setCurrentTrackIndex(nextIndex);
      return;
    }

    lastAudioStateRef.current = {
      trackIndex: nextIndex,
      time: baseTime,
      sentAt,
      playing,
    };

    const runAfterLoad = (fn) => {
      // readyState 1 means metadata loaded (duration/time available)
      if (el.readyState >= 1) {
        fn();
        return;
      }
      const onLoaded = () => {
        el.removeEventListener("loadedmetadata", onLoaded);
        fn();
      };
      el.addEventListener("loadedmetadata", onLoaded);
    };

    runAfterLoad(() => {
      if (!isActiveRef.current) return;
      if (sentAt < (lastAudioStateRef.current?.sentAt || 0)) return;
      if (Number.isFinite(seq) && seq < lastAppliedAudioSeqRef.current) return;
      // Metadata may load well after the message arrived.
      const targetTime = getAudioTargetTime({
        baseTime,
        sentAt,
        playing,
        now: Date.now(),
      });
      const action = planAudioSync({
        playing,
        paused: el.paused,
        currentTime: el.currentTime,
        targetTime,
        readyState: el.readyState,
        isSnapshot,
        trackChanged: afterTrackChange,
      });

      if (action.seek) {
        try {
          el.currentTime = targetTime;
        } catch { }
      }

      if (playing) {
        if (!action.play) return;
        el.play().then(
          () => {
            setIsAudioPlaying(true);
            setNeedsAudioUnlock(false);
          },
          () => {
            // Autoplay may be blocked; user must click play once
            setIsAudioPlaying(false);
            setNeedsAudioUnlock(true);
          }
        );
      } else {
        if (action.pause) {
          try {
            el.pause();
          } catch { }
        }
        setIsAudioPlaying(false);
      }
    });
  }, [currentTrackIndex]);

  useEffect(() => {
    const pending = pendingAudioTrackStateRef.current;
    if (!pending || Number(pending.msg.trackIndex || 0) !== currentTrackIndex) return;
    pendingAudioTrackStateRef.current = null;
    if (Number(pending.msg.seq) < lastAppliedAudioSeqRef.current) return;
    applyAudioState(pending.msg, {
      isSnapshot: pending.isSnapshot,
      afterTrackChange: true,
    });
  }, [currentTrackIndex, applyAudioState]);
  const initialAudioStateKeyRef = useRef("");

  useEffect(() => {
    if (!isActive || !initialAudioState || initialAudioState.resourceId !== resource._id) return;
    // The saved state also comes back to the teacher who just sent it. Applying
    // that echo undid their next click (it put the previous track back).
    if (isTeacher && Number(initialAudioState.sentAt) <= ownAudioSentAtRef.current) return;

    const key = [
      initialAudioState.resourceId,
      initialAudioState.seq,
      initialAudioState.sentAt,
      initialAudioState.trackIndex,
      initialAudioState.time,
      initialAudioState.playing,
    ].join(":");

    if (initialAudioStateKeyRef.current === key) return;
    initialAudioStateKeyRef.current = key;

    const id = setTimeout(() => {
      applyAudioState(initialAudioState, { isSnapshot: true });
    }, 0);

    return () => clearTimeout(id);
  }, [isActive, isTeacher, initialAudioState, resource._id, applyAudioState]);

  const toolMenuRef = useRef(null);
  const colorMenuRef = useRef(null);

  const unit = resource.unit;
  const subLevel = unit?.subLevel;
  const level = subLevel?.level;
  const track = level?.track;

  const hasScreenShare =
    !!isScreenShareActive &&
    !!(screenShareStream && typeof screenShareStream.getTracks === "function");

  const showSidebar = !hideSidebar && !sidebarCollapsed;
  const showBreadcrumbs = !hideBreadcrumbs;

  const layoutClasses =
    "prep-layout" +
    (sidebarCollapsed || hideSidebar ? " prep-layout--focus" : "");

  // ─────────────────────────────────────────────────────────────
  // Text tool helpers:
  // - Auto-expand width while typing (single line growth)
  // - Wrap only when user manually resizes narrower
  // - Auto-resize textarea height in realtime (especially after width changes)
  // ─────────────────────────────────────────────────────────────

  const measureTextWidthPx = useCallback((text, style = {}) => {
    // Uses a hidden span to get exact rendered width.
    const span = measureSpanRef.current;
    if (!span) return 0;

    span.style.fontSize = style.fontSize ? `${style.fontSize}px` : "16px";
    span.style.fontFamily = style.fontFamily || "inherit";
    span.style.fontWeight = style.fontWeight || "normal";
    span.style.letterSpacing = style.letterSpacing || "normal";
    span.style.whiteSpace = "pre"; // IMPORTANT: no wrap
    const lines = String(text ?? "").split(/\r\n|\r|\n/);
    const safeLines = lines.length ? lines : [" "];

    return safeLines.reduce((maxWidth, line) => {
      // put at least one char so width isn't 0
      span.textContent = line.length ? line : " ";
      return Math.max(maxWidth, span.getBoundingClientRect().width || 0);
    }, 0);
  }, []);

  const autoResizeTextarea = useCallback((id) => {
    const el = textAreaRefs.current?.[id];
    if (!el) return;
    const box = textBoxesRef.current.find((tbox) => tbox.id === id);

    resizePrepTextEditor(el, Boolean(box?.height));
  }, []);

  const autoFitTextBoxWidthIfNeeded = useCallback(
    (box, nextText) => {
      // Only auto-fit while editing AND the box is in autoWidth mode
      if (!box?.autoWidth) return box;
      const fontSize = box.fontSize || 13;
      const text = nextText ?? box.text ?? "";
      const textLines = String(text).split(/\r\n|\r|\n/);
      const nonEmptyLines = textLines.filter((line) => line.trim().length > 0);
      const longestLineChars = textLines.reduce(
        (max, line) => Math.max(max, line.length),
        0
      );
      const normalizedLength = String(text).replace(/\s+/g, " ").trim().length;
      const shouldUseTextBlock =
        normalizedLength > 260 ||
        longestLineChars > 95 ||
        (nonEmptyLines.length >= 4 && normalizedLength > 180);
      const scale = annotationScale > 0 ? annotationScale : 1;
      const container = containerRef.current || canvasRef.current;
      const rect = container?.getBoundingClientRect();

      if (shouldUseTextBlock) {
        const maxDisplayW = rect?.width ? Math.floor(rect.width * 0.92) : 760;
        const preferredDisplayW = clamp(
          rect?.width ? Math.round(rect.width * 0.56) : 620,
          360,
          maxDisplayW
        );
        const newWidth = Math.max(120, Math.round(preferredDisplayW / scale));
        let newX = box.x;

        if (rect?.width) {
          const normW = (newWidth * scale) / rect.width;
          const half = Math.min(0.5, normW / 2);
          newX = clamp(newX, half, 1 - half);
        }

        return {
          ...box,
          x: newX,
          width: newWidth,
          autoWidth: false,
        };
      }

      // Measure the actual text content width
      const editor = textAreaRefs.current?.[box.id];
      const metrics = editor ? getComputedStyle(editor) : null;
      const measured = measureTextWidthPx(text, {
        fontSize,
        fontFamily: metrics?.fontFamily,
        fontWeight: metrics?.fontWeight || "600",
        letterSpacing: metrics?.letterSpacing,
      });
      // The box hugs the text: 8px padding each side + 4px of caret room.
      // The padding is fixed on screen while the width is stored unscaled.
      // An empty box keeps its starting width so the placeholder fits.
      const desired = String(text).length
        ? measured + 20 / scale
        : box.width || 120;
      // CHANGED: Increase max width significantly
      const maxW = rect?.width ? Math.floor((rect.width * 0.95) / scale) : 8000;
      const oldWidth = box.width || 120;
      let newWidth = clamp(Math.ceil(desired), 24, maxW);
      let newX = box.x;

      // ✅ Directional expansion based on text direction
      // LTR: anchor left edge, expand right (x stays fixed relative to left edge)
      // RTL: anchor right edge, expand left (x stays fixed relative to right edge)
      const isRTL = box.dir === "rtl";

      if (rect && newWidth !== oldWidth) {
        const widthDelta = (newWidth - oldWidth) * scale;
        const normDelta = widthDelta / rect.width;

        if (isRTL) {
          // RTL: Anchor right edge - shift x LEFT as width increases
          // The right edge position = x + width/2 (in normalized coords)
          // To keep right edge fixed, new x = x - widthDelta/2
          newX = box.x - normDelta / 2;
        } else {
          // LTR: Anchor left edge - shift x RIGHT as width increases  
          // The left edge position = x - width/2 (in normalized coords)
          // To keep left edge fixed, new x = x + widthDelta/2
          newX = box.x + normDelta / 2;
        }

        // Clamp to container bounds
        const normW = (newWidth * scale) / rect.width;
        const half = normW / 2;
        const projectedLeft = newX - half;
        const projectedRight = newX + half;
        if (projectedLeft < 0) {
          newX = half; // Clamp left at 0
        }
        if (projectedRight > 1) {
          newX = 1 - half; // Clamp right at 1
        }
      }
      return { ...box, x: newX, width: newWidth };
    },
    [annotationScale, measureTextWidthPx]
  );

  // ─────────────────────────────────────────────────────────────
  // P0-4: DEBOUNCED TEXT BOX BLUR HANDLER
  // Prevents accidental deactivation during resize/drag and auto-saves
  // ─────────────────────────────────────────────────────────────
  const handleTextBoxBlur = useCallback(
    (boxId) => {
      // Clear any pending blur timeout
      if (blurDebounceRef.current) {
        clearTimeout(blurDebounceRef.current);
      }

      // Debounce the blur - 300ms delay allows for click-and-continue interactions
      blurDebounceRef.current = setTimeout(() => {
        // Don't blur if resize/drag is in progress - prevents accidental focus loss
        if (
          resizeState?.id === boxId ||
          widthResizeState?.id === boxId ||
          heightResizeState?.id === boxId ||
          dragState?.id === boxId
        ) {
          return;
        }

        // Auto-save content before deactivating
        const currentBox = textBoxesRef.current.find((b) => b.id === boxId);
        if (currentBox) {
          // Persist and broadcast current state
          scheduleSaveAnnotations({ textBoxes: textBoxesRef.current });
          scheduleBroadcastAnnotations({ textBoxes: textBoxesRef.current });
        }

        // Now safe to deactivate
        setActiveTextId((currentId) => (currentId === boxId ? null : currentId));
      }, 300);
    },
    [resizeState, widthResizeState, heightResizeState, dragState]
  );

  // Cleanup blur timeout on unmount
  useEffect(() => {
    return () => {
      if (blurDebounceRef.current) {
        clearTimeout(blurDebounceRef.current);
      }
    };
  }, []);

  // ─────────────────────────────────────────────────────────────
  // UNDO/REDO FUNCTIONS
  // ─────────────────────────────────────────────────────────────

  // Capture current annotation state as a snapshot
  const getAnnotationSnapshot = useCallback(() => {
    return {
      strokes: strokesRef.current,
      stickyNotes: stickyNotesRef.current,
      textBoxes: textBoxesRef.current,
      masks: masksRef.current,
      lines: linesRef.current,
      boxes: boxesRef.current,
    };
  }, []);

  // Push current state to history before making changes
  const pushHistory = useCallback(() => {
    const snapshot = getAnnotationSnapshot();
    setHistoryStack((prev) => {
      const next = [...prev, snapshot];
      // Limit history size to prevent memory bloat
      if (next.length > MAX_HISTORY_SIZE) {
        return next.slice(next.length - MAX_HISTORY_SIZE);
      }
      return next;
    });
    // Clear redo stack when new action is performed
    setRedoStack([]);
  }, [getAnnotationSnapshot]);

  // Undo: restore previous state
  const undo = useCallback(() => {
    if (historyRef.current.length === 0) return;

    // Save current state to redo stack
    const currentSnapshot = getAnnotationSnapshot();
    setRedoStack((prev) => [...prev, currentSnapshot]);

    // Pop last state from history and restore
    setHistoryStack((prev) => {
      if (prev.length === 0) return prev;
      const newHistory = [...prev];
      const lastState = newHistory.pop();

      if (lastState) {
        // Restore all annotation state
        setStrokes(lastState.strokes || []);
        setStickyNotes(lastState.stickyNotes || []);
        setTextBoxes(lastState.textBoxes || []);
        setMasks(lastState.masks || []);
        setLines(lastState.lines || []);
        setBoxes(lastState.boxes || []);

        // Persist and broadcast
        scheduleSaveAnnotations(lastState);
        scheduleBroadcastAnnotations(lastState);
      }

      return newHistory;
    });
  }, [getAnnotationSnapshot]);

  // Redo: restore forward state
  const redo = useCallback(() => {
    if (redoRef.current.length === 0) return;

    // Save current state to history stack
    const currentSnapshot = getAnnotationSnapshot();
    setHistoryStack((prev) => [...prev, currentSnapshot]);

    // Pop from redo stack and restore
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const newRedo = [...prev];
      const nextState = newRedo.pop();

      if (nextState) {
        // Restore all annotation state
        setStrokes(nextState.strokes || []);
        setStickyNotes(nextState.stickyNotes || []);
        setTextBoxes(nextState.textBoxes || []);
        setMasks(nextState.masks || []);
        setLines(nextState.lines || []);
        setBoxes(nextState.boxes || []);

        // Persist and broadcast
        scheduleSaveAnnotations(nextState);
        scheduleBroadcastAnnotations(nextState);
      }

      return newRedo;
    });
  }, [getAnnotationSnapshot]);

  // When active textbox changes or textBoxes update, resize the active textarea height
  useEffect(() => {
    if (!activeTextId) return;
    // next tick so DOM has updated widths
    const id = activeTextId;
    const t = setTimeout(() => autoResizeTextarea(id), 0);
    return () => clearTimeout(t);
  }, [activeTextId, textBoxes, autoResizeTextarea]);

  // ─────────────────────────────────────────────────────────────
  // Focus newly-activated text box
  // ─────────────────────────────────────────────────────────────

  // ✅ Teacher: broadcast PDF page changes
  useEffect(() => {
    if (!isActive || !isPdf) return;
    if (!isTeacher) return;
    if (!channelReady || !sendOnChannel) return;

    sendOnChannel({
      type: "PDF_SET_PAGE",
      resourceId: resource._id,
      page: pdfCurrentPage,
    });
  }, [
    isActive,
    isPdf,
    isTeacher,
    channelReady,
    sendOnChannel,
    resource._id,
    pdfCurrentPage,
  ]);

  const initialPdfScrollKeyRef = useRef("");

  useEffect(() => {
    if (!initialPdfScroll || initialPdfScroll.resourceId !== resource._id) return;
    if (!isPdf) return;

    const targetPage = Math.max(1, Number(initialPdfScroll.page) || 1);
    const scrollNorm = Math.min(
      1,
      Math.max(0, Number(initialPdfScroll.scrollNorm) || 0)
    );
    const key = `${initialPdfScroll.resourceId}:${targetPage}:${scrollNorm}:${JSON.stringify(initialPdfScroll.view || null)}`;

    // A teacher restores once; later saved snapshots echo their own live view.
    if (isTeacher && (pdfViewportPublishedRef.current || initialPdfScrollKeyRef.current)) return;
    if (initialPdfScrollKeyRef.current === key) return;
    initialPdfScrollKeyRef.current = key;

    const api = pdfNavApiRef.current;
    if (initialPdfScroll.view && api?.applyView) {
      if (!isTeacher && pdfLiveViewReceivedRef.current) return;
      if (isTeacher) api.restoreView?.(initialPdfScroll.view);
      else api.applyView(initialPdfScroll.view);
      return;
    }

    const id = setTimeout(() => {
      if (!isTeacher && pdfLiveViewReceivedRef.current) return;
      const api = pdfNavApiRef.current;
      if (api?.setPage && targetPage !== pdfCurrentPage) {
        api.setPage(targetPage);
      }

      setTimeout(() => {
        const el = pdfScrollRef.current;
        if (!el) return;
        const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
        el.scrollTop = scrollNorm * maxScroll;
      }, 0);
    }, 150);

    return () => clearTimeout(id);
  }, [initialPdfScroll, resource._id, isPdf, pdfCurrentPage, isTeacher]);

  useEffect(() => {
    if (!isActive || !activeTextId) return;
    const el = document.querySelector(`[data-textbox-id="${activeTextId}"]`);
    if (el) el.focus({ preventScroll: true });
  }, [activeTextId, isActive]);

  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;

    const handleEnded = () => {
      setIsAudioPlaying(false);
      if (isTeacher) {
        sendAudioState({ playing: false, time: audioEl.currentTime || 0 });
      }
    };

    const handlePause = () => {
      if (!audioEl.seeking) {
        setIsAudioPlaying(false);
        if (isTeacher) {
          sendAudioState({ playing: false, time: audioEl.currentTime || 0 });
        }
      }
    };

    audioEl.addEventListener("ended", handleEnded);
    audioEl.addEventListener("pause", handlePause);

    return () => {
      audioEl.removeEventListener("ended", handleEnded);
      audioEl.removeEventListener("pause", handlePause);
    };
  }, [resource._id, isTeacher, sendAudioState]);

  // A listening button plays one part of a track: stop where that part ends.
  // Moving the player somewhere else by hand takes over from the button.
  useEffect(() => {
    if (!isAudioPlaying) return undefined;
    const timer = setInterval(() => {
      const el = audioRef.current;
      const clip = activeClipRef.current;
      if (!el || !clip || el.seeking || el.readyState < 1) return;
      if (el.currentTime < clip.from - 0.5 || (clip.to !== null && el.currentTime > clip.to + 1)) {
        activeClipRef.current = null;
      } else if (clip.to !== null && el.currentTime >= clip.to) {
        activeClipRef.current = null;
        el.pause();
      }
    }, 40);
    return () => clearInterval(timer);
  }, [isAudioPlaying]);

  // ✅ Teacher: periodically broadcast audio state while playing (keeps learners in sync)
  useEffect(() => {
    if (!isActive || !isTeacher) return;
    if (!channelReady || !sendOnChannel) return;
    if (!isAudioPlaying) return;

    const id = setInterval(() => {
      const el = audioRef.current;
      if (!el) return;
      if (el.paused) return;
      sendAudioState({ time: el.currentTime || 0, playing: true });
    }, 750);

    return () => clearInterval(id);
  }, [isActive, isTeacher, channelReady, sendOnChannel, isAudioPlaying, sendAudioState]);

  // ✅ Teacher: after a pause, send a few follow-up "paused" pings so a single
  // dropped packet doesn't leave learners playing while the teacher is stopped.
  useEffect(() => {
    if (!isActive || !isTeacher) return;
    if (!channelReady || !sendOnChannel) return;
    if (isAudioPlaying) return;

    let count = 0;
    const id = setInterval(() => {
      const el = audioRef.current;
      if (!el || !el.paused) {
        clearInterval(id);
        return;
      }
      sendAudioState({ time: el.currentTime || 0, playing: false });
      if (++count >= 3) clearInterval(id);
    }, 400);

    return () => clearInterval(id);
  }, [isActive, isTeacher, channelReady, sendOnChannel, isAudioPlaying, sendAudioState]);

  // ─────────────────────────────────────────────────────────────
  // Close tool / color menus when clicking outside
  // ─────────────────────────────────────────────────────────────
  useEffect(() => {
    function handleClickOutside(e) {
      if (toolMenuRef.current && !toolMenuRef.current.contains(e.target)) {
        setToolMenuOpen(false);
      }

      if (colorMenuRef.current && !colorMenuRef.current.contains(e.target)) {
        setColorMenuOpen(false);
      }

      // P1-11: Close width picker on click outside
      if (widthPickerRef.current && !widthPickerRef.current.contains(e.target)) {
        setShowWidthPicker(false);
      }

      // Close smart toolbar menus on click outside
      if (drawMenuRef.current && !drawMenuRef.current.contains(e.target)) {
        setDrawMenuOpen(false);
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
        setMoreMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []); // Refs are stable, no need to include in deps

  // ─────────────────────────────────────────────────────────────
  // KEYBOARD SHORTCUTS (P0-3: Undo/Redo + Tool switching)
  // ─────────────────────────────────────────────────────────────
  useEffect(() => {
    function handleKeyDown(e) {
      if (!isActive) return;
      // Skip if user is typing in an input/textarea
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea") return;

      const isMac = navigator.platform?.toUpperCase().includes("MAC");
      const cmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;

      // Undo: Cmd+Z / Ctrl+Z
      if (cmdOrCtrl && !e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
        return;
      }

      // Redo: Cmd+Shift+Z / Ctrl+Shift+Z or Ctrl+Y
      if (cmdOrCtrl && e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        redo();
        return;
      }
      if (cmdOrCtrl && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
        return;
      }

      // Tool shortcuts (only when not holding modifiers)
      if (cmdOrCtrl || e.altKey) return;

      switch (e.key.toLowerCase()) {
        case "p":
          e.preventDefault();
          setToolSafe(TOOL_PEN);
          break;
        case "h":
          e.preventDefault();
          setToolSafe(TOOL_HIGHLIGHTER);
          break;
        case "e":
          e.preventDefault();
          setToolSafe(TOOL_ERASER);
          break;
        case "t":
          e.preventDefault();
          setToolSafe(TOOL_TEXT);
          break;
        case "n":
          e.preventDefault();
          setToolSafe(TOOL_NOTE);
          break;
        case "l":
          e.preventDefault();
          setToolSafe(TOOL_POINTER);
          break;
        case "m":
          e.preventDefault();
          setToolSafe(TOOL_MASK);
          break;
        case "1":
          e.preventDefault();
          setToolSafe(TOOL_LINE);
          break;
        case "2":
          e.preventDefault();
          setToolSafe(TOOL_BOX);
          break;
        // P1-6: Selection tool shortcuts
        case "v":
        case "s":
          e.preventDefault();
          setToolSafe(TOOL_SELECT);
          break;
        case "escape":
          e.preventDefault();
          setToolSafe(TOOL_NONE);
          setActiveTextId(null);
          // P1-6: Clear selection on Escape
          setSelectedItems([]);
          setSelectionBox(null);
          break;
        case "delete":
        case "backspace":
          // P1-6: Delete selected items
          if (selectedItems.length > 0) {
            e.preventDefault();
            deleteSelectedItems();
          }
          break;
        default:
          break;
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [undo, redo, isActive]);

  // ─────────────────────────────────────────────────────────────
  // Utility: normalized point relative to containerRef
  // ─────────────────────────────────────────────────────────────
  function getNormalizedPoint(event) {
    return getPrepNormalizedPoint(event, {
      containerRef,
      showGrid,
    });
  }

  // ─────────────────────────────────────────────────────────────
  // Canvas coordinate helpers (for dragging notes/text)
  // ─────────────────────────────────────────────────────────────
  function getCanvasCoordinates(event) {
    return getPrepCanvasCoordinates(event, {
      containerRef,
      canvasRef,
    });
  }

  // ─────────────────────────────────────────────────────────────
  // REDRAW + EXPORT: bitmap rendering helpers
  // ─────────────────────────────────────────────────────────────
  async function handleExport(format = "png") {
    try {
      await exportAnnotatedPage({
        format,
        container: containerRef.current,
        canvas: canvasRef.current,
        isPdf,
        pdfCurrentPage,
        strokes,
        lines,
        boxes,
        textBoxes,
        stickyNotes,
        masks,
        penColor,
        fileBaseName:
          resource?.title || resource?.name || resource?.fileName || "speexify-export",
      });
    } catch (error) {
      console.error("Failed to export annotated page", error);
      window.alert(t(dict, "resources_export_failed"));
    }
  }

  // Expose export to parent (e.g. ClassroomShell control bar)
  useEffect(() => {
    if (isActive && onExportReady) onExportReady(handleExport);
  });

  // REDRAW: render all strokes (normalized) onto canvas (legacy bitmap)
  function redrawCanvasFromStrokes(strokesToDraw) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawStrokesOnContext(ctx, strokesToDraw, canvas.width, canvas.height, {
      penColor,
    });
  }

  useEffect(() => {
    const visibleStrokes = isPdf
      ? strokes.filter((s) => (s.page ?? 1) === pdfCurrentPage)
      : strokes;

    redrawCanvasFromStrokes(visibleStrokes);
  }, [strokes, isPdf, pdfCurrentPage]);

  // ─────────────────────────────────────────────────────────────
  // Load the local annotation cache first, then merge the durable classroom snapshot.
  // ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!storageKey) return;
    // ✅ Reset state when switching resources/materials
    setStickyNotes([]);
    setTextBoxes([]);
    setMasks([]);
    setLines([]);
    setBoxes([]);
    setStrokes([]);
    setCurrentStrokeId(null);
    // Also clear the canvas immediately so nothing "sticks"
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext("2d");
      if (ctx)
        ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
    if (readOnly) return;
    try {
      const raw = window.localStorage.getItem(storageKey);
      // ✅ If no saved annotations for this resource, we keep the reset (empty) state
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.stickyNotes)) setStickyNotes(parsed.stickyNotes);
      if (Array.isArray(parsed.textBoxes)) setTextBoxes(parsed.textBoxes);
      if (Array.isArray(parsed.masks)) setMasks(parsed.masks);
      if (Array.isArray(parsed.lines)) setLines(parsed.lines);
      if (Array.isArray(parsed.boxes)) setBoxes(parsed.boxes);
      if (Array.isArray(parsed.strokes)) {
        setStrokes(
          parsed.strokes.filter(
            (s) => s.tool === TOOL_PEN || s.tool === TOOL_HIGHLIGHTER
          )
        );
      } else if (parsed.canvasData && canvasRef.current) {
        const img = new Image();
        img.onload = () => {
          const canvas = canvasRef.current;
          if (!canvas) return;
          const ctx = canvas.getContext("2d");
          if (!ctx) return;
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        };
        img.src = parsed.canvasData;
      }
    } catch (err) {
      console.warn("Failed to load annotations", err);
    }
  }, [storageKey, readOnly]);

  // Restore the durable classroom snapshot after the local cache loads. The
  // teacher's snapshot is shared with learners, while each user keeps their
  // own private annotation record.
  useEffect(() => {
    if (!sessionId || !resource?._id) return undefined;
    if (readOnly && !isActive) return undefined;
    let cancelled = false;

    api
      .get(annotationsEndpoint || `/sessions/${sessionId}/annotations`, {
        params: { resourceId: resource._id },
      })
      .then(({ data }) => {
        if (cancelled) return;
        const rows = Array.isArray(data?.annotations) ? data.annotations : [];
        const ownId = myUserId == null ? null : String(myUserId);
        const annotation = isTeacher
          ? rows.find((row) => String(row.userId) === ownId) || rows[0]
          : rows.find((row) => String(row.userId) !== ownId) || rows[0];
        const snapshot = annotation?.payload;
        if (!snapshot) return;

        // The teacher snapshot is authoritative for the shared page. Clear
        // any legacy bitmap restored from this learner's local cache before
        // applying the structured snapshot, otherwise stale pixels can sit
        // underneath the current annotations.
        const snapshotCanvas = canvasRef.current;
        const snapshotContext = snapshotCanvas?.getContext?.("2d");
        if (snapshotContext && snapshotCanvas) {
          snapshotContext.clearRect(0, 0, snapshotCanvas.width, snapshotCanvas.height);
        }

        if (Array.isArray(snapshot.stickyNotes)) setStickyNotes(snapshot.stickyNotes);
        if (Array.isArray(snapshot.textBoxes)) setTextBoxes(snapshot.textBoxes);
        if (Array.isArray(snapshot.masks)) setMasks(snapshot.masks);
        if (Array.isArray(snapshot.lines)) setLines(snapshot.lines);
        if (Array.isArray(snapshot.boxes)) setBoxes(snapshot.boxes);
        if (Array.isArray(snapshot.strokes)) {
          setStrokes(
            snapshot.strokes.filter(
              (stroke) => stroke.tool === TOOL_PEN || stroke.tool === TOOL_HIGHLIGHTER
            )
          );
        }
      })
      .catch((err) => {
        if (!cancelled) console.warn("Failed to load server annotations", err);
      });

    return () => {
      cancelled = true;
    };
  }, [
    sessionId,
    resource?._id,
    myUserId,
    isTeacher,
    annotationsEndpoint,
    readOnly,
    isActive,
  ]);

  // ─────────────────────────────────────────────────────────────
  // Resize canvas with container (and redraw strokes)
  // ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;

    function getContainer() {
      if (containerRef.current) return containerRef.current;
      if (!canvasRef.current) return null;
      return canvasRef.current.parentElement || canvasRef.current;
    }

    const container = getContainer();
    if (!container || !canvas) return;

    function resizeCanvas() {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      // Avoid state churn when width has not changed.
      setContainerWidth((prev) => (Math.abs(prev - rect.width) > 0.5 ? rect.width : prev));

      canvas.width = rect.width;
      canvas.height = rect.height;

      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;

      const visibleStrokes = isPdf
        ? strokes.filter((s) => (s.page ?? 1) === pdfCurrentPage)
        : strokes;

      redrawCanvasFromStrokes(visibleStrokes);
    }

    resizeCanvas();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(() => resizeCanvas());
      observer.observe(container);
      return () => observer.disconnect();
    } else {
      window.addEventListener("resize", resizeCanvas);
      return () => window.removeEventListener("resize", resizeCanvas);
    }
  }, [hasScreenShare, isPdf, pdfCurrentPage]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      if (layoutResizeTimeoutRef.current) {
        clearTimeout(layoutResizeTimeoutRef.current);
      }

      layoutResizeTimeoutRef.current = setTimeout(() => {
        layoutResizeTimeoutRef.current = null;
        window.dispatchEvent(new Event("resize"));

        if (isPdf) {
          pdfNavApiRef.current?.autoFit?.();
        }
      }, 80);
    });

    observer.observe(container);

    return () => {
      observer.disconnect();
      if (layoutResizeTimeoutRef.current) {
        clearTimeout(layoutResizeTimeoutRef.current);
        layoutResizeTimeoutRef.current = null;
      }
    };
  }, [isPdf, resource._id]);

  // ─────────────────────────────────────────────────────────────
  // Persistence + broadcasting
  // ─────────────────────────────────────────────────────────────
  const saveDebounceRef = useRef(null);
  const pendingSaveRef = useRef({});

  function saveAnnotations(opts = {}, saveOpts = { includeCanvas: false }) {
    if (readOnly) return;
    savePrepAnnotations(opts, saveOpts, {
      storageKey,
      canvasRef,
      strokesRef,
      stickyNotesRef,
      textBoxesRef,
      masksRef,
      linesRef,
      boxesRef,
    });

    if (sessionId && isTeacher) {
      const payload = {
        canvasData: saveOpts?.includeCanvas ? opts.canvasData : null,
        strokes: opts.strokes ?? strokesRef.current,
        stickyNotes: opts.stickyNotes ?? stickyNotesRef.current,
        textBoxes: opts.textBoxes ?? textBoxesRef.current,
        masks: opts.masks ?? masksRef.current,
        lines: opts.lines ?? linesRef.current,
        boxes: opts.boxes ?? boxesRef.current,
      };
      api
        .put(`/sessions/${sessionId}/annotations`, {
          resourceId: resource._id,
          payload,
        })
        .catch((err) => console.warn("Failed to save server annotations", err));
    }
  }

  const saveAnnotationsRef = useRef(saveAnnotations);
  saveAnnotationsRef.current = saveAnnotations;
  useEffect(() => {
    const flush = () => {
      if (saveDebounceRef.current) clearTimeout(saveDebounceRef.current);
      saveDebounceRef.current = null;
      const pending = pendingSaveRef.current;
      if (Object.keys(pending).length) {
        pendingSaveRef.current = {};
        saveAnnotationsRef.current(pending, { includeCanvas: false });
      }
    };
    if (!isActive) flush();
    const flushWhenHidden = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", flushWhenHidden);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", flushWhenHidden);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [isActive, storageKey]);

  const pendingBroadcastRef = useRef({});
  const broadcastRafRef = useRef(false);

  function scheduleBroadcastAnnotations(partial = {}) {
    schedulePrepBroadcastAnnotations(partial, {
      pendingBroadcastRef,
      broadcastRafRef,
      broadcastAnnotations,
    });
  }

  function scheduleSaveAnnotations(partial = {}) {
    schedulePrepSaveAnnotations(partial, {
      pendingSaveRef,
      saveDebounceRef,
      saveAnnotations,
    });
  }

  function broadcastAnnotations(custom = {}, opts = { includeCanvas: false }) {
    broadcastPrepAnnotations(custom, opts, {
      channelReady,
      sendOnChannel,
      applyingRemoteRef,
      resourceId: resource._id,
      canvasRef,
      strokesRef,
      stickyNotesRef,
      textBoxesRef,
      masksRef,
      linesRef,
      boxesRef,
    });
  }

  // ── Live ink ─────────────────────────────────────────────────
  // While a pen stroke is drawn, small deltas stream every ~50 ms so others
  // see the ink appear live; the finished stroke is then sent on its own.
  const strokeProgressRef = useRef({ strokeId: null, sentCount: 0, timer: null });

  function flushStrokeProgress() {
    const progress = strokeProgressRef.current;
    progress.timer = null;
    if (!channelReady || !sendOnChannel || applyingRemoteRef.current) return;
    const stroke = strokesRef.current.find((item) => item.id === progress.strokeId);
    if (!stroke || stroke.points.length <= progress.sentCount) return;
    sendOnChannel(buildStrokeProgressMessage({
      resourceId: resource._id,
      stroke,
      fromIndex: progress.sentCount,
    }));
    progress.sentCount = stroke.points.length;
  }

  function scheduleStrokeProgress(strokeId) {
    const progress = strokeProgressRef.current;
    if (progress.strokeId !== strokeId) {
      if (progress.timer) clearTimeout(progress.timer);
      strokeProgressRef.current = { strokeId, sentCount: 0, timer: null };
    }
    if (strokeProgressRef.current.timer) return;
    // Runs after React commits the new points (strokesRef is then current).
    strokeProgressRef.current.timer = setTimeout(flushStrokeProgress, 50);
  }

  function broadcastStrokeFinished(stroke) {
    if (!stroke?.id) return;
    const progress = strokeProgressRef.current;
    if (progress.timer) clearTimeout(progress.timer);
    strokeProgressRef.current = { strokeId: null, sentCount: 0, timer: null };
    // Wait for the final points to be committed before sending.
    setTimeout(() => {
      if (!channelReady || !sendOnChannel || applyingRemoteRef.current) return;
      const latest = strokesRef.current.find((item) => item.id === stroke.id) || stroke;
      sendOnChannel(buildStrokeAddMessage({ resourceId: resource._id, stroke: latest }));
    }, 0);
  }

  const annotationAssemblerRef = useRef(null);
  if (!annotationAssemblerRef.current) {
    annotationAssemblerRef.current = createAnnotationStateAssembler();
  }

  function applyRemoteStrokeEvent(message) {
    setStrokes((previous) => {
      const next = applyStrokeEvent(previous, message);
      if (next !== previous && message.type === "ANNOTATION_STROKE_ADD") {
        scheduleSaveAnnotations({ strokes: next });
      }
      return next;
    });
  }

  const lastPointerBroadcastRef = useRef(0);
  function broadcastPointer(normalizedPosOrNull) {
    // Throttle pointer broadcasts to ~30/sec for efficient WS usage
    const now = performance.now();
    if (normalizedPosOrNull && now - lastPointerBroadcastRef.current < 33) return;
    lastPointerBroadcastRef.current = now;

    broadcastPrepPointer(normalizedPosOrNull, {
      channelReady,
      sendOnChannel,
      applyingRemoteRef,
      isPdf,
      pdfCurrentPage,
      isTeacher,
      resourceId: resource._id,
      myUserId,
      user,
    });
  }

  function broadcastPdfFitToPage() {
    broadcastPrepPdfFitToPage({
      channelReady,
      sendOnChannel,
      isTeacher,
      isPdf,
      applyingRemoteRef,
      resourceId: resource._id,
      pdfCurrentPage,
    });
  }

  function applyRemoteAnnotationState(message) {
    applyPrepRemoteAnnotations(message, {
      resourceId: resource._id,
      canvasRef,
      applyingRemoteRef,
      setStickyNotes,
      setTextBoxes,
      setMasks,
      setLines,
      setBoxes,
      setStrokes,
      scheduleSaveAnnotations,
      strokesRef,
      stickyNotesRef,
      textBoxesRef,
      masksRef,
      linesRef,
      boxesRef,
    });
  }

  // ─────────────────────────────────────────────────────────────
  // Subscribe to classroom channel (for sync)
  // ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!classroomChannel?.ready) return;
    if (typeof classroomChannel?.subscribe !== "function") return;

    const unsubscribe = classroomChannel.subscribe((msg) => {
      // Hidden tabs continue receiving comments, but must not play media or
      // scroll/focus a viewer that the participant is no longer looking at.
      const isAnnotationEvent =
        msg?.type === "ANNOTATION_STATE" ||
        msg?.type === "ANNOTATION_STATE_PART" ||
        msg?.type === "ANNOTATION_STROKE_PROGRESS" ||
        msg?.type === "ANNOTATION_STROKE_ADD";
      if (!isActive && !isAnnotationEvent) return;
      if (msg?.resourceId === resource._id) {
        if (msg.type === "ANNOTATION_STROKE_PROGRESS" || msg.type === "ANNOTATION_STROKE_ADD") {
          applyRemoteStrokeEvent(msg);
          return;
        }
        if (msg.type === "ANNOTATION_STATE_PART") {
          const assembled = annotationAssemblerRef.current.push(msg);
          if (assembled) applyRemoteAnnotationState(assembled);
          return;
        }
      }
      if (!isTeacher && msg?.resourceId === resource._id &&
          ["PDF_SCROLL", "PDF_SET_PAGE", "PDF_FIT_TO_PAGE"].includes(msg.type)) {
        pdfLiveViewReceivedRef.current = true;
      }
      if (msg?.type === "PDF_VIEW_REQUEST" && msg.resourceId === resource._id && isTeacher) {
        const view = pdfNavApiRef.current?.getView?.();
        if (view) handlePdfViewportChange(view, { force: true });
        return;
      }
      handlePrepChannelMessage(msg, {
        resourceId: resource._id,
        applyRemoteAnnotationState,
        setTeacherPointerByPage,
        setLearnerPointersByPage,
        isTeacher,
        isPdf,
        pdfCurrentPage,
        pdfNavApiRef,
        pdfScrollRef,
        applyAudioState,
        audioRef,
        setCurrentTrackIndex,
        setIsAudioPlaying,
      });
    });

    return unsubscribe;
  }, [
    classroomChannel?.ready,
    classroomChannel?.subscribe,
    isActive,
    resource._id,
    isTeacher,
    isPdf,
    pdfCurrentPage,
    applyAudioState,
    handlePdfViewportChange,
  ]);

  useEffect(() => {
    if (isActive && isPdf && !isTeacher && channelReady) {
      sendOnChannel?.({ type: "PDF_VIEW_REQUEST", resourceId: resource._id });
    }
  }, [isActive, isPdf, isTeacher, channelReady, sendOnChannel, resource._id]);

  // ─────────────────────────────────────────────────────────────
  // Drawing tools (pen / highlighter / eraser) using normalized coords
  // ─────────────────────────────────────────────────────────────
  // Helper to find top-most item at a normalized point (P1-6)
  function findItemAtPoint(p) {
    return findPrepItemAtPoint(p, {
      isPdf,
      pdfCurrentPage,
      lastInputWasTouch,
      strokes,
      lines,
      boxes,
      textBoxes,
      stickyNotes,
      masks,
      containerRef,
    });
  }

  function eraseAtPoint(e) {
    erasePrepAtPoint(e, {
      getNormalizedPoint,
      pushHistory,
      isPdf,
      pdfCurrentPage,
      lastInputWasTouch,
      strokes,
      lines,
      boxes,
      textBoxes,
      stickyNotes,
      masks,
      containerRef,
      scheduleSaveAnnotations,
      scheduleBroadcastAnnotations,
      setStrokes,
      setLines,
      setBoxes,
      setTextBoxes,
      setStickyNotes,
      setMasks,
      activeTextId,
      setActiveTextId,
      textAreaRefs,
    });
  }

  function startDrawing(e) {
    startPrepDrawing(e, {
      tool,
      setIsDrawing,
      eraseAtPoint,
      getNormalizedPoint,
      pushHistory,
      penColor,
      isPdf,
      pdfCurrentPage,
      penStrokeWidth,
      setStrokes,
      setCurrentStrokeId,
      onStrokeProgress: scheduleStrokeProgress,
    });
  }

  function draw(e) {
    drawPrepStrokeOrDrag(e, {
      dragState,
      getCanvasCoordinates,
      setStickyNotes,
      setTextBoxes,
      scheduleSaveAnnotations,
      scheduleBroadcastAnnotations,
      isDrawing,
      tool,
      eraseAtPoint,
      currentStrokeId,
      getNormalizedPoint,
      setStrokes,
      onStrokeProgress: scheduleStrokeProgress,
    });
  }

  function stopDrawing() {
    stopPrepDrawing({
      isDrawing,
      dragState,
      maskDrag,
      currentStrokeId,
      tool,
      strokes,
      getDetectedShape,
      setStrokes,
      scheduleSaveAnnotations,
      scheduleBroadcastAnnotations,
      setIsDrawing,
      setCurrentStrokeId,
      setDragState,
      setMaskDrag,
      broadcastStrokeFinished,
    });
  }

  // ─────────────────────────────────────────────────────────────
  // Sticky notes
  // ─────────────────────────────────────────────────────────────
  function handleClickForNote(e) {
    createPrepStickyNote(e, {
      tool,
      getCanvasCoordinates,
      isPdf,
      pdfCurrentPage,
      pushHistory,
      stickyNotes,
      setStickyNotes,
      scheduleSaveAnnotations,
      scheduleBroadcastAnnotations,
    });
  }

  function updateNoteText(id, text) {
    updatePrepStickyNoteText(id, text, {
      stickyNotes,
      setStickyNotes,
      scheduleSaveAnnotations,
      scheduleBroadcastAnnotations,
    });
  }

  function deleteNote(id) {
    deletePrepStickyNote(id, {
      stickyNotes,
      setStickyNotes,
      saveAnnotations,
      broadcastAnnotations,
    });
  }

  function startNoteDrag(e, note) {
    startPrepNoteDrag(e, note, {
      tool,
      getCanvasCoordinates,
      setDragState,
    });
  }

  // ─────────────────────────────────────────────────────────────
  // Text boxes
  // ─────────────────────────────────────────────────────────────
  function createTextBox(e) {
    createPrepTextBox(e, {
      getNormalizedPoint,
      penColor,
      isPdf,
      pdfCurrentPage,
      pushHistory,
      textBoxes,
      setTextBoxes,
      setActiveTextId,
      scheduleSaveAnnotations,
      scheduleBroadcastAnnotations,
      autoResizeTextarea,
    });
  }

  function updateTextBoxText(id, text) {
    updatePrepTextBoxText(id, text, {
      penColor,
      setTextBoxes,
      autoFitTextBoxWidthIfNeeded,
      scheduleSaveAnnotations,
      scheduleBroadcastAnnotations,
      autoResizeTextarea,
    });
  }

  function handlePenColorChange(nextColor) {
    setPenColor(nextColor);

    if (activeTextId) {
      const textarea = textAreaRefs.current?.[activeTextId];
      const start = Number(textarea?.selectionStart);
      const end = Number(textarea?.selectionEnd);

      if (!Number.isFinite(start) || !Number.isFinite(end) || start === end) {
        return;
      }

      pushHistory();

      setTextBoxes((prev) => {
        const updated = prev.map((box) =>
          box.id === activeTextId
            ? applyPrepTextColorRange(box, start, end, nextColor)
            : box
        );

        scheduleSaveAnnotations({ textBoxes: updated });
        scheduleBroadcastAnnotations({ textBoxes: updated });

        return updated;
      });

      requestAnimationFrame(() => {
        const currentTextarea = textAreaRefs.current?.[activeTextId];
        currentTextarea?.focus?.();
        currentTextarea?.setSelectionRange?.(start, end);
      });
      return;
    }

    const targetTextIds = new Set(
      selectedItems
        .filter((item) => item.type === "text")
        .map((item) => item.id)
    );

    if (targetTextIds.size === 0) return;

    pushHistory();

    setTextBoxes((prev) => {
      const updated = prev.map((box) =>
        targetTextIds.has(box.id)
          ? applyPrepTextColorRange(
              box,
              0,
              String(box.text || "").length,
              nextColor
            )
          : box
      );

      scheduleSaveAnnotations({ textBoxes: updated });
      scheduleBroadcastAnnotations({ textBoxes: updated });

      return updated;
    });
  }

  function deleteTextBox(id) {
    deletePrepTextBox(id, {
      textBoxes,
      setTextBoxes,
      scheduleSaveAnnotations,
      scheduleBroadcastAnnotations,
      activeTextId,
      setActiveTextId,
      textAreaRefs,
    });
  }

  function startTextDrag(e, box) {
    startPrepTextDrag(e, box, {
      tool,
      getCanvasCoordinates,
      setDragState,
    });
  }

  function startFontSizeResize(e, box) {
    startPrepFontSizeResize(e, box, {
      containerRef,
      canvasRef,
      setWidthResizeState,
      setHeightResizeState,
      setTextBoxes,
      setResizeState,
      annotationScale,
    });
  }

  function handleFontSizeResize(e) {
    handlePrepFontSizeResize(e, {
      resizeState,
      setTextBoxes,
      measureTextWidthPx,
      autoFitTextBoxWidthIfNeeded,
      scheduleSaveAnnotations,
      scheduleBroadcastAnnotations,
      autoResizeTextarea,
    });
  }

  function stopFontSizeResize() {
    stopPrepFontSizeResize({
      resizeState,
      setResizeState,
      saveAnnotations,
      broadcastAnnotations,
    });
  }

  function startWidthResize(e, box, direction) {
    startPrepWidthResize(e, box, direction, {
      containerRef,
      canvasRef,
      setWidthResizeState,
      setHeightResizeState,
      setTextBoxes,
      annotationScale,
    });
  }

  function handleWidthResize(e) {
    handlePrepWidthResize(e, {
      widthResizeState,
      setTextBoxes,
      measureTextWidthPx,
      autoFitTextBoxWidthIfNeeded,
      scheduleSaveAnnotations,
      scheduleBroadcastAnnotations,
      autoResizeTextarea,
    });
  }
  function stopWidthResize() {
    stopPrepWidthResize({
      widthResizeState,
      setWidthResizeState,
      saveAnnotations,
      broadcastAnnotations,
    });
  }

  function startHeightResize(e, box, direction) {
    startPrepHeightResize(e, box, direction, {
      containerRef,
      canvasRef,
      setWidthResizeState,
      setHeightResizeState,
      setTextBoxes,
      annotationScale,
    });
  }

  function handleHeightResize(e) {
    handlePrepHeightResize(e, {
      heightResizeState,
      setTextBoxes,
      scheduleSaveAnnotations,
      scheduleBroadcastAnnotations,
      autoResizeTextarea,
    });
  }

  function stopHeightResize() {
    stopPrepHeightResize({
      heightResizeState,
      setHeightResizeState,
      saveAnnotations,
      broadcastAnnotations,
    });
  }

  // ─────────────────────────────────────────────────────────────
  // Mask blocks
  // ─────────────────────────────────────────────────────────────
  function startMaskMove(e, mask) {
    startPrepMaskMove(e, mask, {
      getNormalizedPoint,
      setMaskDrag,
    });
  }

  function deleteMask(id) {
    deletePrepMask(id, {
      setMasks,
      scheduleSaveAnnotations,
      scheduleBroadcastAnnotations,
    });
  }

  function finalizeCreatingMask(endPoint) {
    finalizePrepCreatingMask(endPoint, {
      maskDrag,
      setMaskDrag,
      isPdf,
      pdfCurrentPage,
      pushHistory,
      setMasks,
      scheduleSaveAnnotations,
      scheduleBroadcastAnnotations,
    });
  }

  function finalizeCreatingShape(endPoint) {
    finalizePrepCreatingShape(endPoint, {
      shapeDrag,
      setShapeDrag,
      isPdf,
      pdfCurrentPage,
      pushHistory,
      penColor,
      setLines,
      setBoxes,
      scheduleSaveAnnotations,
      scheduleBroadcastAnnotations,
    });
  }

  // ─────────────────────────────────────────────────────────────
  // P0-5: Clear All with Confirmation Modal
  // ─────────────────────────────────────────────────────────────

  // Request clear - shows confirmation modal
  // P1-6: Delete selected items
  function deleteSelectedItems() {
    deleteSelectedPrepItems({
      selectedItems,
      pushHistory,
      strokes,
      stickyNotes,
      textBoxes,
      masks,
      lines,
      boxes,
      setStrokes,
      setStickyNotes,
      setTextBoxes,
      setMasks,
      setLines,
      setBoxes,
      scheduleSaveAnnotations,
      scheduleBroadcastAnnotations,
      setSelectedItems,
      setSelectionBox,
    });
  }

  function requestClearAll() {
    openPrepClearConfirm(setShowClearConfirm);
  }

  // Cancel clear - hides confirmation modal
  function cancelClearAll() {
    closePrepClearConfirm(setShowClearConfirm);
  }

  // Confirmed clear - actually performs the clear (ONLY CURRENT PAGE when PDF)
  function confirmClearAll() {
    confirmPrepClearAll({
      setShowClearConfirm,
      pushHistory,
      isPdf,
      pdfCurrentPage,
      canvasRef,
      strokes,
      stickyNotes,
      textBoxes,
      masks,
      lines,
      boxes,
      setStrokes,
      setStickyNotes,
      setTextBoxes,
      setMasks,
      setLines,
      setBoxes,
      setDragState,
      setMaskDrag,
      setShapeDrag,
      setActiveTextId,
      setTeacherPointerByPage,
      setLearnerPointersByPage,
      storageKey,
      broadcastAnnotations,
      broadcastPointer,
    });
  }

  // ─────────────────────────────────────────────────────────────
  // Mouse handlers
  // ─────────────────────────────────────────────────────────────
  // ─────────────────────────────────────────────────────────────
  // P2-17: Touch Gesture Handlers (Zoom/Pan)
  // ─────────────────────────────────────────────────────────────
  function handleTouchStartGesture(e) {
    handlePrepTouchStartGesture(e, {
      gestureRef,
      viewport,
    });
    if (isPdf && e.touches.length === 2) {
      gestureRef.current.pdfZoom = pdfNavApiRef.current?.zoom || 1;
      gestureRef.current.pdfScrollX = pdfScrollRef.current?.scrollLeft || 0;
      gestureRef.current.pdfScrollY = pdfScrollRef.current?.scrollTop || 0;
    }
  }

  function handleGestureMove(e) {
    if (isPdf && gestureRef.current.active && e.touches.length === 2) {
      e.preventDefault();
      const [a,b]=e.touches;
      const g=gestureRef.current;
      const distance=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
      pdfNavApiRef.current?.setZoomPercent?.(100*g.pdfZoom*distance/(g.startDist||1));
      if (pdfScrollRef.current) {
        pdfScrollRef.current.scrollLeft=g.pdfScrollX-((a.clientX+b.clientX)/2-g.startX);
        pdfScrollRef.current.scrollTop=g.pdfScrollY-((a.clientY+b.clientY)/2-g.startY);
      }
      return;
    }
    handlePrepGestureMove(e, {
      gestureRef,
      setViewport,
    });
  }

  function handleMouseDown(e) {
    handlePrepMouseDown(e, {
      tool,
      setLastInputWasTouch,
      activeStylusRef,
      palmRejectionTimeoutRef,
      getNormalizedPoint,
      handleSelectionPointerDown: handlePrepSelectionPointerDown,
      selectionCtx: {
        findItemAtPoint,
        selectedItems,
        setSelectedItems,
        setSelectionBox,
        setGroupDrag,
        collections: {
          strokes,
          stickyNotes,
          textBoxes,
          masks,
          lines,
          boxes,
        },
      },
      isPdf,
      pdfCurrentPage,
      isTeacher,
      myUserId,
      setTeacherPointerByPage,
      setLearnerPointersByPage,
      broadcastPointer,
      setMaskDrag,
      setShapeDrag,
      activeTextId,
      setActiveTextId,
      createTextBox,
      startDrawing,
      handleClickForNote,
    });
  }

  function handleMouseMove(e) {
    handlePrepMouseMove(e, {
      activeStylusRef,
      resizeState,
      widthResizeState,
      heightResizeState,
      handleFontSizeResize,
      handleWidthResize,
      handleHeightResize,
      groupDrag,
      getNormalizedPoint,
      handleGroupDragMove: handlePrepGroupDragMove,
      groupDragCtx: {
        groupDrag,
        strokes,
        stickyNotes,
        textBoxes,
        masks,
        lines,
        boxes,
        setStrokes,
        setStickyNotes,
        setTextBoxes,
        setMasks,
        setLines,
        setBoxes,
      },
      selectionBox,
      handleSelectionBoxMove: handlePrepSelectionBoxMove,
      setSelectionBox,
      maskDrag,
      setMaskDrag,
      setMasks,
      scheduleSaveAnnotations,
      scheduleBroadcastAnnotations,
      shapeDrag,
      setShapeDrag,
      dragState,
      draw,
      tool,
      isPdf,
      pdfCurrentPage,
      isTeacher,
      myUserId,
      setTeacherPointerByPage,
      setLearnerPointersByPage,
      broadcastPointer,
    });
  }

  function handleMouseUp(e) {
    handlePrepMouseUp(e, {
      groupDrag,
      finalizeGroupDrag: finalizePrepGroupDrag,
      finalizeGroupDragCtx: {
        groupDrag,
        setGroupDrag,
        strokes,
        stickyNotes,
        textBoxes,
        masks,
        lines,
        boxes,
        scheduleSaveAnnotations,
        scheduleBroadcastAnnotations,
      },
      selectionBox,
      finalizeSelectionBox: finalizePrepSelectionBox,
      finalizeSelectionBoxCtx: {
        selectionBox,
        isPdf,
        pdfCurrentPage,
        strokes,
        stickyNotes,
        textBoxes,
        masks,
        lines,
        boxes,
        containerWidth,
        setSelectedItems,
        setSelectionBox,
      },
      resizeState,
      stopFontSizeResize,
      widthResizeState,
      stopWidthResize,
      heightResizeState,
      stopHeightResize,
      maskDrag,
      getNormalizedPoint,
      finalizeCreatingMask,
      setMaskDrag,
      saveAnnotations,
      broadcastAnnotations,
      shapeDrag,
      finalizeCreatingShape,
      stopDrawing,
    });
  }

  // ✅ Make resize/drag track the cursor even if it leaves the overlay
  useEffect(() => {
    const shouldCapture =
      !!resizeState ||
      !!widthResizeState ||
      !!heightResizeState ||
      !!dragState ||
      !!maskDrag ||
      !!shapeDrag ||
      !!isDrawing;

    if (!shouldCapture) return;

    const onMove = (e) => handleMouseMove(e);
    const onUp = (e) => handleMouseUp(e);

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);

    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    resizeState,
    widthResizeState,
    heightResizeState,
    dragState,
    maskDrag,
    shapeDrag,
    isDrawing,
  ]);

  useEffect(() => {
    if (!resizeState && !widthResizeState && !heightResizeState) return;

    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;

    document.body.style.cursor = resizeState
      ? "nwse-resize"
      : heightResizeState
        ? "ns-resize"
        : "ew-resize";
    document.body.style.userSelect = "none";

    return () => {
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
    };
  }, [resizeState, widthResizeState, heightResizeState]);

  // ─────────────────────────────────────────────────────────────
  // Tool switching helper (toggling)
  // ─────────────────────────────────────────────────────────────
  function setToolSafe(nextTool) {
    setPrepToolSafe(nextTool, {
      tool,
      setTool,
      isPdf,
      pdfCurrentPage,
      isTeacher,
      myUserId,
      setTeacherPointerByPage,
      setLearnerPointersByPage,
      broadcastPointer,
    });
  }

  // ─────────────────────────────────────────────────────────────
  // Render overlay
  // ─────────────────────────────────────────────────────────────
  function renderAnnotationsOverlay() {
    return (
      <PrepAnnotationsOverlay
        ctx={{
          toolMenuOpen,
          colorMenuOpen,
          isPdf,
          pdfCurrentPage,
          teacherPointerByPage,
          learnerPointersByPage,
          tool,
          stickyNotes,
          textBoxes,
          masks,
          maskDrag,
          showGrid,
          measureSpanRef,
          canvasRef,
          handleMouseMove,
          handleMouseUp,
          handleGestureMove,
          gestureRef,
          handleTouchStartGesture,
          handleMouseDown,
          strokes,
          lines,
          boxes,
          penColor,
          selectionBox,
          selectedItems,
          activeTextId,
          resizeState,
          widthResizeState,
          heightResizeState,
          annotationScale,
          deleteTextBox,
          startTextDrag,
          blurDebounceRef,
          startWidthResize,
          startHeightResize,
          textAreaRefs,
          updateTextBoxText,
          handleTextBoxBlur,
          autoResizeTextarea,
          startFontSizeResize,
          setActiveTextId,
          textPlaceholder: t(dict, "resources_prep_text_placeholder"),
          startNoteDrag,
          deleteNote,
          updateNoteText,
          notePlaceholder: t(dict, "resources_prep_note_placeholder"),
          startMaskMove,
          shapeDrag,
          readOnly,
        }}
      />
    );
  }

  // ─────────────────────────────────────────────────────────────
  // Viewer activity flag
  // ─────────────────────────────────────────────────────────────
  const viewerIsActive = !!isScreenShareActive || hasScreenShare || !!viewerUrl;

  // ─────────────────────────────────────────────────────────────
  // Audio tracks (single + multiple)
  // ─────────────────────────────────────────────────────────────
  const audioTracks = buildPrepAudioTracks(resource);

  const hasAudio = audioTracks.length > 0;
  const safeTrackIndex = hasAudio
    ? Math.min(currentTrackIndex, Math.max(audioTracks.length - 1, 0))
    : 0;
  const currentTrack = hasAudio ? audioTracks[safeTrackIndex] : null;

  // ─────────────────────────────────────────────────────────────
  // Listening buttons on the slide: play one part of a track
  // ─────────────────────────────────────────────────────────────
  function playPageAudio(button) {
    const index = audioTracks.findIndex((track) => track.id === button.track);
    if (lockNavigation || index < 0 || !audioRef.current) return;
    if (activeClipRef.current?.id === button.id && !audioRef.current.paused) {
      audioRef.current.pause();
      return;
    }
    // Stop first: learners then start again from the exact place, even when
    // the new part is right next to the one that was playing.
    activeClipRef.current = null;
    if (!audioRef.current.paused) {
      audioRef.current.pause();
      sendAudioState({ trackIndex: safeTrackIndex, playing: false });
    }
    // The new track has to be on the player before play(), inside this click:
    // Safari only allows sound that starts in the click itself.
    if (index !== safeTrackIndex) flushSync(() => setCurrentTrackIndex(index));

    const el = audioRef.current;
    activeClipRef.current = button;
    const goToStart = () => {
      if (activeClipRef.current === button && Math.abs(el.currentTime - button.from) > 0.1) el.currentTime = button.from;
    };
    if (el.readyState < 1) el.addEventListener("loadedmetadata", goToStart, { once: true });
    el.currentTime = button.from;
    el.play().then(
      () => {
        if (activeClipRef.current !== button) return;
        setIsAudioPlaying(true);
        sendAudioState({ trackIndex: index, time: Math.max(button.from, el.currentTime), playing: true });
      },
      (error) => {
        // A newer click replaced this one; that is not a failure.
        if (activeClipRef.current !== button || error?.name === "AbortError") return;
        activeClipRef.current = null;
        setIsAudioPlaying(false);
      }
    );
  }

  // ─────────────────────────────────────────────────────────────
  // Current tool meta
  // ─────────────────────────────────────────────────────────────
  const currentToolIcon = getPrepCurrentToolIcon(tool);
  const currentToolLabel = getPrepCurrentToolLabel(tool, {
    pen: t(dict, "resources_toolbar_pen"),
    highlighter: t(dict, "resources_toolbar_highlighter"),
    text: t(dict, "resources_toolbar_text"),
    eraser: t(dict, "resources_toolbar_eraser"),
    note: t(dict, "resources_toolbar_note"),
    pointer: t(dict, "resources_toolbar_pointer"),
  });

  // ─────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────
  return (
    <>
      <PrepBreadcrumbs
        show={showBreadcrumbs}
        prefix={prefix}
        track={track}
        level={level}
        subLevel={subLevel}
        unit={unit}
        rootLabel={t(dict, "resources_breadcrumb_root")}
        prepRoomLabel={t(dict, "resources_breadcrumb_prep_room")}
      />

      <div className={layoutClasses}>
        <PrepInfoSidebar
          show={showSidebar}
          resource={resource}
          prefix={prefix}
          unit={unit}
          locale={locale}
          viewerRawUrl={viewer?.rawUrl}
          backToPickerLabel={t(dict, "resources_prep_info_back_to_picker")}
          viewUnitLabel={t(dict, "resources_prep_info_view_unit")}
          openRawLabel={t(dict, "resources_prep_info_open_raw")}
        />

        <section className="prep-viewer">
          {viewerIsActive ? (
            <>
              {/* Toolbar */}
              {!readOnly && <div className={`prep-phone-tools${phoneToolsOpen ? " is-open" : ""}`}>
              {/* Phones: drawing tools fold behind one button so the lesson
                  gets the screen. Hidden on larger screens (display: none). */}
              <button
                type="button"
                className="prep-phone-tools__toggle"
                onClick={() => setPhoneToolsOpen((open) => !open)}
                aria-expanded={phoneToolsOpen}
                aria-label={t(dict, phoneToolsOpen ? "resources_toolbar_tools_hide" : "resources_toolbar_tools_show")}
                title={t(dict, phoneToolsOpen ? "resources_toolbar_tools_hide" : "resources_toolbar_tools_show")}
              >
                {phoneToolsOpen ? <X size={18} aria-hidden="true" /> : <PenLine size={18} aria-hidden="true" />}
              </button>
              <PrepToolbar
                hideSidebar={hideSidebar}
                sidebarCollapsed={sidebarCollapsed}
                setSidebarCollapsed={setSidebarCollapsed}
                sidebarShowLabel={t(dict, "resources_toolbar_sidebar_show")}
                sidebarHideLabel={t(dict, "resources_toolbar_sidebar_hide")}
                classroomChannel={classroomChannel}
                channelReady={channelReady}
                undo={undo}
                redo={redo}
                historyLength={historyStack.length}
                redoLength={redoStack.length}
                hasAudio={hasAudio}
                audioTracks={audioTracks}
                safeTrackIndex={safeTrackIndex}
                setCurrentTrackIndex={setCurrentTrackIndex}
                setIsAudioPlaying={setIsAudioPlaying}
                audioRef={audioRef}
                isTeacher={isTeacher}
                canControlAudio={!lockNavigation}
                sendOnChannel={sendOnChannel}
                sendAudioState={sendAudioState}
                isAudioPlaying={isAudioPlaying}
                needsAudioUnlock={needsAudioUnlock}
                setNeedsAudioUnlock={setNeedsAudioUnlock}
                currentTrackUrl={currentTrack ? currentTrack.url : null}
                tool={tool}
                drawMenuRef={drawMenuRef}
                moreMenuRef={moreMenuRef}
                drawMenuOpen={drawMenuOpen}
                setDrawMenuOpen={setDrawMenuOpen}
                moreMenuOpen={moreMenuOpen}
                setMoreMenuOpen={setMoreMenuOpen}
                setShowWidthPicker={setShowWidthPicker}
                setColorMenuOpen={setColorMenuOpen}
                setToolSafe={setToolSafe}
                showGrid={showGrid}
                setShowGrid={setShowGrid}
                handleExport={handleExport}
                exportLabel={t(dict, "resources_export_label")}
                exportPngLabel={t(dict, "resources_export_png")}
                exportPdfLabel={t(dict, "resources_export_pdf")}
                exportHintLabel={t(dict, "resources_export_hint")}
                viewport={viewport}
                setViewport={setViewport}
                requestClearAll={requestClearAll}
                widthPickerRef={widthPickerRef}
                setToolMenuOpen={setToolMenuOpen}
                widthLabel={t(dict, "resources_toolbar_width")}
                penStrokeWidth={penStrokeWidth}
                showWidthPicker={showWidthPicker}
                STROKE_WIDTH_OPTIONS={STROKE_WIDTH_OPTIONS}
                setPenStrokeWidth={setPenStrokeWidth}
                colorMenuRef={colorMenuRef}
                penColor={penColor}
                colorMenuOpen={colorMenuOpen}
                PEN_COLORS={PEN_COLORS}
                setPenColor={handlePenColorChange}
              />
              </div>}

              <div className="prep-viewer__frame-wrapper">
                <PrepViewerFrame
                  hasScreenShare={hasScreenShare}
                  isScreenShareActive={!!isScreenShareActive}
                  containerRef={containerRef}
                  viewport={viewport}
                  screenVideoRef={screenVideoRef}
                  renderAnnotationsOverlay={renderAnnotationsOverlay}
                  isPdf={isPdf}
                  pdfViewerUrl={pdfViewerUrl}
                  pdfFitMode={sessionId ? "classroom" : "width"}
                  onPdfViewportChange={handlePdfViewportChange}
                  pdfScrollRef={pdfScrollRef}
                  handlePdfNavStateChange={handlePdfNavStateChange}
                  broadcastPdfFitToPage={broadcastPdfFitToPage}
                  locale={locale}
                  viewerUrl={viewerUrl}
                  resourceTitle={resource.title}
                  viewer={viewer}
                  canNavigatePages={!lockNavigation}
                  audioPlayer={hasAudio ? {
                    tracks: audioTracks,
                    trackId: currentTrack.id,
                    audioRef,
                    isPlaying: isAudioPlaying,
                    canControl: !lockNavigation,
                    onPlay: playPageAudio,
                  } : null}
                />
              </div>
            </>
          ) : (
            <div className="prep-viewer__placeholder">
              <h2>{t(dict, "resources_viewer_no_preview_title")}</h2>
              <p>{t(dict, "resources_viewer_no_preview_text")}</p>
            </div>
          )}
        </section>
      </div>

      <PrepClearConfirmModal
        show={showClearConfirm}
        isPdf={isPdf}
        pdfCurrentPage={pdfCurrentPage}
        onCancel={cancelClearAll}
        onConfirm={confirmClearAll}
        title={t(dict, "resources_clear_confirm_title")}
        messagePage={t(dict, "resources_clear_confirm_message_page", {
          page: pdfCurrentPage,
        })}
        message={t(dict, "resources_clear_confirm_message")}
        cancelLabel={t(dict, "resources_clear_confirm_cancel")}
        confirmLabel={t(dict, "resources_clear_confirm_yes")}
      />
    </>
  );
}

export default memo(PrepShell);

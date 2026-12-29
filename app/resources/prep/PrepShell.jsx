// app/resources/prep/PrepShell.jsx
"use client";

import { memo, useEffect, useRef, useState, useCallback } from "react";
import { flushSync } from "react-dom";
import { resizePrepTextEditor } from "./prepTextEditorDOM";
import PrepBreadcrumbs from "./PrepBreadcrumbs";
import PrepInfoSidebar from "./PrepInfoSidebar";
import PrepViewerFrame from "./PrepViewerFrame";
import PencilTray from "./PencilTray";
import PrepAudioControls from "./PrepAudioControls";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import PrepAnnotationsOverlay from "./PrepAnnotationsOverlay";
import PrepClearConfirmModal from "./PrepClearConfirmModal";
import useTrayInput from "./useTrayInput";
import useTraySettings from "./useTraySettings";
import { clamp, exportAnnotatedPage } from "./prepAnnotationUtils";
import {
  LISTS, TOOL_HIGHLIGHTER, TOOL_MASK, TOOL_NOTE, TOOL_PEN, TOOL_POINTER, TOOL_SELECT, TOOL_SHAPE, TOOL_TEXT,
  TRAY_COLORS, TRAY_TOOLS, clearPage, colorKey, isInk, markId, onPage, recolorMarks, removeMarks, toggleAllCovers,
  markBounds, toggleCover, toolColor, toolSize,
} from "./trayModel.mjs";
import { handlePrepChannelMessage } from "./prepRealtimeSync";
import {
  applyStrokeEvent,
  buildStrokeAddMessage,
  buildStrokeProgressMessage,
  createAnnotationStateAssembler,
} from "@/lib/classroomAnnotationSync.mjs";
import { getAudioTargetTime, planAudioSync, shouldApplyAudioState } from "./audioSync.mjs";
import { buildPrepAudioTracks } from "./prepViewModel";
import {
  savePrepAnnotations,
  schedulePrepBroadcastAnnotations,
  schedulePrepSaveAnnotations,
  broadcastPrepAnnotations,
  broadcastPrepPointer,
  broadcastPrepPdfFitToPage,
  applyPrepRemoteAnnotations,
} from "./prepPersistenceLogic";
import {
  createPrepTextBox,
  updatePrepTextBoxText,
  applyPrepTextColorRange,
  startPrepFontSizeResize,
  handlePrepFontSizeResize,
  stopPrepFontSizeResize,
  startPrepWidthResize,
  handlePrepWidthResize,
  stopPrepWidthResize,
} from "./prepTextBoxLogic";
import { getPrepTextClickOffset } from "./prepTextEditorDOM";
import { handlePrepGestureMove, handlePrepTouchStartGesture } from "./prepInputHandlers";
import { useClassroomText } from "@/app/classroom/[sessionId]/classroomText";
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

  const ct = useClassroomText();
  const [tool, setTool] = useState(TOOL_SELECT);
  // Teacher pointer is now per-page
  const [teacherPointerByPage, setTeacherPointerByPage] = useState({});
  // shape: { [pageNumber]: { x, y } }

  // Learner pointers are now per-page, per-user
  const [learnerPointersByPage, setLearnerPointersByPage] = useState({});
  // shape: { [pageNumber]: { [userId]: { x, y } } }

  const [stickyNotes, setStickyNotes] = useState([]);
  const [textBoxes, setTextBoxes] = useState([]);
  const [masks, setMasks] = useState([]); // covers over parts of the page
  const [lines, setLines] = useState([]); // [{id, x1, y1, x2, y2, color, page}]
  const [boxes, setBoxes] = useState([]); // [{id, x, y, width, height, color, page}]
  const [resizeState, setResizeState] = useState(null); // { id, startY, startFontSize }
  const [widthResizeState, setWidthResizeState] = useState(null); // { id, startX, startWidth, direction }
  const [activeTextId, setActiveTextId] = useState(null);
  const [activeNoteId, setActiveNoteId] = useState(null);
  const pendingEditRef = useRef(null); // where the cursor goes when text opens for editing
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // ─────────────────────────────────────────────────────────────
  // P0-4: Text Box Focus Fix - Debounce blur to prevent accidental deactivation
  // P0-5: Clear All Confirmation Modal
  // ─────────────────────────────────────────────────────────────
  const blurDebounceRef = useRef(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  // ─────────────────────────────────────────────────────────────
  // P1 FEATURE STATE
  // ─────────────────────────────────────────────────────────────
  // Covers belong to whoever leads: a learner in class can't lift one.
  const canCover = isTeacher || !sessionId;
  const { settings, updateSettings, folded, setFolded } = useTraySettings(isTeacher);
  const [darkPage, setDarkPage] = useState(false);
  const [hint, setHint] = useState("");
  const layerRef = useRef(null); // the drawing layer over the page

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


  // ✅ Track container width for proportional scaling of annotations
  // Reference width is 800px (typical desktop PDF viewer width)
  const [containerWidth, setContainerWidth] = useState(800);
  const [containerHeight, setContainerHeight] = useState(450);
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
          widthResizeState?.id === boxId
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
    [resizeState, widthResizeState]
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
  // KEYBOARD SHORTCUTS (P0-3: Undo/Redo + Tool switching)
  // ─────────────────────────────────────────────────────────────
  const keysRef = useRef(null); // the latest handler, set further down
  useEffect(() => {
    if (!isActive || readOnly) return undefined;
    const handleKeyDown = (event) => keysRef.current?.(event);
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isActive, readOnly]);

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

  // The canvas only ever shows a drawing saved as one picture by a very old
  // lesson. As soon as there are real marks, that picture is out of date.
  useEffect(() => {
    const canvas = canvasRef.current;
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
  }, [strokes, isPdf, pdfCurrentPage]);

  // Highlighter ink darkens a light page and lights up a dark one.
  useEffect(() => {
    if (!isPdf) return undefined;
    const look = () => {
      const canvas = containerRef.current?.querySelector?.(".cpv-page-canvas");
      const small = document.createElement("canvas");
      small.width = 16;
      small.height = 9;
      const context = small.getContext("2d", { willReadFrequently: true });
      if (!canvas?.width || !context) return;
      try {
        context.drawImage(canvas, 0, 0, 16, 9);
        const { data } = context.getImageData(0, 0, 16, 9);
        let light = 0;
        for (let i = 0; i < data.length; i += 4) light += data[i + 3] ? 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2] : 255;
        setDarkPage(light / (data.length / 4) < 105);
      } catch { /* a page the browser won't let us read counts as light */ }
    };
    // The page is drawn a moment after it is chosen, later on slow phones.
    const timers = [150, 700, 2000].map((wait) => setTimeout(look, wait));
    return () => timers.forEach(clearTimeout);
  }, [isPdf, pdfCurrentPage, containerWidth, resource._id]);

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
    setActiveTextId(null);
    setActiveNoteId(null);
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
        setStrokes(parsed.strokes.filter(isInk));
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
          setStrokes(snapshot.strokes.filter(isInk));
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
      setContainerHeight((prev) => (Math.abs(prev - rect.height) > 0.5 ? rect.height : prev));

      canvas.width = rect.width;
      canvas.height = rect.height;

      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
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
      const latest = strokesRef.current.find((item) => item.id === stroke.id);
      if (!latest) return; // undone already: sending it would bring it back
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
  // THE PENCIL TRAY: marks on the page
  // ─────────────────────────────────────────────────────────────
  const page = isPdf ? pdfCurrentPage : 1;
  const pageSize = { width: containerWidth, height: containerHeight };

  const markStores = {
    strokes: [strokesRef, setStrokes],
    stickyNotes: [stickyNotesRef, setStickyNotes],
    textBoxes: [textBoxesRef, setTextBoxes],
    masks: [masksRef, setMasks],
    lines: [linesRef, setLines],
    boxes: [boxesRef, setBoxes],
  };
  const getMarks = () => Object.fromEntries(Object.entries(markStores).map(([key, [ref]]) => [key, ref.current]));

  /** On this screen only (while something is being drawn or dragged). */
  function setLocalMarks(partial) {
    for (const [key, list] of Object.entries(partial)) {
      const [ref, set] = markStores[key];
      ref.current = list; // the next pointer move must not wait for a render
      set(list);
    }
  }

  /** On this screen, saved, and sent to everyone in the lesson. */
  function commitMarks(partial) {
    if (!partial || !Object.keys(partial).length) return;
    setLocalMarks(partial);
    scheduleSaveAnnotations(partial);
    scheduleBroadcastAnnotations(partial);
  }

  function setPointer(point) {
    if (isTeacher) {
      setTeacherPointerByPage((previous) => {
        if (!point && !previous[page]) return previous;
        const next = { ...previous };
        if (point) next[page] = point;
        else delete next[page];
        return next;
      });
    } else if (myUserId) {
      setLearnerPointersByPage((previous) => {
        const onThisPage = { ...previous[page] };
        if (point) onThisPage[myUserId] = point;
        else delete onThisPage[myUserId];
        return { ...previous, [page]: onThisPage };
      });
    }
    broadcastPointer(point);
  }

  // ── Writing ──────────────────────────────────────────────────
  function createText(point) {
    const box = createPrepTextBox(point, {
      color: toolColor(TOOL_TEXT, settings),
      fontSize: toolSize(TOOL_TEXT, settings),
      page,
    });
    pushHistory();
    pendingEditRef.current = { id: box.id };
    commitMarks({ textBoxes: [...textBoxesRef.current, box] });
    setActiveTextId(box.id);
    setTimeout(() => autoResizeTextarea(box.id), 0);
  }

  function createNote(point, size) {
    // The note hangs from the finger; its place is stored as its middle.
    const halfHeight = (0.055 * size.width) / size.height;
    const note = {
      id: markId("note"),
      x: clamp(point.x + 0.085, 0.09, 0.91),
      y: clamp(point.y + halfHeight, halfHeight, 1 - halfHeight),
      text: "",
      color: toolColor(TOOL_NOTE, settings),
      page,
    };
    pushHistory();
    commitMarks({ stickyNotes: [...stickyNotesRef.current, note] });
    setActiveNoteId(note.id);
    setTool(TOOL_SELECT); // one note at a time
  }

  function editMark({ type, id }, at) {
    pushHistory();
    if (type === "note") {
      setActiveNoteId(id);
      return;
    }
    const label = layerRef.current?.querySelector(`[data-mark="text:${CSS.escape(id)}"] .prep-text-box__label`);
    const length = String(textBoxesRef.current.find((box) => box.id === id)?.text || "").length;
    pendingEditRef.current = {
      id,
      offset: label && at ? getPrepTextClickOffset(label, at.x, at.y, length) : length,
      scrollTop: label?.scrollTop,
      scrollLeft: label?.scrollLeft,
    };
    setActiveTextId(id);
  }

  function endEditing() {
    if (blurDebounceRef.current) clearTimeout(blurDebounceRef.current);
    setActiveTextId(null);
    setActiveNoteId(null);
  }

  // Text left empty was never written: it goes, for everyone.
  const lastTextIdRef = useRef(null);
  useEffect(() => {
    const id = lastTextIdRef.current;
    lastTextIdRef.current = activeTextId;
    if (!id || id === activeTextId) return;
    const box = textBoxesRef.current.find((item) => item.id === id);
    if (box && !String(box.text || "").trim()) commitMarks(removeMarks(getMarks(), [{ type: "text", id }]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTextId]);

  function updateNoteText(id, text) {
    commitMarks({ stickyNotes: stickyNotesRef.current.map((note) => (note.id === id ? { ...note, text } : note)) });
  }

  function updateTextBoxText(id, text) {
    updatePrepTextBoxText(id, text, {
      setTextBoxes,
      autoFitTextBoxWidthIfNeeded,
      scheduleSaveAnnotations,
      scheduleBroadcastAnnotations,
      autoResizeTextarea,
    });
  }

  const input = useTrayInput({
    layerRef,
    tool,
    settings,
    page,
    canCover,
    disabled: readOnly,
    getState: getMarks,
    commit: commitMarks,
    setLocal: setLocalMarks,
    pushHistory,
    sendDrag: scheduleBroadcastAnnotations,
    onStrokeProgress: scheduleStrokeProgress,
    onStrokeFinished: (stroke) => {
      scheduleSaveAnnotations({ strokes: strokesRef.current });
      broadcastStrokeFinished(stroke);
    },
    setPointer,
    isEditing: () => Boolean(activeTextId || activeNoteId),
    endEditing,
    createText,
    createNote,
    editMark,
  });

  // ── Picked marks ─────────────────────────────────────────────
  const marks = { strokes, stickyNotes, textBoxes, masks, lines, boxes };
  const pickedMarks = input.selected
    .map(({ type, id }) => ({ type, id, item: marks[LISTS[type]].find((item) => item.id === id) }))
    .filter((mark) => mark.item);
  const onlyMark = pickedMarks.length === 1 ? pickedMarks[0] : null;
  const isCoverMark = (mark) => mark.type === "mask" || Boolean(mark.item.lifted);
  const writing = activeTextId
    ? textBoxes.find((box) => box.id === activeTextId)
    : activeNoteId && stickyNotes.find((note) => note.id === activeNoteId);
  const currentColor = writing
    ? writing.color
    : pickedMarks.length
      ? onlyMark?.item.tint || (onlyMark && !isCoverMark(onlyMark) ? onlyMark.item.color : null)
      : toolColor(tool, settings);
  const highlighting = writing
    ? false
    : pickedMarks.length
      ? pickedMarks.every((mark) => mark.item.tool === TOOL_HIGHLIGHTER)
      : tool === TOOL_HIGHLIGHTER;

  function pickTool(next) {
    if (typeof navigator !== "undefined") navigator.vibrate?.(5);
    endEditing();
    setPointer(null);
    // Pressing the tool in the hand puts it down.
    setTool(next === tool ? TOOL_SELECT : next);
    // A short phone, or any phone on its side, has room for the tools or the
    // lesson, not both.
    if (window.matchMedia("(max-height: 500px), (max-width: 640px) and (max-height: 720px)").matches) setFolded(true);
  }

  function pickColor(color) {
    input.closeRing();
    if (activeTextId) {
      const editor = textAreaRefs.current?.[activeTextId];
      const start = editor?.selectionStart ?? 0;
      const end = editor?.selectionEnd ?? 0;
      pushHistory();
      commitMarks({
        textBoxes: textBoxesRef.current.map((box) => {
          if (box.id !== activeTextId) return box;
          // Some words picked: only those. Otherwise all of it.
          return start !== end ? applyPrepTextColorRange(box, start, end, color) : { ...box, color, colorRuns: [] };
        }),
      });
      if (start === end) updateSettings("colors", TOOL_TEXT, color);
      return;
    }
    if (activeNoteId) {
      pushHistory();
      commitMarks(recolorMarks(getMarks(), [{ type: "note", id: activeNoteId }], color));
      updateSettings("colors", TOOL_NOTE, color);
      return;
    }
    if (pickedMarks.length) {
      pushHistory();
      commitMarks(recolorMarks(getMarks(), pickedMarks, color));
      return;
    }
    // A colour with nothing to colour is a pen in that colour.
    const target = toolColor(tool, settings) ? tool : TOOL_PEN;
    if (target !== tool) {
      setPointer(null);
      setTool(target);
    }
    updateSettings("colors", colorKey(target, settings.options), color);
  }

  function pickOption(forTool, id) {
    updateSettings("options", forTool, id);
    if (forTool !== TOOL_TEXT || !activeTextId) return;
    const fontSize = toolSize(TOOL_TEXT, { options: { [TOOL_TEXT]: id } });
    pushHistory();
    commitMarks({
      textBoxes: textBoxesRef.current.map((box) => (box.id === activeTextId
        ? autoFitTextBoxWidthIfNeeded({ ...box, fontSize }, box.text)
        : box)),
    });
  }

  function deleteSelectedItems() {
    if (!pickedMarks.length) return;
    pushHistory();
    commitMarks(removeMarks(getMarks(), pickedMarks));
    input.setSelected([]);
  }

  function changeCovers(partial) {
    if (!partial) return;
    pushHistory();
    commitMarks(partial);
  }

  function getPickedBounds() {
    const size = input.getSize();
    if (!size) return null;
    const edges = pickedMarks.map((mark) => markBounds(mark, size, input.measure));
    return edges.length ? {
      left: Math.min(...edges.map((edge) => edge.left)),
      right: Math.max(...edges.map((edge) => edge.right)),
      top: Math.min(...edges.map((edge) => edge.top)),
      bottom: Math.max(...edges.map((edge) => edge.bottom)),
    } : null;
  }

  const markBar = !readOnly && pickedMarks.length && !writing && !input.ring ? {
    getBounds: getPickedBounds,
    showColors: pickedMarks.some((mark) => !isCoverMark(mark)),
    current: currentColor,
    highlighting,
    cover: onlyMark && isCoverMark(onlyMark) ? (onlyMark.type === "mask" ? "down" : "lifted") : null,
    canEdit: onlyMark?.type === "text" || onlyMark?.type === "note",
    onColor: pickColor,
    onCover: () => {
      changeCovers(toggleCover(getMarks(), onlyMark.id));
      input.setSelected([]);
    },
    onEdit: () => {
      input.setSelected([]);
      editMark(onlyMark);
    },
    onRemove: deleteSelectedItems,
  } : null;

  const covers = masks.some((mask) => onPage(mask, page))
    ? "down"
    : boxes.some((box) => box.lifted && onPage(box, page)) ? "lifted" : null;

  // ── One line saying what the hand holds, shown for a moment ──
  const hintKey = readOnly ? "" : writing ? "writing" : pickedMarks.length ? "picked" : `${tool}|${toolColor(tool, settings) || ""}`;
  const lastHintRef = useRef(null);
  useEffect(() => {
    const first = lastHintRef.current === null;
    lastHintRef.current = hintKey;
    if (first || !hintKey) return undefined;
    const held = TRAY_TOOLS.find((item) => item.id === tool);
    const color = TRAY_COLORS.find((item) => item.value === toolColor(tool, settings));
    const mouse = window.matchMedia("(pointer: fine)").matches;
    setHint(hintKey === "writing" || hintKey === "picked"
      ? <><b>{ct(`cr_tray_${hintKey}`)}</b> {ct(`cr_tray_${hintKey}_hint`)}</>
      : (
        <>
          <b>{ct(`cr_tray_tool_${held.name}`)}{color ? ` · ${ct(`cr_tray_color_${color.key}`)}` : ""}</b>{" "}
          {ct(`cr_tray_hint_${held.name}`)}
          {color ? ` ${ct(mouse ? "cr_tray_hint_right_click" : "cr_tray_hint_hold")}` : ""}
        </>
      ));
    const timer = setTimeout(() => setHint(""), 2800);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hintKey]);

  // ── Keyboard ─────────────────────────────────────────────────
  keysRef.current = (event) => {
    const typing = event.target?.closest?.("input, textarea, select, [contenteditable='true']");
    if (event.key === "Escape") {
      if (writing) endEditing();
      else if (typing) return;
      else if (input.ring || input.selected.length) {
        input.closeRing();
        input.setSelected([]);
      } else if (tool !== TOOL_SELECT) pickTool(TOOL_SELECT);
      return;
    }
    if (typing) return;
    const key = event.key.toLowerCase();
    if (event.metaKey || event.ctrlKey) {
      if (key !== "z" && key !== "y") return;
      event.preventDefault();
      if (key === "y" || event.shiftKey) redo();
      else undo();
      return;
    }
    if (event.altKey) return;
    if ((key === "delete" || key === "backspace") && pickedMarks.length) {
      event.preventDefault();
      deleteSelectedItems();
      return;
    }
    const byKey = TRAY_TOOLS.find((item) => item.shortcut.toLowerCase() === key);
    if (byKey && (canCover || byKey.id !== TOOL_MASK)) {
      event.preventDefault();
      pickTool(byKey.id);
      return;
    }
    const color = /^[1-9]$/.test(key) ? TRAY_COLORS[Number(key) - 1] : null;
    if (color && (!highlighting || (color.key !== "black" && color.key !== "white"))) {
      event.preventDefault();
      pickColor(color.value);
    }
  };

  // ── Text size and width handles ──────────────────────────────
  function startFontSizeResize(e, box) {
    startPrepFontSizeResize(e, box, { containerRef, canvasRef, setWidthResizeState, setTextBoxes, setResizeState, annotationScale });
  }

  function startWidthResize(e, box, direction) {
    startPrepWidthResize(e, box, direction, { containerRef, canvasRef, setWidthResizeState, setTextBoxes, annotationScale });
  }

  useEffect(() => {
    if (!resizeState && !widthResizeState) return undefined;
    const shared = { setTextBoxes, scheduleSaveAnnotations, scheduleBroadcastAnnotations, autoResizeTextarea };
    const onMove = (event) => {
      event.preventDefault();
      if (resizeState) handlePrepFontSizeResize(event, { resizeState, ...shared });
      else handlePrepWidthResize(event, { widthResizeState, ...shared });
    };
    const onUp = () => {
      const done = { saveAnnotations, broadcastAnnotations };
      if (resizeState) stopPrepFontSizeResize({ resizeState, setResizeState, ...done });
      else stopPrepWidthResize({ widthResizeState, setWidthResizeState, ...done });
    };
    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.cursor = resizeState ? "nwse-resize" : "ew-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resizeState, widthResizeState]);

  // ── Clear the page, after asking ─────────────────────────────
  function confirmClearAll() {
    setShowClearConfirm(false);
    pushHistory();
    endEditing();
    input.setSelected([]);
    commitMarks(clearPage(getMarks(), page, { covers: canCover }));
    setPointer(null);
  }

  // ── Two fingers zoom and move the page ───────────────────────
  function handleTouchStartGesture(e) {
    if (e.touches.length !== 2) return;
    input.cancelAction();
    handlePrepTouchStartGesture(e, { gestureRef, viewport });
    if (isPdf) {
      gestureRef.current.pdfZoom = pdfNavApiRef.current?.zoom || 1;
      gestureRef.current.pdfScrollX = pdfScrollRef.current?.scrollLeft || 0;
      gestureRef.current.pdfScrollY = pdfScrollRef.current?.scrollTop || 0;
    }
  }

  function handleGestureMove(e) {
    if (!gestureRef.current.active || e.touches.length !== 2) return;
    if (!isPdf) {
      handlePrepGestureMove(e, { gestureRef, setViewport });
      return;
    }
    const [a, b] = e.touches;
    const g = gestureRef.current;
    const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    pdfNavApiRef.current?.setZoomPercent?.((100 * g.pdfZoom * distance) / (g.startDist || 1));
    if (pdfScrollRef.current) {
      pdfScrollRef.current.scrollLeft = g.pdfScrollX - ((a.clientX + b.clientX) / 2 - g.startX);
      pdfScrollRef.current.scrollTop = g.pdfScrollY - ((a.clientY + b.clientY) / 2 - g.startY);
    }
  }

  // ─────────────────────────────────────────────────────────────
  // Render overlay
  // ─────────────────────────────────────────────────────────────
  function renderAnnotationsOverlay() {
    return (
      <PrepAnnotationsOverlay
        ctx={{
          layerRef,
          canvasRef,
          measureSpanRef,
          isPdf,
          page,
          size: pageSize,
          tool,
          color: toolColor(tool, settings),
          shape: settings.options[TOOL_SHAPE],
          darkPage,
          readOnly,
          canCover,
          marks,
          input,
          bar: markBar,
          onTouch: {
            onTouchStart: handleTouchStartGesture,
            onTouchMove: handleGestureMove,
            onTouchEnd: (e) => {
              if (e.touches.length < 2) gestureRef.current.active = false;
            },
          },
          onRingColor: pickColor,
          ringColor: currentColor || toolColor(TOOL_PEN, settings),
          highlighting,
          activeTextId,
          activeNoteId,
          pendingEdit: pendingEditRef,
          resizeState,
          widthResizeState,
          annotationScale,
          blurDebounceRef,
          startWidthResize,
          startFontSizeResize,
          textAreaRefs,
          updateTextBoxText,
          handleTextBoxBlur,
          autoResizeTextarea,
          textPlaceholder: t(dict, "resources_prep_text_placeholder"),
          updateNoteText,
          notePlaceholder: t(dict, "resources_prep_note_placeholder"),
          teacherPointerByPage,
          learnerPointersByPage,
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
  // RENDER
  // ─────────────────────────────────────────────────────────────
  const zoomed = viewport.scale !== 1 || viewport.x !== 0 || viewport.y !== 0;
  const tray = readOnly ? null : (
    <PencilTray
      tool={tool}
      settings={settings}
      currentColor={currentColor}
      highlighting={highlighting}
      canCover={canCover}
      covers={covers}
      folded={folded}
      hint={hint}
      offline={Boolean(classroomChannel) && !channelReady}
      onTool={pickTool}
      onColor={pickColor}
      onOption={pickOption}
      onToggleCovers={() => changeCovers(toggleAllCovers(getMarks(), page))}
      onFold={() => setFolded((value) => !value)}
      onUndo={undo}
      onRedo={redo}
      canUndo={historyStack.length > 0}
      canRedo={redoStack.length > 0}
      onClear={() => setShowClearConfirm(true)}
      onSave={handleExport}
      saveLabels={{
        save: ct("cr_tray_save_page"),
        png: t(dict, "resources_export_png"),
        pdf: t(dict, "resources_export_pdf"),
      }}
      onResetZoom={zoomed ? () => setViewport({ x: 0, y: 0, scale: 1 }) : null}
    >
      {hasAudio && (
        <PrepAudioControls
          hasAudio={hasAudio}
          audioTracks={audioTracks}
          safeTrackIndex={safeTrackIndex}
          setCurrentTrackIndex={setCurrentTrackIndex}
          setIsAudioPlaying={setIsAudioPlaying}
          audioRef={audioRef}
          isTeacher={isTeacher}
          canControlAudio={!lockNavigation}
          channelReady={channelReady}
          sendOnChannel={sendOnChannel}
          sendAudioState={sendAudioState}
          isAudioPlaying={isAudioPlaying}
          needsAudioUnlock={needsAudioUnlock}
          setNeedsAudioUnlock={setNeedsAudioUnlock}
          currentTrackUrl={currentTrack ? currentTrack.url : null}
        />
      )}
    </PencilTray>
  );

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
              {!readOnly && !hideSidebar && (
                <div className="prep-annotate-toolbar">
                  <button
                    type="button"
                    className={`prep-annotate-toolbar__btn prep-annotate-toolbar__btn--sidebar${sidebarCollapsed ? " is-collapsed" : ""}`}
                    onClick={() => setSidebarCollapsed((v) => !v)}
                  >
                    {sidebarCollapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
                    <span>{t(dict, sidebarCollapsed ? "resources_toolbar_sidebar_show" : "resources_toolbar_sidebar_hide")}</span>
                  </button>
                </div>
              )}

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
                  belowPage={isPdf ? tray : null}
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
              {!isPdf && tray}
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
        onCancel={() => setShowClearConfirm(false)}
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

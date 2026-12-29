// app/classroom/[sessionId]/ClassroomShell.jsx
"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import PrepVideoCall from "@/app/resources/prep/PrepVideoCall";
import ClassroomResourceWorkspace from "./ClassroomResourceWorkspace";
import PrepShell from "@/app/resources/prep/PrepShell";
import ClassroomChat from "./ClassroomChat";
import { formatNumber, getIntlLocale } from "@/utils/locale";
import MobileClassroomLayout from "./MobileClassroomLayout";
import ClassroomHeaderBar from "./ClassroomHeaderBar";
import ClassroomControlBar from "./ClassroomControlBar";
import ClassroomResourcePickerModal from "./ClassroomResourcePickerModal";
import ClassroomParticipantsModal from "./ClassroomParticipantsModal";
import ClassroomLeaveConfirmModal from "./ClassroomLeaveConfirmModal";
import ClassroomSessionEndedNotice from "./ClassroomSessionEndedNotice";
import ClassroomConnectionBanner from "./ClassroomConnectionBanner";
import {
  ClassroomBackupBanner,
  ClassroomBackupDialog,
  ClassroomBackupOffer,
  ClassroomMeetPanel,
  LEARNER_TROUBLE_MS,
  TEACHER_TROUBLE_MS,
  isCallRunning,
  useCallTrouble,
  useClassroomBackupMeeting,
} from "./ClassroomBackupMeeting";
import ClassroomTimeWarning from "./ClassroomTimeWarning";
import ClassroomWaitingRoom from "./ClassroomWaitingRoom";
import ClassroomLobbyPanel from "./ClassroomLobbyPanel";
import ClassroomLateJoinBanner from "./ClassroomLateJoinBanner";
import { useClassroomLobby } from "./useClassroomLobby";
import { ClassroomRaiseHandOverlay, useClassroomRaiseHand } from "./ClassroomRaiseHand";
import {
  ClassroomCaptionsOverlay,
  useClassroomCaptions,
} from "./ClassroomCaptions";
import {
  ClassroomScreenShareConfirmModal,
  useClassroomScreenShare,
} from "./ClassroomScreenShare";
import {
  buildResourceIndex,
  SHARE_UNDO_MS,
  buildReviewResourceSnapshot,
  getViewerInfo,
} from "./classroomHelpers";
import useAuth from "@/hooks/useAuth";
import useBackupMove from "@/components/backup/useBackupMove";
import { onMeetOpened } from "@/lib/backupAlert.mjs";
import { formatCompactDuration, getSessionTiming, useSessionTiming } from "./classroomTime";
import { useClassroomChannel } from "@/app/resources/prep/useClassroomChannel";
import { getDictionary, t } from "@/app/i18n";
import usePeerCallCheck from "./usePeerCallCheck";
import useClassroomVideoModeration from "./useClassroomVideoModeration";
import api from "@/lib/api";
import { MessageCircle, MessageSquare, BookOpenText, Target, BookOpen, ChevronRight, X } from "lucide-react";
import { classroomText, useClassroomText } from "./classroomText";
import ClassroomScreenStage from "./ClassroomScreenStage";
import ClassroomReadyCheck from "./ClassroomReadyCheck";
import ClassroomDeviceGuide from "./ClassroomDeviceGuide";
import {
  currentEnvironment,
  PERMISSION_CAUSES,
  probeMedia,
  watchPermission,
} from "@/lib/mediaAccess.mjs";

// Passed the ready check with camera and microphone working, in this tab:
// a reload during the lesson goes straight back in.
const readyPassedKey = (sessionId) => `speexify_classroom_ready_${sessionId}`;
function readReadyPassed(sessionId) {
  try {
    return window.sessionStorage.getItem(readyPassedKey(sessionId)) === "1";
  } catch {
    return false;
  }
}
function markReadyPassed(sessionId) {
  try {
    window.sessionStorage.setItem(readyPassedKey(sessionId), "1");
  } catch {
    // Private browsing: the ready check simply shows again after a reload.
  }
}

/* -----------------------------------------------------------
   Utility: Safely generate a display name
----------------------------------------------------------- */
function buildDisplayName(source) {
  if (!source) return "";
  if (typeof source === "string") return source;
  if (source.fullName) return source.fullName;
  if (source.name) return source.name;
  if (source.displayName) return source.displayName;

  const first = source.firstName || source.givenName || source.first_name || "";
  const last = source.lastName || source.familyName || source.last_name || "";

  return [first, last].filter(Boolean).join(" ") || "";
}

function getParticipantId(source) {
  return source?._id || source?.id || source?.userId || null;
}

/* -----------------------------------------------------------
   Utility: Extract teacher & learner details from session
   UPDATED: Handle GROUP sessions with multiple learners
----------------------------------------------------------- */
function getParticipantsFromSession(session) {
  const s = session || {};

  const teacherObj =
    s.teacherUser ||
    s.teacher ||
    s.tutor ||
    s.teacherProfile ||
    s.teacherAccount ||
    null;

  const teacherName =
    s.teacherName ||
    s.teacherDisplayName ||
    buildDisplayName(teacherObj) ||
    "Teacher";

  const isGroup = s.type === "GROUP";
  const isTraining = s.type === "TRAINING";
  const learners = s.learners || [];

  const learnerObj =
    (isTraining ? s.trainingAdmin : null) ||
    s.learnerUser ||
    s.learner ||
    s.student ||
    s.learnerProfile ||
    s.user ||
    (learners.length > 0 ? learners[0] : null);

  const learnerName =
    s.learnerName ||
    s.learnerDisplayName ||
    buildDisplayName(learnerObj) ||
    (isTraining ? "Admin trainer" : "Learner");

  const learnerSources = (learners.length > 0 ? learners : learnerObj ? [learnerObj] : [])
    .filter((person) => !isTraining || String(getParticipantId(person)) !== String(getParticipantId(teacherObj) || s.teacherId));
  const allLearnerNames = learnerSources.map(
    (l) => buildDisplayName(l) || l.email?.split("@")[0] || "Learner"
  );
  const chatParticipants = [
    {
      id: getParticipantId(teacherObj) || s.teacherId || s.teacherUserId || null,
      name: teacherName,
      role: "teacher",
    },
    ...learnerSources.map((learner) => ({
      id: getParticipantId(learner),
      name: buildDisplayName(learner) || learner.email?.split("@")[0] || "Learner",
      role: "learner",
    })),
  ].filter((participant) => participant.id != null);

  return {
    teacherName,
    learnerName,
    isGroup,
    isTraining,
    learners,
    allLearnerNames,
    chatParticipants,
    participantCount:
      s.participantCount || learners.length || (learnerObj ? 1 : 0),
    capacity: s.capacity,
  };
}

/* -----------------------------------------------------------
   Focus Modes
----------------------------------------------------------- */
const FOCUS_MODES = {
  BALANCED: "balanced",
  VIDEO: "video",
  CONTENT: "content",
};

// The video panel's share of the width, measured from its own side: in a
// right-to-left page (Arabic) the video sits on the right.
function isRightToLeft(element) {
  return typeof window !== "undefined" && Boolean(element) && window.getComputedStyle(element).direction === "rtl";
}

function splitFromPointer(rect, clientX, rtl) {
  return ((rtl ? rect.right - clientX : clientX - rect.left) / rect.width) * 100;
}

const FOCUS_MODE_LABEL_KEYS = {
  [FOCUS_MODES.VIDEO]: "cr_focus_video",
  [FOCUS_MODES.BALANCED]: "cr_focus_balanced",
  [FOCUS_MODES.CONTENT]: "cr_focus_content",
};

const focusModeIcon = {
  [FOCUS_MODES.VIDEO]: <MessageCircle size={20} />,
  [FOCUS_MODES.BALANCED]: <BookOpenText size={20} />,
  [FOCUS_MODES.CONTENT]: <Target size={20} />,
};

const FOCUS_MODE_ORDER = [
  FOCUS_MODES.VIDEO,
  FOCUS_MODES.BALANCED,
  FOCUS_MODES.CONTENT,
];
const CLASSROOM_FOCUS_MODES = new Set(Object.values(FOCUS_MODES));

const MIN_SPLIT_PERCENT = 12;
const MAX_SPLIT_PERCENT = 88;
// Dragged past this point, the call's panel closes completely.
const CLOSE_SPLIT_PERCENT = 6;
const DRAG_SLOP_PX = 4;
// While someone is sharing their screen, the resource viewer on the right
// is hidden entirely and the Jitsi stage view fills the full classroom
// width — same as Zoom / Teams when content is being shared.
const PAGE_RECORDING_UNSUPPORTED_KEY = "cr_rec_unsupported";
const PAGE_RECORDING_MIME_TYPES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm;codecs=h264,opus",
  "video/webm",
];

function getBrowserBrands() {
  if (typeof navigator === "undefined") return [];
  return Array.isArray(navigator.userAgentData?.brands)
    ? navigator.userAgentData.brands.map((brand) => brand.brand || "")
    : [];
}

function getPageRecordingSupport() {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return { supported: false, reason: "unknown" };
  }

  const ua = navigator.userAgent || "";
  const brands = getBrowserBrands();
  const hasBrand = (pattern) => brands.some((brand) => pattern.test(brand));
  const isEdge = /\bEdg\//.test(ua) || hasBrand(/Microsoft Edge/i);
  const isFirefox = /Firefox|FxiOS/i.test(ua) || hasBrand(/Firefox/i);
  const isSafari =
    /Safari/i.test(ua) &&
    !/Chrome|CriOS|Chromium|Edg|OPR|Opera|Firefox|FxiOS|Android/i.test(ua);
  const isChrome =
    !isEdge &&
    !isFirefox &&
    !isSafari &&
    (/Chrome|CriOS|Chromium/i.test(ua) || hasBrand(/Google Chrome|Chromium/i));
  const hasRecordingApis =
    typeof navigator.mediaDevices?.getDisplayMedia === "function" &&
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    typeof window.MediaRecorder === "function";

  if (!hasRecordingApis) {
    return { supported: false, reason: "missing-api" };
  }

  if (isSafari) return { supported: false, reason: "safari" };
  if (isFirefox) return { supported: false, reason: "firefox" };
  if (!isChrome && !isEdge) return { supported: false, reason: "browser" };

  return { supported: true, reason: isEdge ? "edge" : "chrome" };
}

function pickSupportedPageRecordingMime() {
  if (typeof window === "undefined" || typeof window.MediaRecorder !== "function") {
    return null;
  }

  return (
    PAGE_RECORDING_MIME_TYPES.find((type) =>
      window.MediaRecorder.isTypeSupported(type)
    ) || null
  );
}

function clampSplitPercent(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.min(MAX_SPLIT_PERCENT, Math.max(MIN_SPLIT_PERCENT, num));
}

function clampScrollNorm(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.min(1, Math.max(0, num));
}

function getContentScrollForResource(contentScroll, resourceId) {
  if (!resourceId || !contentScroll || typeof contentScroll !== "object") {
    return null;
  }

  if (contentScroll.resourceId !== resourceId) return null;

  const scrollNorm = clampScrollNorm(contentScroll.scrollNorm);
  return scrollNorm === null ? null : { scrollNorm };
}

function getFocusModeSplitPercentage(mode) {
  switch (mode) {
    case FOCUS_MODES.VIDEO:
      return 55;
    case FOCUS_MODES.CONTENT:
      return 28;
    case FOCUS_MODES.BALANCED:
    default:
      return 38;
  }
}

const MAX_STATE_SAVE_RETRIES = 6;

function mergeClassroomStatePatch(current, patch) {
  return {
    ...(current || {}),
    ...(patch || {}),
    layout: patch?.layout
      ? { ...(current?.layout || {}), ...patch.layout }
      : current?.layout,
    contentScroll: patch?.contentScroll || current?.contentScroll,
    pdfScroll: patch?.pdfScroll || current?.pdfScroll,
    audio: patch?.audio || current?.audio,
    moderation: patch?.moderation
      ? { ...(current?.moderation || {}), ...patch.moderation }
      : current?.moderation,
  };
}

function formatSessionEndLabel(endMs, locale = "en") {
  if (!endMs) return "";

  const time = new Date(endMs).toLocaleTimeString(getIntlLocale(locale), {
    hour: "2-digit",
    minute: "2-digit",
  });

  return classroomText(locale, "cr_scheduled_end", { time });
}

/* -----------------------------------------------------------
   MAIN COMPONENT
----------------------------------------------------------- */
function ClassroomTimeWarningClock({ startedAt, endAt, locale }) {
  const timing = useSessionTiming({ startedAt, endAt, locale });
  return (
    <ClassroomTimeWarning
      warningLevel={timing.warningLevel}
      remainingLabel={timing.remainingLabel}
    />
  );
}

// The leave dialog's summary includes a live clock; it only ticks while the
// dialog is open.
function ClassroomLeaveConfirm({
  show,
  startedAt,
  endAt,
  locale,
  participantLabel,
  resourceLabel,
  ...modalProps
}) {
  const timing = useSessionTiming({ startedAt, endAt, locale, enabled: show });
  const summary = useMemo(() => {
    const nowMs = Date.now();
    const overBySeconds =
      timing.endMs && nowMs > timing.endMs
        ? Math.floor((nowMs - timing.endMs) / 1000)
        : 0;

    let statusLabel = classroomText(locale, "cr_status_no_end");
    if (timing.endMs) {
      statusLabel = timing.hasEnded
        ? overBySeconds > 0
          ? classroomText(locale, "cr_status_over_by", { time: formatCompactDuration(overBySeconds, locale) })
          : classroomText(locale, "cr_status_time_up")
        : classroomText(locale, "cr_status_ends_in", { time: timing.remainingLabel });
    }

    return {
      statusLabel,
      hasEnded: Boolean(timing.endMs && timing.hasEnded),
      elapsedLabel: timing.elapsedLabel,
      scheduledLabel: timing.scheduledLabel || classroomText(locale, "cr_open_ended"),
      participantLabel,
      resourceLabel,
      endLabel: formatSessionEndLabel(timing.endMs, locale),
    };
  }, [timing, locale, participantLabel, resourceLabel]);

  return <ClassroomLeaveConfirmModal show={show} summary={summary} {...modalProps} />;
}

export default function ClassroomShell({
  session,
  sessionId,
  tracks,
  locale = "en",
  prefix = "",
}) {
  const { user: authUser } = useAuth();
  const ct = useClassroomText();
  const focusModeLabel = useMemo(
    () => Object.fromEntries(Object.entries(FOCUS_MODE_LABEL_KEYS).map(([mode, key]) => [mode, ct(key)])),
    [ct]
  );
  const {
    teacherName,
    learnerName,
    isGroup,
    isTraining,
    learners,
    allLearnerNames,
    chatParticipants,
    participantCount,
    capacity,
  } = useMemo(() => getParticipantsFromSession(session), [session]);

  const isTeacher =
    session?.isTeacher === true ||
    session?.role === "teacher" ||
    session?.userType === "teacher" ||
    (session?.currentUser && session.currentUser.role === "teacher") ||
    (isTraining && session?.isAdmin === true);

  // Group sessions contain every learner, so the first learner in the API
  // response is not necessarily the person viewing this classroom. Resolve
  // the local identity from the authenticated account for all participant
  // labels, chat messages, lobby events, video, and private annotations.
  const authUserId = authUser?._id || authUser?.id || null;
  const showUnpaidTraining =
    authUser?.role === "teacher" ||
    (authUser?.role === "admin" && !authUser?._impersonating);
  const sessionUserId = session?.currentUser?._id || session?.currentUser?.id || null;
  const localUserId = authUserId || sessionUserId || null;
  const currentLearner = learners.find((learner) => {
    const learnerId = learner?._id || learner?.id || learner?.userId || null;
    return localUserId != null && learnerId != null && String(learnerId) === String(localUserId);
  });
  const currentLearnerName =
    buildDisplayName(currentLearner) ||
    (localUserId != null && !isTeacher ? buildDisplayName(authUser) : "") ||
    (isGroup ? "Learner" : learnerName);
  const userName = isTraining && session?.isAdmin === true
    ? buildDisplayName(authUser) || "Admin trainer"
    : isTeacher ? teacherName : currentLearnerName;
  const sessionStartedAt = session?.startedAt || session?.startAt;

  /* -----------------------------------------------------------
     Resources
  ----------------------------------------------------------- */
  const { resourcesById: libraryResourcesById } = useMemo(
    () => buildResourceIndex(tracks || []),
    [tracks]
  );
  const [uploadedMaterials, setUploadedMaterials] = useState([]);
  const [maxPdfBytes, setMaxPdfBytes] = useState(25 * 1024 * 1024);
  const resourcesById = useMemo(() => {
    const uploadedById = Object.fromEntries(
      uploadedMaterials.map((material) => [material._id, material])
    );
    return { ...libraryResourcesById, ...uploadedById };
  }, [libraryResourcesById, uploadedMaterials]);

  const [selectedResourceId, setSelectedResourceId] = useState(() => {
    if (typeof window === "undefined") return null;
    try {
      const key = `classroom_resource_${sessionId}`;
      const saved = sessionStorage.getItem(key);
      return saved || null;
    } catch {
      return null;
    }
  });
  const [openResourceIds, setOpenResourceIds] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(`classroom_tabs_${sessionId}`));
      return Array.isArray(saved) ? [...new Set(saved.filter((id) => typeof id === "string"))] : [];
    } catch { return []; }
  });
  const openResourceIdsRef = useRef(openResourceIds);
  const resourceSelectionVersionRef = useRef(0);
  const didInitializeResourceRef = useRef(false);
  const hasSavedTabsRef = useRef(false);
  useEffect(() => {
    try { hasSavedTabsRef.current = sessionStorage.getItem(`classroom_tabs_${sessionId}`) !== null; } catch { }
  }, [sessionId]);
  const updateOpenResources = useCallback((ids) => {
    const next = [...new Set(ids.filter((id) => typeof id === "string" && id))];
    openResourceIdsRef.current = next;
    setOpenResourceIds(next);
    try { sessionStorage.setItem(`classroom_tabs_${sessionId}`, JSON.stringify(next)); } catch { }
  }, [sessionId]);
  useEffect(() => {
    if (selectedResourceId && !openResourceIdsRef.current.includes(selectedResourceId)) {
      updateOpenResources([...openResourceIdsRef.current, selectedResourceId]);
    }
  }, [selectedResourceId, updateOpenResources]);

  /* -----------------------------------------------------------
     Focus Mode & Layout State
  ----------------------------------------------------------- */
  const [focusMode, setFocusMode] = useState(FOCUS_MODES.BALANCED);
  const [customSplit, setCustomSplit] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef(null);
  const videoHostRef = useRef(null);
  const [videoHost, setVideoHost] = useState(null);
  const customSplitRef = useRef(customSplit);
  const pendingSplitRef = useRef(customSplit);
  const splitDragRafRef = useRef(null);
  const activePointerIdRef = useRef(null);
  const dragStartSplitRef = useRef(null);   // panel width when drag began
  const dividerRef = useRef(null);           // divider element for transform preview
  // The call's panel can be closed completely. That stays on this screen: it
  // is never sent to the learner, who would lose the way into the call. The
  // width from before is kept, so opening it again brings back the same size.
  const [panelClosed, setPanelClosed] = useState(false);
  const pendingClosedRef = useRef(false);
  const dragStartXRef = useRef(null);
  const dragMovedRef = useRef(false);
  const selectedResourceIdRef = useRef(selectedResourceId);

  // ✅ Layout sync throttling (teacher -> learners)
  const lastLayoutSentAtRef = useRef(0);
  const layoutRafPendingRef = useRef(false);

  // ✅ Content scroll sync (teacher -> learners)
  const contentScrollRef = useRef(null);
  const lastContentScrollSentAtRef = useRef(0);
  const contentScrollRafPendingRef = useRef(false);

  // Chat defaults to closed. Incoming messages get a compact unread count and
  // a brief attention cue; opening chat clears the indicator on every layout.
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);

  // Portrait phones retain navigation tabs; the underlying call stays mounted.
  const [isMobile, setIsMobile] = useState(false);
  const [isCompactLandscape, setIsCompactLandscape] = useState(false);
  const [isStackedTablet, setIsStackedTablet] = useState(false);
  // They open on the lesson: people struggled to find it behind the video, and
  // the call stays in view above it.
  const [mobileActiveTab, setMobileActiveTab] = useState('content');
  useEffect(() => {
    // Phones in portrait get tabs; tablets in portrait keep the full classroom
    // with the video stacked above the lesson.
    const query = window.matchMedia('(max-width: 699px) and (orientation: portrait)');
    const compact = window.matchMedia('(max-width: 1366px) and (max-height: 600px) and (orientation: landscape) and (pointer: coarse)');
    const stacked = window.matchMedia('(min-width: 700px) and (max-width: 900px) and (orientation: portrait)');
    const update = () => {
      setIsMobile(query.matches);
      setIsCompactLandscape(compact.matches);
      setIsStackedTablet(stacked.matches);
    };
    update();
    const queries = [query, compact, stacked];
    queries.forEach((mq) => mq.addEventListener('change', update));
    return () => queries.forEach((mq) => mq.removeEventListener('change', update));
  }, []);

  // Attach the portal host once. Reparenting a live iframe reloads the call.
  useEffect(() => {
    if (!videoHostRef.current) {
      videoHostRef.current = document.createElement('div');
      videoHostRef.current.className = 'cr-video-host';
    }
    setVideoHost(videoHostRef.current);
  }, []);

  // The target does not exist while the learner is waiting for admission.
  // Attach when that element actually mounts, including after admission or
  // a lobby retry. A host-only effect never reruns for those transitions.
  const attachVideoHost = useCallback((target) => {
    if (videoHost && target && videoHost.parentNode !== target) target.appendChild(videoHost);
  }, [videoHost]);

  // ✅ Teacher: control whether learners follow (global for all learners)
  const [teacherAllowsFollowing, setTeacherAllowsFollowing] = useState(true);

  // ✅ Learner: follow teacher layout toggle (controlled by teacher override)
  const followLayoutStorageKey = `classroom_follow_layout_${sessionId}`;
  const [learnerWantsToFollow, setLearnerWantsToFollow] = useState(() => {
    if (typeof window === "undefined") return true;
    if (session?.isTeacher === true) return true;

    try {
      const raw = window.localStorage.getItem(followLayoutStorageKey);
      if (raw === "0") return false;
      if (raw === "1") return true;
    } catch (_) { }
    return true; // default: follow
  });

  // ✅ Actual follow state: teacher can override learner preference
  const followTeacherLayout = isTeacher
    ? true
    : teacherAllowsFollowing && learnerWantsToFollow;

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isTeacher) return; // Teachers don't persist this
    try {
      window.localStorage.setItem(
        followLayoutStorageKey,
        learnerWantsToFollow ? "1" : "0"
      );
    } catch (_) { }
  }, [followLayoutStorageKey, learnerWantsToFollow, isTeacher]);

  const handleTeacherAllowsFollowingChange = useCallback(
    (nextValue) => {
      if (!isTeacher) return;
      setTeacherAllowsFollowing(Boolean(nextValue));
    },
    [isTeacher]
  );

  const handleLearnerWantsToFollowChange = useCallback(
    (nextValue) => {
      if (isTeacher) return;
      setLearnerWantsToFollow(Boolean(nextValue));
    },
    [isTeacher]
  );

  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [showParticipantList, setShowParticipantList] = useState(false);
  const exportFnRef = useRef(null);
  const handleExportReady = useCallback((fn) => {
    exportFnRef.current = fn;
  }, []);
  const [isClassroomLocked, setIsClassroomLocked] = useState(() =>
    Boolean(session?.classroomState?.moderation?.locked)
  );
  const [moderationNotice, setModerationNotice] = useState("");
  const [localAudioMuted, setLocalAudioMuted] = useState(true);
  const [videoModeration, setVideoModeration] = useState({
    ready: false,
    participants: [],
    localParticipantId: null,
    actions: null,
  });
  const [liveVideoParticipantCount, setLiveVideoParticipantCount] = useState(
    () => Math.max(1, Number(participantCount) || 1)
  );
  const [videoConnectionState, setVideoConnectionState] = useState("connecting");
  // Why the microphone / camera can't be used, or null (see lib/mediaAccess.mjs).
  const [deviceProblems, setDeviceProblems] = useState({ audio: null, video: null });

  const handleVideoParticipantCountChange = useCallback((count) => {
    const nextCount = Math.max(0, Number(count) || 0);
    setLiveVideoParticipantCount(nextCount);
  }, []);

  /* -----------------------------------------------------------
     Realtime sync (classroom channel) - MUST be before resize handlers
     which use ready and send
  ----------------------------------------------------------- */
  const classroomChannel = useClassroomChannel(String(sessionId));
  const ready = classroomChannel?.ready ?? false;
  const send = classroomChannel?.send ?? (() => { });
  const subscribe = classroomChannel?.subscribe ?? (() => () => { });

  /* -----------------------------------------------------------
     Plan B: the lesson moved to the teacher's Google Meet link
  ----------------------------------------------------------- */
  const backupMeeting = useClassroomBackupMeeting({ sessionId, isTeacher, subscribe, send, session });
  const refreshBackup = backupMeeting.refresh;
  const [isBackupDialogOpen, setIsBackupDialogOpen] = useState(false);
  const [callOpenElsewhere, setCallOpenElsewhere] = useState(false);
  const handleVideoConnectionState = useCallback((state, { elsewhere = false } = {}) => {
    setVideoConnectionState(state);
    setCallOpenElsewhere(elsewhere);
  }, []);

  /* -----------------------------------------------------------
     Raise Hand
  ----------------------------------------------------------- */
  const { raisedHands, isHandRaised, toggleHand, lowerHand } = useClassroomRaiseHand(
    classroomChannel,
    userName,
    { isTeacher, userId: localUserId }
  );

  /* -----------------------------------------------------------
     Lobby / Waiting Room (group sessions)
  ----------------------------------------------------------- */
  const lobby = useClassroomLobby({
    sessionId,
    isTeacher,
    classroomChannel,
    userName,
    userId: localUserId,
  });

  // A waiting learner's live-sync socket stops retrying once the server says
  // admission is required; reconnect as soon as they are admitted.
  const channelStatus = classroomChannel?.status;
  const retryChannel = classroomChannel?.retryNow;
  const lastAdmissionRetryRef = useRef(0);
  useEffect(() => {
    if (!lobby.isAdmitted || channelStatus !== "awaiting_admission") return undefined;
    // Never faster than every 5 s, in case the socket and REST views of the
    // lobby briefly disagree.
    const wait = Math.max(0, lastAdmissionRetryRef.current + 5000 - Date.now());
    const id = setTimeout(() => {
      lastAdmissionRetryRef.current = Date.now();
      retryChannel?.();
    }, wait);
    return () => clearTimeout(id);
  }, [lobby.isAdmitted, channelStatus, retryChannel]);

  const moderationDict = useMemo(() => getDictionary(locale, "classroom"), [locale]);
  const videoModerationControls = useClassroomVideoModeration({
    isTeacher,
    localUserId,
    sessionId,
    ready,
    send,
    sendNow: classroomChannel?.sendNow,
    subscribe,
    videoModeration,
    localAudioMuted,
    onRemoved: lobby.markRemoved,
  });

  const peerCallCheck = usePeerCallCheck({
    ready,
    send,
    subscribe,
    localParticipantId: videoModeration.localParticipantId,
    connectionState: videoConnectionState,
  });

  /* -----------------------------------------------------------
     Late-Join Experience — show catch-up banner for learners
     who join after the session has started
  ----------------------------------------------------------- */
  const [showLateJoinBanner, setShowLateJoinBanner] = useState(false);
  const [lateJoinElapsedMinutes, setLateJoinElapsedMinutes] = useState(0);
  const [lateJoinMessages, setLateJoinMessages] = useState([]);
  const lateJoinCheckedRef = useRef(false);

  useEffect(() => {
    // Wait until the learner is let in: the chat is closed to the waiting room.
    if (isTeacher || lateJoinCheckedRef.current || !lobby.isAdmitted) return;
    lateJoinCheckedRef.current = true;

    // Only show if session has started and learner is joining > 1 min late
    const joinTiming = getSessionTiming({
      startedAt: sessionStartedAt,
      endAt: session?.endAt,
      nowMs: Date.now(),
      locale,
    });
    const elapsedMin = Math.floor((joinTiming.elapsedSeconds || 0) / 60);
    if (!joinTiming.hasStarted || elapsedMin < 1) return;

    setLateJoinElapsedMinutes(elapsedMin);
    setShowLateJoinBanner(true);

    // Fetch last 5 chat messages for context
    api
      .get(`/sessions/${sessionId}/chat/messages`, { params: { limit: 5 } })
      .then((res) => {
        const msgs = (res.data?.messages || [])
          .filter((m) => !m.isDeleted && m.type !== "system")
          .slice(-5)
          .map((m) => ({
            id: m.id,
            senderName: m.senderName || m.sender || "Someone",
            text:
              (m.text || m.content || "").length > 80
                ? (m.text || m.content || "").slice(0, 80) + "…"
                : m.text || m.content || "",
          }));
        setLateJoinMessages(msgs);
      })
      .catch(() => {});
  }, [isTeacher, lobby.isAdmitted, sessionId, sessionStartedAt, session?.endAt, locale]);

  /* -----------------------------------------------------------
     Live Captions (browser SpeechRecognition + WS broadcast)
     - Each participant transcribes their own mic locally.
     - Final and interim results are streamed over the classroom WS.
     - Auto-pauses when the user is muted so we never broadcast
       silently.
  ----------------------------------------------------------- */
  const handleAudioMuteChange = useCallback((muted) => {
    setLocalAudioMuted(Boolean(muted));
  }, []);
  const [localVideoMuted, setLocalVideoMuted] = useState(false);
  const handleVideoMuteChange = useCallback((muted) => {
    setLocalVideoMuted(Boolean(muted));
  }, []);

  const {
    captions,
    enabled: captionsEnabled,
    supported: captionsSupported,
    toggle: toggleCaptions,
    pausedForMute: captionsPausedForMute,
  } = useClassroomCaptions(classroomChannel, userName, {
    locale,
    storageKey: `classroom_captions_${sessionId}`,
    micMuted: localAudioMuted,
  });

  /* -----------------------------------------------------------
     Screen Sharing (cross-side state + UI gates)
  ----------------------------------------------------------- */
  const [savedScreenShareAllow, setSavedScreenShareAllow] = useState(
    session?.classroomState?.moderation?.learnerScreenShare
  );
  // Saving is set up further down.
  const persistClassroomStateRef = useRef(null);
  const saveScreenShareAllow = useCallback((allow) => {
    setSavedScreenShareAllow(allow);
    persistClassroomStateRef.current?.(
      { moderation: { learnerScreenShare: allow } },
      { immediate: true }
    );
  }, []);
  const screenShare = useClassroomScreenShare(classroomChannel, {
    userName,
    userId: localUserId,
    isTeacher,
    sessionId,
    savedAllow: savedScreenShareAllow,
    onAllowChange: saveScreenShareAllow,
  });

  const [showScreenShareConfirm, setShowScreenShareConfirm] = useState(false);

  const requestStartScreenShare = useCallback(() => {
    if (screenShare.isSomeoneSharing) return;
    if (!isTeacher && !screenShare.teacherAllowsScreenShare) return;
    setShowScreenShareConfirm(true);
  }, [
    screenShare.isSomeoneSharing,
    screenShare.teacherAllowsScreenShare,
    isTeacher,
  ]);

  // The screen is captured here and shown in the content panel (see
  // useClassroomScreenStream); Jitsi keeps the cameras and microphones.
  const startScreenStream = screenShare.stream.start;
  const confirmStartScreenShare = useCallback(async () => {
    setShowScreenShareConfirm(false);
    const result = await startScreenStream();
    if (result?.reason === "failed" || result?.reason === "unsupported") {
      setShareStartError(true);
    }
  }, [startScreenStream]);

  const stopScreenShare = screenShare.stream.stop;
  const [shareStartError, setShareStartError] = useState(false);
  useEffect(() => {
    if (!shareStartError) return undefined;
    const timer = setTimeout(() => setShareStartError(false), 6000);
    return () => clearTimeout(timer);
  }, [shareStartError]);

  // Phones show one area at a time: open the lesson area when a share starts.
  const remoteShareId = screenShare.stream.remote?.shareId || null;
  useEffect(() => {
    if (remoteShareId && isMobile) setMobileActiveTab("content");
  }, [remoteShareId, isMobile]);


  const [classroomStateLoaded, setClassroomStateLoaded] = useState(false);
  const [classroomStateSnapshot, setClassroomStateSnapshot] = useState(null);
  const classroomStateLoadedRef = useRef(false);
  const pendingClassroomStatePatchRef = useRef({});
  const flushClassroomStatePatchRef = useRef(null);
  const stateSaveFailuresRef = useRef(0);
  const stateSaveUnmountedRef = useRef(false);
  const classroomStateSaveTimeoutRef = useRef(null);
  const pendingContentScrollNormRef = useRef(null);

  useEffect(() => {
    classroomStateLoadedRef.current = classroomStateLoaded;
  }, [classroomStateLoaded]);

  const flushClassroomStatePatch = useCallback(async () => {
    if (!isTeacher || !sessionId) return;

    const patch = pendingClassroomStatePatchRef.current;
    pendingClassroomStatePatchRef.current = {};
    if (!patch || !Object.keys(patch).length) return;

    try {
      const { data } = await api.patch(`/sessions/${sessionId}/classroom-state`, {
        state: patch,
      });
      if (data?.state) {
        setClassroomStateSnapshot(data.state);
      }
      stateSaveFailuresRef.current = 0;
    } catch (err) {
      console.warn("Failed to persist classroom state:", err);
      // No answer, or a busy server: keep the change (under anything newer)
      // and try again, or returning learners would get the old page.
      const status = Number(err?.response?.status) || 0;
      const canRetry = status === 0 || status === 429 || status >= 500;
      if (!canRetry || stateSaveUnmountedRef.current || stateSaveFailuresRef.current >= MAX_STATE_SAVE_RETRIES) return;
      stateSaveFailuresRef.current += 1;
      pendingClassroomStatePatchRef.current = mergeClassroomStatePatch(
        patch,
        pendingClassroomStatePatchRef.current
      );
      if (classroomStateSaveTimeoutRef.current) return;
      classroomStateSaveTimeoutRef.current = setTimeout(() => {
        classroomStateSaveTimeoutRef.current = null;
        void flushClassroomStatePatchRef.current?.();
      }, Math.min(30000, 2000 * 2 ** (stateSaveFailuresRef.current - 1)));
    }
  }, [isTeacher, sessionId]);
  flushClassroomStatePatchRef.current = flushClassroomStatePatch;

  const persistClassroomState = useCallback(
    (patch, options = {}) => {
      if (!isTeacher || !sessionId) return;
      if (!patch || typeof patch !== "object") return;
      if (!classroomStateLoadedRef.current && !patch.moderation) return;

      stateSaveFailuresRef.current = 0;
      pendingClassroomStatePatchRef.current = mergeClassroomStatePatch(
        pendingClassroomStatePatchRef.current,
        patch
      );

      if (classroomStateSaveTimeoutRef.current) {
        clearTimeout(classroomStateSaveTimeoutRef.current);
        classroomStateSaveTimeoutRef.current = null;
      }

      const delay =
        typeof options.delay === "number" ? Math.max(0, options.delay) : 700;

      if (options.immediate || delay === 0) {
        void flushClassroomStatePatch();
        return;
      }

      classroomStateSaveTimeoutRef.current = setTimeout(() => {
        classroomStateSaveTimeoutRef.current = null;
        void flushClassroomStatePatch();
      }, delay);
    },
    [flushClassroomStatePatch, isTeacher, sessionId]
  );
  persistClassroomStateRef.current = persistClassroomState;

  useEffect(() => {
    stateSaveUnmountedRef.current = false;
    return () => {
      stateSaveUnmountedRef.current = true;
      if (classroomStateSaveTimeoutRef.current) {
        clearTimeout(classroomStateSaveTimeoutRef.current);
        classroomStateSaveTimeoutRef.current = null;
      }
      void flushClassroomStatePatch();
    };
  }, [flushClassroomStatePatch]);

  const handleVideoModerationChange = useCallback((nextState) => {
    setVideoModeration({
      ready: Boolean(nextState?.ready),
      participants: Array.isArray(nextState?.participants)
        ? nextState.participants
        : [],
      localParticipantId: nextState?.localParticipantId || null,
      actions: nextState?.actions || null,
    });
  }, []);

  const applyModerationResult = useCallback((result) => {
    if (result?.message) setModerationNotice(result.message);
    return Boolean(result?.ok);
  }, []);

  const handleRemoveParticipant = useCallback(
    async (participantId, learnerUserId, learnerName) => {
      const who = learnerName || ct("cr_this_participant");
      if (
        typeof window !== "undefined" &&
        !window.confirm(ct("cr_remove_confirm", { name: who }))
      ) {
        return false;
      }
      const result = await videoModerationControls.removeParticipant(participantId, learnerUserId);
      return applyModerationResult(result);
    },
    [videoModerationControls, applyModerationResult, ct]
  );

  const runVideoModerationAction = useCallback(
    (actionName, ...args) => {
      const action = videoModeration.actions?.[actionName];
      if (typeof action !== "function") {
        setModerationNotice(ct("cr_mod_connecting"));
        return false;
      }

      const ok = action(...args);
      if (!ok) {
        setModerationNotice(ct("cr_mod_control_unavailable"));
        return false;
      }

      setModerationNotice("");
      return true;
    },
    [videoModeration.actions, ct]
  );

  // Read when used, so the header keeps its identity between renders.
  const videoActionsRef = useRef(null);
  videoActionsRef.current = videoModeration.actions;
  const restartVideo = useCallback(() => videoActionsRef.current?.restartCall?.(), []);
  const leaveCall = useCallback(() => videoActionsRef.current?.leaveCall?.(), []);

  // Going on in Google Meet always ends the call here first, so the two don't
  // share the microphone and nobody hears themselves twice.
  const noteLessonMoved = backupMeeting.moved;
  const backupMover = useBackupMove({
    sessionId,
    onMoved: (data) => {
      noteLessonMoved(data);
      Promise.resolve().then(() => leaveCall()).catch(() => {});
      if (isTeacher) setIsBackupDialogOpen(true);
    },
  });
  const moveToBackup = backupMover.move;
  const backupLinkSaved = Boolean(backupMeeting.state?.teacherLink);
  const backupActive = backupMeeting.active;
  // The call is planned on Google Meet, so none is started here: this page is
  // for the materials.
  const callOnMeet = backupMeeting.planned;
  // The call moved between Google Meet and here: show where it is now.
  useEffect(() => { setPanelClosed(false); }, [callOnMeet]);
  // One tap when the call is down. A running call asks once more.
  const handleTeacherBackup = useCallback(() => {
    if (backupActive || !backupLinkSaved || isCallRunning(videoConnectionState)) setIsBackupDialogOpen(true);
    else void moveToBackup();
  }, [backupActive, backupLinkSaved, videoConnectionState, moveToBackup]);
  useEffect(() => onMeetOpened(sessionId, () => {
    Promise.resolve().then(() => leaveCall()).catch(() => {});
    void refreshBackup();
  }), [sessionId, leaveCall, refreshBackup]);

  /* -----------------------------------------------------------
     Camera and microphone: the ready check before joining, and the
     fix-it dialog behind the warning on the mic and camera buttons.
  ----------------------------------------------------------- */
  const mediaEnvironment = useMemo(() => currentEnvironment(), []);
  // Learners check their camera and microphone before the call starts;
  // teachers go straight in. "pending" lasts one render, until this tab's
  // storage can be read.
  const [readyState, setReadyState] = useState(isTeacher ? "done" : "pending");
  const [initialDeviceProblems, setInitialDeviceProblems] = useState(null);
  useEffect(() => {
    if (readyState !== "pending") return;
    setReadyState(isTeacher || readReadyPassed(sessionId) ? "done" : "show");
  }, [readyState, isTeacher, sessionId]);
  // Counted only while a call should be running: not on the ready check, in the
  // waiting room, after the lesson, or when the call is open on another device.
  const callInTrouble = useCallTrouble(videoConnectionState, {
    afterMs: isTeacher ? TEACHER_TROUBLE_MS : LEARNER_TROUBLE_MS,
    paused: readyState !== "done" || callOpenElsewhere || backupActive || lobby.isInWaitingRoom || lobby.isDenied || lobby.isEnded
      || session?.status === "canceled" || session?.status === "completed",
  });
  const handleReadyJoin = useCallback(
    ({ problems } = {}) => {
      const known = { audio: problems?.audio || null, video: problems?.video || null };
      setInitialDeviceProblems(known);
      setDeviceProblems(known);
      if (!known.audio && !known.video) markReadyPassed(sessionId);
      setReadyState("done");
    },
    [sessionId]
  );

  const [deviceHelp, setDeviceHelp] = useState(null); // { kind, cause, feedback, retrying }
  const openDeviceHelp = useCallback((kind) => {
    setDeviceHelp({ kind, cause: null, feedback: null, retrying: false });
  }, []);
  const closeDeviceHelp = useCallback(() => setDeviceHelp(null), []);
  const deviceDialogRef = useRef(null);
  const deviceHelpOpenKind = deviceHelp?.kind || null;
  useEffect(() => {
    if (deviceHelpOpenKind) deviceDialogRef.current?.focus();
  }, [deviceHelpOpenKind]);
  // The browser allows the device but the call still can't start it: the
  // call's own state is stuck, so the second time it reconnects instead.
  const allowedButFailingRef = useRef({ audio: 0, video: 0 });
  useEffect(() => {
    for (const kind of ["audio", "video"]) {
      if (!deviceProblems[kind]) allowedButFailingRef.current[kind] = 0;
    }
  }, [deviceProblems]);
  // Both devices refused the same way get one guide and one retry.
  const deviceHelpKinds = deviceHelp
    ? ["audio", "video"].filter(
      (kind) => kind === deviceHelp.kind || (deviceProblems[kind] && deviceProblems[kind] === deviceProblems[deviceHelp.kind])
    )
    : [];
  const deviceHelpProblem = deviceHelp
    ? {
      cause: deviceHelp.cause || deviceProblems[deviceHelp.kind] || "unknown",
      kind: deviceHelpKinds.length > 1 ? "both" : deviceHelp.kind,
    }
    : null;
  const deviceHelpKindsKey = deviceHelpKinds.join(",");

  const handleDeviceHelpRetry = useCallback(async () => {
    const kinds = deviceHelpKindsKey ? deviceHelpKindsKey.split(",") : [];
    if (!kinds.length) return;
    setDeviceHelp((current) => current && { ...current, retrying: true, feedback: null });
    let stillCause = null;
    for (const kind of kinds) {
      // Ask from this page first: the browser shows its question again
      // where it still can, and says at once whether it still refuses.
      const probe = await probeMedia(kind, { environment: mediaEnvironment });
      if (!probe.ok) {
        stillCause = stillCause || probe.cause;
        continue;
      }
      allowedButFailingRef.current[kind] += 1;
      if (allowedButFailingRef.current[kind] >= 2) {
        allowedButFailingRef.current = { audio: 0, video: 0 };
        videoActionsRef.current?.restartCall?.();
        break;
      }
      const retried = await videoActionsRef.current?.retryLocalMedia?.(kind);
      if (retried === false) videoActionsRef.current?.restartCall?.();
    }
    if (stillCause) {
      setDeviceHelp((current) => current && { ...current, retrying: false, cause: stillCause, feedback: "still" });
      return;
    }
    // The browser allows it now. The dialog closes once the call reports the
    // device working (below); if it doesn't within a few seconds, say so.
    window.setTimeout(() => {
      setDeviceHelp((current) => (current?.retrying ? { ...current, retrying: false, feedback: "still" } : current));
    }, 6000);
  }, [deviceHelpKindsKey, mediaEnvironment]);

  // The dialog goes away by itself once the call reports the device working.
  useEffect(() => {
    if (deviceHelp && !deviceProblems[deviceHelp.kind]) setDeviceHelp(null);
  }, [deviceHelp, deviceProblems]);

  // Allowing access in the browser's settings is noticed without pressing
  // anything; so is plugging in a camera or microphone.
  const permissionProblemKinds = ["audio", "video"]
    .filter((kind) => PERMISSION_CAUSES.includes(deviceProblems[kind]))
    .join(",");
  const missingDeviceKinds = ["audio", "video"]
    .filter((kind) => deviceProblems[kind] === "missing" || deviceProblems[kind] === "in_use")
    .join(",");
  useEffect(() => {
    if (!permissionProblemKinds) return undefined;
    const stops = permissionProblemKinds
      .split(",")
      .map((kind) => watchPermission(kind, () => void videoActionsRef.current?.retryLocalMedia?.(kind)));
    return () => stops.forEach((stop) => stop());
  }, [permissionProblemKinds]);
  useEffect(() => {
    const mediaDevices = typeof navigator !== "undefined" ? navigator.mediaDevices : null;
    if (!missingDeviceKinds || !mediaDevices?.addEventListener) return undefined;
    let timer;
    const onChange = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        for (const kind of missingDeviceKinds.split(",")) void videoActionsRef.current?.retryLocalMedia?.(kind);
      }, 600);
    };
    mediaDevices.addEventListener("devicechange", onChange);
    return () => {
      window.clearTimeout(timer);
      mediaDevices.removeEventListener("devicechange", onChange);
    };
  }, [missingDeviceKinds]);

  // A working button switches the device; a broken one opens its fix.
  const handleToggleMic = useCallback(() => {
    if (deviceProblems.audio) openDeviceHelp("audio");
    else runVideoModerationAction("toggleLocalAudio");
  }, [deviceProblems.audio, openDeviceHelp, runVideoModerationAction]);
  const handleToggleCamera = useCallback(() => {
    if (deviceProblems.video) openDeviceHelp("video");
    else runVideoModerationAction("toggleLocalVideo");
  }, [deviceProblems.video, openDeviceHelp, runVideoModerationAction]);

  const handleToggleClassroomLock = useCallback(
    (locked) => {
      if (!isTeacher) return;
      const nextLocked = Boolean(locked);
      setIsClassroomLocked(nextLocked);
      setModerationNotice(
        nextLocked
          ? ct("cr_lock_notice")
          : ct("cr_unlock_notice")
      );

      // Sent even while reconnecting: the channel keeps the latest change of
      // each kind and delivers it once it is back.
      send({
        type: "CLASSROOM_LOCK",
        locked: nextLocked,
      });

      persistClassroomState(
        {
          moderation: {
            locked: nextLocked,
          },
        },
        { immediate: true }
      );
    },
    [isTeacher, persistClassroomState, send, ct]
  );

  useEffect(() => {
    customSplitRef.current = customSplit;
    pendingSplitRef.current = customSplit;
  }, [customSplit]);

  useEffect(() => {
    selectedResourceIdRef.current = selectedResourceId;
  }, [selectedResourceId]);

  const applyPersistedContentScroll = useCallback((scrollNorm, resourceId) => {
    if (!resourceId) return;
    const norm = clampScrollNorm(scrollNorm);
    if (norm === null) return;

    pendingContentScrollNormRef.current = { resourceId, scrollNorm: norm };

    requestAnimationFrame(() => {
      if (selectedResourceIdRef.current !== resourceId) return;

      const el = contentScrollRef.current;
      if (!el) return;

      const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
      el.scrollTop = norm * maxScroll;
      pendingContentScrollNormRef.current = null;
    });
  }, []);

  useEffect(() => {
    const pending = pendingContentScrollNormRef.current;
    if (pending === null || pending === undefined) return;
    applyPersistedContentScroll(pending.scrollNorm, pending.resourceId);
  }, [applyPersistedContentScroll, selectedResourceId, isMobile, mobileActiveTab]);

  useEffect(() => {
    let cancelled = false;

    async function loadClassroomState() {
      if (!sessionId) return;
      setClassroomStateLoaded(false);

      try {
        const selectionVersionAtLoad = resourceSelectionVersionRef.current;
        const [stateResult, materialsResult] = await Promise.all([
          api.get(`/sessions/${sessionId}/classroom-state`),
          api.get(`/sessions/${sessionId}/materials`).catch((error) => {
            console.warn("Failed to load classroom PDFs:", error);
            return { data: { materials: [] } };
          }),
        ]);
        if (cancelled) return;

        const materials = materialsResult.data?.materials || [];
        if (Number.isSafeInteger(materialsResult.data?.maxPdfBytes) && materialsResult.data.maxPdfBytes > 0) {
          setMaxPdfBytes(materialsResult.data.maxPdfBytes);
        }
        const selectionChanged = selectionVersionAtLoad !== resourceSelectionVersionRef.current;
        setUploadedMaterials((current) => selectionChanged
          ? [...new Map([...materials, ...current].map((item) => [item._id, item])).values()]
          : materials);
        const uploadedById = Object.fromEntries(materials.map((item) => [item._id, item]));
        if (!selectionChanged) {
          updateOpenResources(openResourceIdsRef.current.filter((id) => libraryResourcesById[id] || uploadedById[id]));
        }
        const state = stateResult.data?.state && typeof stateResult.data.state === "object"
          ? stateResult.data.state : {};
        setClassroomStateSnapshot(state);
        setIsClassroomLocked(Boolean(state.moderation?.locked));
        setSavedScreenShareAllow(state.moderation?.learnerScreenShare);

        const savedResourceId = selectionChanged ? selectedResourceIdRef.current :
          state.resourceId && (libraryResourcesById[state.resourceId] || uploadedById[state.resourceId])
            ? state.resourceId
            : isTeacher
              ? ((libraryResourcesById[selectedResourceIdRef.current] || uploadedById[selectedResourceIdRef.current])
                ? selectedResourceIdRef.current
                : openResourceIdsRef.current[0] || null)
              : null;

        selectedResourceIdRef.current = savedResourceId;
        setSelectedResourceId(savedResourceId);

        if (typeof window !== "undefined") {
          try {
            const key = `classroom_resource_${sessionId}`;
            if (savedResourceId) {
              sessionStorage.setItem(key, savedResourceId);
            } else {
              sessionStorage.removeItem(key);
            }
          } catch (_) { }
        }

        const layout = state.layout || {};
        if (CLASSROOM_FOCUS_MODES.has(layout.focusMode)) {
          setFocusMode(layout.focusMode);
        }

        const nextSplit =
          layout.customSplit === null || layout.customSplit === undefined
            ? null
            : clampSplitPercent(layout.customSplit);
        customSplitRef.current = nextSplit;
        pendingSplitRef.current = nextSplit;
        setCustomSplit(nextSplit);

        if (layout.teacherAllowsFollowing !== undefined) {
          setTeacherAllowsFollowing(!!layout.teacherAllowsFollowing);
        }

        const savedContentScroll = getContentScrollForResource(
          state.contentScroll,
          savedResourceId
        );
        if (savedContentScroll) {
          applyPersistedContentScroll(
            savedContentScroll.scrollNorm,
            savedResourceId
          );
        }
      } catch (err) {
        console.warn("Failed to load classroom state:", err);
        setClassroomStateSnapshot({});
      } finally {
        if (!cancelled) setClassroomStateLoaded(true);
      }
    }

    loadClassroomState();
    return () => {
      cancelled = true;
    };
  }, [sessionId, libraryResourcesById, applyPersistedContentScroll, isTeacher, updateOpenResources]);

  useEffect(() => {
    return () => {
      if (splitDragRafRef.current) {
        cancelAnimationFrame(splitDragRafRef.current);
      }
    };
  }, []);

  /* -----------------------------------------------------------
     Drag-to-resize logic
  ----------------------------------------------------------- */
  const canResizePanels = isTeacher || !followTeacherLayout;
  // Phones held sideways keep the header and controls in this panel, and
  // upright screens have no divider to bring it back with.
  const canClosePanel = canResizePanels && !isCompactLandscape && !isMobile && !isStackedTablet;
  const isPanelClosed = canClosePanel && panelClosed;

  const updateCustomSplit = useCallback((nextSplit, { defer = true } = {}) => {
    if (nextSplit === null || nextSplit === undefined) return;
    const roundedSplit = Math.round(nextSplit * 10) / 10;
    if (!Number.isFinite(roundedSplit)) return;

    customSplitRef.current = roundedSplit;
    pendingSplitRef.current = roundedSplit;

    if (!defer) {
      if (splitDragRafRef.current) {
        cancelAnimationFrame(splitDragRafRef.current);
        splitDragRafRef.current = null;
      }
      setCustomSplit(roundedSplit);
      return;
    }

    if (splitDragRafRef.current) return;
    splitDragRafRef.current = requestAnimationFrame(() => {
      splitDragRafRef.current = null;
      setCustomSplit(pendingSplitRef.current);
    });
  }, []);

  const updateSplitFromClientX = useCallback(
    (clientX) => {
      if (!canResizePanels || !containerRef.current) return;

      const rect = containerRef.current.getBoundingClientRect();
      const nextSplit = clampSplitPercent(
        splitFromPointer(rect, clientX, isRightToLeft(containerRef.current))
      );

      updateCustomSplit(nextSplit);
    },
    [canResizePanels, updateCustomSplit]
  );

  const commitCurrentSplitLayout = useCallback(() => {
    if (isTeacher) {
      send({
        type: "LAYOUT_STATE",
        focusMode,
        customSplit: customSplitRef.current,
        teacherAllowsFollowing,
      });
    }
    if (isTeacher) {
      persistClassroomState(
        {
          layout: {
            focusMode,
            customSplit: customSplitRef.current,
            teacherAllowsFollowing,
          },
        },
        { immediate: true }
      );
    }
  }, [isTeacher, send, focusMode, teacherAllowsFollowing, persistClassroomState]);

  const finishResize = useCallback(() => {
    if (splitDragRafRef.current) {
      cancelAnimationFrame(splitDragRafRef.current);
      splitDragRafRef.current = null;
    }

    // Reset divider transform
    const divEl = dividerRef.current;
    if (divEl) divEl.style.transform = '';

    // Commit the final width from the preview — spring transition kicks in via CSS
    const finalSplit = pendingSplitRef.current;
    if (!dragMovedRef.current) {
      // A plain click: on the closed panel's tab it opens it, otherwise nothing.
      if (isPanelClosed) setPanelClosed(false);
      pendingSplitRef.current = customSplitRef.current;
    } else if (pendingClosedRef.current) {
      setPanelClosed(true);
      pendingSplitRef.current = customSplitRef.current;
    } else if (finalSplit !== null && finalSplit !== undefined) {
      setPanelClosed(false);
      customSplitRef.current = finalSplit;
      setCustomSplit(finalSplit);
    }

    setIsDragging(false);
    activePointerIdRef.current = null;
    dragStartSplitRef.current = null;
    // ✅ Immediately broadcast final position on drag end for snappier sync
    commitCurrentSplitLayout();
  }, [commitCurrentSplitLayout, isPanelClosed]);

  const handlePointerDown = useCallback(
    (e) => {
      if (!canResizePanels) return;
      if (e.button !== undefined && e.button !== 0) return;

      e.preventDefault();
      activePointerIdRef.current = e.pointerId;
      if (e.currentTarget?.setPointerCapture && e.pointerId !== undefined) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch (_) { }
      }

      // Freeze panels at current width; only divider moves during drag
      const currentSplit = customSplitRef.current ?? getFocusModeSplitPercentage(focusMode);
      dragStartSplitRef.current = isPanelClosed ? 0 : currentSplit;
      pendingSplitRef.current = currentSplit;
      pendingClosedRef.current = isPanelClosed;
      dragStartXRef.current = e.clientX;
      dragMovedRef.current = false;
      setIsDragging(true);
    },
    [canResizePanels, focusMode, isPanelClosed]
  );

  const handlePointerMove = useCallback(
    (e) => {
      if (!isDragging || activePointerIdRef.current === null) return;
      if (e.pointerId !== activePointerIdRef.current) return;

      e.preventDefault();
      if (!dragMovedRef.current && Math.abs(e.clientX - dragStartXRef.current) < DRAG_SLOP_PX) return;
      dragMovedRef.current = true;

      // Compute target split but don't commit to panels
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const rtl = isRightToLeft(containerRef.current);
      const pointerSplit = splitFromPointer(rect, e.clientX, rtl);
      const clampedSplit = clampSplitPercent(pointerSplit);
      if (clampedSplit === null) return;

      const willClose = canClosePanel && pointerSplit < CLOSE_SPLIT_PERCENT;
      pendingClosedRef.current = willClose;
      pendingSplitRef.current = clampedSplit;
      const nextSplit = willClose ? 0 : clampedSplit;

      // Move divider visually via transform (no panel relayout)
      const divEl = dividerRef.current;
      if (divEl) {
        const startSplit = dragStartSplitRef.current ?? nextSplit;
        const deltaPercent = nextSplit - startSplit;
        const deltaPx = (deltaPercent / 100) * rect.width * (rtl ? -1 : 1);
        divEl.style.transform = `translateX(${deltaPx}px)`;
      }
    },
    [canClosePanel, isDragging]
  );

  const handlePointerUp = useCallback(
    (e) => {
      if (activePointerIdRef.current === null) return;
      if (e.pointerId !== activePointerIdRef.current) return;

      finishResize();
    },
    [finishResize]
  );

  const handleDividerKeyDown = useCallback(
    (e) => {
      if (!canResizePanels) return;
      if (canClosePanel && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        setPanelClosed(!isPanelClosed);
        return;
      }
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;

      e.preventDefault();
      const currentSplit =
        customSplitRef.current ?? getFocusModeSplitPercentage(focusMode);
      const step = e.shiftKey ? 5 : 2;
      // The arrow moves the divider the way it points, whichever side the video is on.
      const pointsLeft = e.key === "ArrowLeft";
      const direction = (pointsLeft ? -1 : 1) * (isRightToLeft(containerRef.current) ? -1 : 1);
      if (isPanelClosed) {
        if (direction > 0) setPanelClosed(false);
        return;
      }
      if (canClosePanel && direction < 0 && currentSplit <= MIN_SPLIT_PERCENT) {
        setPanelClosed(true);
        return;
      }
      const nextSplit = clampSplitPercent(currentSplit + direction * step);
      updateCustomSplit(nextSplit, { defer: false });
      commitCurrentSplitLayout();
    },
    [canClosePanel, canResizePanels, commitCurrentSplitLayout, focusMode, isPanelClosed, updateCustomSplit]
  );

  useEffect(() => {
    if (!isDragging) return;

    const listenerOptions = { passive: false };
    document.addEventListener("pointermove", handlePointerMove, listenerOptions);
    document.addEventListener("pointerup", handlePointerUp);
    document.addEventListener("pointercancel", handlePointerUp);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    return () => {
      document.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerup", handlePointerUp);
      document.removeEventListener("pointercancel", handlePointerUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isDragging, handlePointerMove, handlePointerUp]);

  useEffect(() => {
    if (canResizePanels || !isDragging) return;
    finishResize();
  }, [canResizePanels, finishResize, isDragging]);

  const isChatVisible = isMobile
    ? mobileActiveTab === "chat"
    : isChatOpen;

  useEffect(() => {
    if (isChatVisible) setChatUnreadCount(0);
  }, [isChatVisible]);

  // The desktop chat floats over the lesson like a pop-up: it never resizes
  // the lesson, so opening it changes nothing for anyone else in the class.
  // Opening moves focus into it (the message box with a mouse; the panel on
  // touch screens, so the keyboard doesn't jump up). Escape inside the chat,
  // or the close button, closes it and sends focus back to the chat button;
  // with focus on the lesson, Escape keeps clearing the drawing tool.
  const chatDrawerRef = useRef(null);
  const closeChat = useCallback(() => {
    setIsChatOpen(false);
    requestAnimationFrame(() => {
      document.querySelector('[aria-controls="classroom-chat-drawer"]')?.focus();
    });
  }, []);

  useEffect(() => {
    if (isMobile || !isChatOpen) return undefined;
    const frame = requestAnimationFrame(() => {
      const drawer = chatDrawerRef.current;
      if (!drawer || drawer.contains(document.activeElement)) return;
      const coarse = window.matchMedia?.("(pointer: coarse)").matches;
      const input = drawer.querySelector("input:not([disabled]), textarea:not([disabled])");
      (coarse || !input ? drawer.querySelector(".cr-chat-drawer__panel") : input)?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [isMobile, isChatOpen]);

  const handleChatKeyDown = useCallback((event) => {
    if (isMobile || event.key !== "Escape") return;
    // A menu open inside the chat (the private-message picker) closes first.
    if (event.currentTarget.querySelector('[aria-expanded="true"]')) return;
    event.stopPropagation();
    closeChat();
  }, [isMobile, closeChat]);

  const getSplitPercentage = () => {
    if (customSplit !== null) return customSplit;

    if (isCompactLandscape) {
      // The video column also holds the header and controls on phones.
      return focusMode === FOCUS_MODES.CONTENT ? 24 : focusMode === FOCUS_MODES.VIDEO ? 50 : 30;
    }
    return getFocusModeSplitPercentage(focusMode);
  };

  const leftPanelWidth = getSplitPercentage();

  // The media surface adapts its framing to the live room shape. A group
  // session keeps the group treatment even while people are still joining;
  // the live count then updates the data attribute as Jitsi reports joins and
  // leaves so the video panel never feels like an empty fixed placeholder.
  const videoParticipantCount = Math.max(
    1,
    Number(liveVideoParticipantCount) || Number(participantCount) || 1
  );
  const videoLayoutClass = isGroup
    ? "cr-video-container--group"
    : videoParticipantCount > 1
      ? "cr-video-container--pair"
      : "cr-video-container--solo";

  const resetToMode = (mode) => {
    setFocusMode(mode);
    setPanelClosed(false);
    customSplitRef.current = null;
    pendingSplitRef.current = null;
    setCustomSplit(null);
    persistClassroomState(
      {
        layout: {
          focusMode: mode,
          customSplit: null,
          teacherAllowsFollowing,
        },
      },
      { immediate: true }
    );
  };


  // Teacher: broadcast layout (focusMode + customSplit + follow control).
  // Throttled to ~10/s with a trailing send, so the final position is never
  // skipped (the old throttle dropped changes made within 100 ms of the last).
  const layoutTrailingTimeoutRef = useRef(null);
  useEffect(() => () => {
    if (layoutTrailingTimeoutRef.current) clearTimeout(layoutTrailingTimeoutRef.current);
  }, []);
  useEffect(() => {
    if (!isTeacher) return;

    const wait = Math.max(0, lastLayoutSentAtRef.current + 100 - Date.now());
    if (layoutTrailingTimeoutRef.current) clearTimeout(layoutTrailingTimeoutRef.current);
    layoutRafPendingRef.current = true;

    layoutTrailingTimeoutRef.current = setTimeout(() => {
      layoutTrailingTimeoutRef.current = null;
      layoutRafPendingRef.current = false;
      lastLayoutSentAtRef.current = Date.now();

      if (ready) {
        send({
          type: "LAYOUT_STATE",
          focusMode,
          customSplit,
          teacherAllowsFollowing, // ✅ NEW: broadcast teacher's follow control
        });
      }

      persistClassroomState(
        {
          layout: {
            focusMode,
            customSplit,
            teacherAllowsFollowing,
          },
        },
        { delay: 700 }
      );
    }, wait);
  }, [
    ready,
    isTeacher,
    send,
    focusMode,
    customSplit,
    teacherAllowsFollowing,
    persistClassroomState,
  ]);

  // ✅ Teacher: broadcast content scroll (works for PDF + any resource)
  useEffect(() => {
    if (!isTeacher) return;

    const el = contentScrollRef.current;
    if (!el) return;

    const onScroll = () => {
      const now = Date.now();
      if (now - lastContentScrollSentAtRef.current < 80) return; // ~12fps — smooth enough for scroll sync
      if (contentScrollRafPendingRef.current) return;

      contentScrollRafPendingRef.current = true;

      requestAnimationFrame(() => {
        contentScrollRafPendingRef.current = false;

        const target = contentScrollRef.current;
        if (!target) return;

        const maxScroll = Math.max(
          1,
          target.scrollHeight - target.clientHeight
        );
        const scrollNorm = target.scrollTop / maxScroll;
        const resourceId = selectedResourceIdRef.current;
        if (!resourceId) return;

        lastContentScrollSentAtRef.current = Date.now();

        if (ready) {
          send({
            type: "CONTENT_SCROLL",
            resourceId,
            scrollNorm,
          });
        }

        persistClassroomState(
          {
            contentScroll: { resourceId, scrollNorm },
          },
          { delay: 1500 }
        );
      });
    };

    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [ready, isTeacher, send, persistClassroomState, selectedResourceId, isMobile]);

  // Show the material the teacher has open, from a live message or from the
  // saved classroom state.
  const followResource = useCallback(({ resourceId, openResourceIds: incomingOpenIds }) => {
    resourceSelectionVersionRef.current += 1;
    if (Array.isArray(incomingOpenIds)) updateOpenResources(incomingOpenIds);
    if (resourceId === null) {
      selectedResourceIdRef.current = null;
      setSelectedResourceId(null);
      try { sessionStorage.removeItem(`classroom_resource_${sessionId}`); } catch { }
    } else if (resourceId && resourcesById[resourceId]) {
      selectedResourceIdRef.current = resourceId;
      setSelectedResourceId(resourceId);
      try { sessionStorage.setItem(`classroom_resource_${sessionId}`, resourceId); } catch { }
    } else if (resourceId?.startsWith("upload-")) {
      selectedResourceIdRef.current = resourceId;
    }
    const incomingIds = Array.isArray(incomingOpenIds) ? incomingOpenIds : [resourceId];
    if (incomingIds.some((id) => typeof id === "string" && id.startsWith("upload-") && !resourcesById[id])) {
      // Resolve every open PDF for late joiners, including background tabs.
      // A delayed material response must not undo a more recent selection.
      void api.get(`/sessions/${sessionId}/materials`).then(({ data }) => {
        const materials = data?.materials || [];
        setUploadedMaterials(materials);
        if (selectedResourceIdRef.current === resourceId && materials.some((item) => item._id === resourceId)) {
          setSelectedResourceId(resourceId);
          try { sessionStorage.setItem(`classroom_resource_${sessionId}`, resourceId); } catch { }
        }
      }).catch((error) => console.warn("Failed to load classroom PDFs", error));
    }
  }, [resourcesById, sessionId, updateOpenResources]);

  useEffect(() => {
    if (!ready) return;

    const unsub = subscribe((msg) => {
      if (!msg) return;

      if (msg.type === "CLASSROOM_LOCK") {
        setIsClassroomLocked(Boolean(msg.locked));
        return;
      }

      // ✅ Learner: follow teacher content scroll (PDF + any resource)
      if (msg.type === "CONTENT_SCROLL" && !isTeacher) {
        if (msg.resourceId !== selectedResourceIdRef.current) return;

        const norm = Math.min(1, Math.max(0, Number(msg.scrollNorm) || 0));

        // ✅ Apply immediately for snappier sync (removed setTimeout)
        const el = contentScrollRef.current;
        if (el) {
          const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
          el.scrollTop = norm * maxScroll;
        }

        return;
      }

      // ✅ Learner: receive teacher's follow control + layout updates
      if (msg.type === "LAYOUT_STATE" && !isTeacher) {
        // ✅ Teacher controls whether learners can follow
        if (msg.teacherAllowsFollowing !== undefined) {
          setTeacherAllowsFollowing(!!msg.teacherAllowsFollowing);
        }

        // Only apply layout if following is enabled (teacher allows AND learner wants)
        const shouldFollow =
          (msg.teacherAllowsFollowing ?? teacherAllowsFollowing) &&
          learnerWantsToFollow;

        if (shouldFollow) {
          if (
            msg.focusMode &&
            Object.values(FOCUS_MODES).includes(msg.focusMode)
          ) {
            setFocusMode(msg.focusMode);
          }

          const nextSplit =
            msg.customSplit === null || msg.customSplit === undefined
              ? null
              : Number(msg.customSplit);

          if (nextSplit === null) {
            customSplitRef.current = null;
            pendingSplitRef.current = null;
            setCustomSplit(null);
          } else if (Number.isFinite(nextSplit)) {
            const clampedSplit = Math.min(
              Math.max(nextSplit, MIN_SPLIT_PERCENT),
              MAX_SPLIT_PERCENT
            );
            customSplitRef.current = clampedSplit;
            pendingSplitRef.current = clampedSplit;
            setCustomSplit(clampedSplit);
          }
        }
        return;
      }

      // ✅ Teacher: respond to learner asking for current layout
      if (msg.type === "REQUEST_LAYOUT" && isTeacher) {
        send({
          type: "LAYOUT_STATE",
          focusMode,
          customSplit,
          teacherAllowsFollowing,
        });
        return;
      }

      // Learner follow preference is local; it must not change the teacher's global setting.
      if (msg.type === "LEARNER_FOLLOW_PREFERENCE" && isTeacher) {
        return;
      }

      if (msg.type === "SET_RESOURCE") {
        followResource({ resourceId: msg.resourceId, openResourceIds: msg.openResourceIds });
      }

      if (
        msg.type === "REQUEST_RESOURCE" &&
        isTeacher
      ) {
        send({ type: "SET_RESOURCE", resourceId: selectedResourceIdRef.current, openResourceIds: openResourceIdsRef.current });
      }
    });

    return unsub;
  }, [
    ready,
    isTeacher,
    selectedResourceId,
    followResource,
    send,
    subscribe,
    focusMode,
    customSplit,
    teacherAllowsFollowing,
    learnerWantsToFollow,
    followTeacherLayout,
  ]);

  useEffect(() => {
    if (!ready) return;
    if (isTeacher) return;

    send({ type: "REQUEST_RESOURCE" });

    // ✅ only request layout if learner is following
    if (followTeacherLayout) {
      send({ type: "REQUEST_LAYOUT" });
    }
  }, [ready, isTeacher, send, followTeacherLayout]);

  // After a reconnect only the teacher's browser can answer REQUEST_RESOURCE.
  // If it doesn't (the teacher is reconnecting too, or has left), use what
  // the teacher last saved, unless a live change arrives meanwhile.
  const followResourceRef = useRef(followResource);
  followResourceRef.current = followResource;
  const learnerWasReadyRef = useRef(false);
  useEffect(() => {
    if (!ready || isTeacher) return undefined;
    if (!learnerWasReadyRef.current) {
      // The first connection already loads the saved state.
      learnerWasReadyRef.current = true;
      return undefined;
    }
    let cancelled = false;
    const version = resourceSelectionVersionRef.current;
    const isCurrent = () => !cancelled && version === resourceSelectionVersionRef.current;
    const timer = setTimeout(async () => {
      if (!isCurrent()) return;
      try {
        const { data } = await api.get(`/sessions/${sessionId}/classroom-state`);
        const state = data?.state;
        if (!isCurrent() || !state || typeof state !== "object") return;
        setIsClassroomLocked(Boolean(state.moderation?.locked));
        setSavedScreenShareAllow(state.moderation?.learnerScreenShare);
        if (state.resourceId !== undefined && state.resourceId !== selectedResourceIdRef.current) {
          followResourceRef.current({ resourceId: state.resourceId });
        }
      } catch {
        // The next reconnect, or the teacher's next change, tries again.
      }
    }, 2500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ready, isTeacher, sessionId]);

  // ✅ Learner: request the saved teacher layout when turning follow back on.
  useEffect(() => {
    if (!ready) return;
    if (isTeacher) return;

    // Request layout when turning follow ON
    if (learnerWantsToFollow && teacherAllowsFollowing) {
      send({ type: "REQUEST_LAYOUT" });
    }
  }, [ready, isTeacher, learnerWantsToFollow, teacherAllowsFollowing, send]);

  useEffect(() => {
    if (!isTeacher || !classroomStateLoaded || didInitializeResourceRef.current) return;
    if (selectedResourceId || openResourceIdsRef.current.length || hasSavedTabsRef.current) {
      didInitializeResourceRef.current = true;
      return;
    }
    didInitializeResourceRef.current = true;

    const all = Object.values(resourcesById || {});
    if (all.length && all[0]?._id) {
      const firstResourceId = all[0]._id;
      selectedResourceIdRef.current = firstResourceId;
      setSelectedResourceId(firstResourceId);
      persistClassroomState(
        {
          resourceId: firstResourceId,
          contentScroll: {
            resourceId: firstResourceId,
            scrollNorm: 0,
          },
        },
        { immediate: true }
      );
    }
  }, [
    isTeacher,
    selectedResourceId,
    resourcesById,
    classroomStateLoaded,
    persistClassroomState,
  ]);

  /* -----------------------------------------------------------
     Resource & viewer
  ----------------------------------------------------------- */
  const resource = selectedResourceId
    ? resourcesById[selectedResourceId]
    : null;
  const leaveParticipantLabel = isTraining
    ? ct("cr_admin_trainer")
    : isGroup
    ? `${formatNumber(participantCount, locale)}${capacity ? `/${formatNumber(capacity, locale)}` : ""}`
    : participantCount <= 1
      ? ct("cr_one_learner")
      : ct("cr_n_learners", { n: formatNumber(participantCount, locale) });
  const leaveResourceLabel = resource?.title || resource?.name || ct("cr_no_resource");
  // ✅ Track resource usage when teacher changes resource
  // Shares from the picker can be undone for a few seconds. Until then the
  // file isn't written into the lesson's review, so a slip leaves no trace.
  const pendingUseRef = useRef(null);
  const trackResourceUse = useCallback(async (id, usedResource) => {
    try {
      await api.post(`/sessions/${sessionId}/resources-used`, {
        resourceId: id,
        resourceTitle: usedResource?.title || usedResource?.name || null,
        resourceSnapshot: buildReviewResourceSnapshot(usedResource),
      });
    } catch (err) {
      console.warn("Failed to track resource:", err);
    }
  }, [sessionId]);
  const settlePendingUse = useCallback((keep) => {
    const pending = pendingUseRef.current;
    if (!pending) return;
    pendingUseRef.current = null;
    window.clearTimeout(pending.timer);
    if (keep) void pending.track();
  }, []);
  useEffect(() => () => settlePendingUse(true), [settlePendingUse]);
  useEffect(() => {
    if (showLeaveConfirm) settlePendingUse(true);
  }, [showLeaveConfirm, settlePendingUse]);

  // `track`: "now", "later" (can still be undone) or "undo".
  const handleChangeResourceId = useCallback(async (newId, resourceOverride = null, tabsOverride = null, track = "now") => {
    settlePendingUse(track !== "undo");
    const nextTabs = tabsOverride || (newId ? [...openResourceIdsRef.current, newId] : openResourceIdsRef.current);
    updateOpenResources(nextTabs);
    const previousId = selectedResourceIdRef.current;
    resourceSelectionVersionRef.current += 1;
    selectedResourceIdRef.current = newId;
    setSelectedResourceId(newId);
    setIsPickerOpen(false);

    // Persist selection
    if (typeof window !== "undefined") {
      try {
        const key = `classroom_resource_${sessionId}`;
        if (newId) {
          sessionStorage.setItem(key, newId);
        } else {
          sessionStorage.removeItem(key);
        }
      } catch { }
    }


    // Not only when connected: a page chosen while the teacher's connection
    // was coming back never reached the learners, who stayed on the old one.
    if (isTeacher) {
      send({ type: "SET_RESOURCE", resourceId: newId, openResourceIds: openResourceIdsRef.current });
    }

    if (isTeacher) {
      persistClassroomState(
        {
          resourceId: newId || null,
          contentScroll: { resourceId: newId || null, scrollNorm: 0 },
        },
        { immediate: true }
      );
    }
    // Track resource usage (teacher only)
    if (isTeacher && newId && newId !== previousId && sessionId && track !== "undo") {
      const used = resourceOverride || resourcesById[newId];
      if (track === "later") {
        pendingUseRef.current = {
          track: () => trackResourceUse(newId, used),
          timer: window.setTimeout(() => settlePendingUse(true), SHARE_UNDO_MS + 500),
        };
      } else {
        await trackResourceUse(newId, used);
      }
    }

  }, [isTeacher, resourcesById, send, sessionId, persistClassroomState, updateOpenResources, settlePendingUse, trackResourceUse]);

  // From the picker. `pdfScroll` is the page the teacher was looking at,
  // so the learner starts there. Returns what undo has to bring back.
  const [chosenPdfScroll, setChosenPdfScroll] = useState(null);
  const handleShareMaterial = useCallback((id, pdfScroll = null) => {
    const before = { id: selectedResourceIdRef.current, tabs: openResourceIdsRef.current };
    setChosenPdfScroll(pdfScroll);
    void handleChangeResourceId(id, null, null, "later");
    return before;
  }, [handleChangeResourceId]);
  const handleUndoShare = useCallback((before) => {
    void handleChangeResourceId(before.id, null, before.tabs, "undo");
  }, [handleChangeResourceId]);

  const handleCloseResource = useCallback((id) => {
    const current = openResourceIdsRef.current;
    const index = current.indexOf(id);
    const next = current.filter((resourceId) => resourceId !== id);
    const nextId = selectedResourceIdRef.current === id
      ? next[Math.min(index, next.length - 1)] || null
      : selectedResourceIdRef.current;
    void handleChangeResourceId(nextId, null, next);
  }, [handleChangeResourceId]);

  // Everything handed to the resource workspace must keep its identity
  // between renders, otherwise memo(PrepShell) re-renders every open PDF on
  // any classroom state change (chat, lobby, timers...).
  const openResources = useMemo(
    () => openResourceIds.map((id) => resourcesById[id]).filter(Boolean),
    [openResourceIds, resourcesById]
  );
  const viewersByResourceId = useMemo(() => {
    const viewers = new Map();
    for (const item of openResources) viewers.set(item._id, getViewerInfo(item));
    return viewers;
  }, [openResources]);
  const snapshotAudioKey = JSON.stringify(classroomStateSnapshot?.audio ?? null);
  const snapshotPdfScrollKey = JSON.stringify(classroomStateSnapshot?.pdfScroll ?? null);
  const initialAudioState = useMemo(
    () => (snapshotAudioKey === "null" ? null : JSON.parse(snapshotAudioKey)),
    [snapshotAudioKey]
  );
  const initialPdfScroll = useMemo(
    () => (snapshotPdfScrollKey === "null" ? null : JSON.parse(snapshotPdfScrollKey)),
    [snapshotPdfScrollKey]
  );
  const openPicker = useCallback(() => setIsPickerOpen(true), []);

  const renderResource = useCallback((item, active) => (
    <PrepShell resource={item} viewer={viewersByResourceId.get(item._id) || getViewerInfo(item)}
      isActive={active} hideSidebar hideBreadcrumbs
      classroomChannel={classroomChannel} isTeacher={isTeacher}
      lockNavigation={!isTeacher}
      sessionId={sessionId} locale={locale}
      initialAudioState={initialAudioState}
      initialPdfScroll={chosenPdfScroll?.resourceId === item._id ? chosenPdfScroll : initialPdfScroll}
      onClassroomStateChange={persistClassroomState}
      onExportReady={active ? handleExportReady : undefined} />
  ), [
    viewersByResourceId,
    classroomChannel,
    isTeacher,
    sessionId,
    locale,
    initialAudioState,
    initialPdfScroll,
    chosenPdfScroll,
    persistClassroomState,
    handleExportReady,
  ]);

  const emptyResourceContent = useMemo(() => (
    <div className="cr-placeholder">
      <div className="cr-placeholder__icon"><BookOpen size={32} /></div>
      <h2 className="cr-placeholder__title">{ct("cr_no_resources_open")}</h2>
      <p className="cr-placeholder__text">{isTeacher
        ? ct("cr_choose_to_start")
        : ct("cr_waiting_teacher_resource")}</p>
      {isTeacher && <button className="cr-placeholder__action" onClick={openPicker}>
        <BookOpen size={16} /> {ct("cr_open_resource")}
      </button>}
    </div>
  ), [ct, isTeacher, openPicker]);

  const resourceWorkspace = (
    <ClassroomResourceWorkspace
      resources={openResources}
      selectedResourceId={selectedResourceId}
      onSelect={handleChangeResourceId}
      onClose={handleCloseResource}
      onOpenPicker={openPicker}
      canManage={isTeacher}
      canSelect={isTeacher}
      selectLockedLabel={ct("cr_teacher_picks_material")}
      locale={locale}
      scrollContainerRef={contentScrollRef}
      emptyContent={emptyResourceContent}
      renderResource={renderResource}
      suspended={screenShare.isSomeoneSharing}
    />
  );

  const handleUploadPdf = useCallback(async (file, onProgress) => {
    const form = new FormData();
    form.append("file", file);
    const { data } = await api.post(`/sessions/${sessionId}/materials`, form, {
      timeout: 180000,
      onUploadProgress: (event) => {
        if (event.total) onProgress?.(Math.round((event.loaded / event.total) * 100));
      },
    });
    const material = data?.material;
    if (!material?._id) throw new Error(ct("cr_pdf_open_failed"));
    // Only added to the teacher's list: they look at it first, then show it.
    setUploadedMaterials((current) => [...current, material]);
    return material;
  }, [sessionId, ct]);


  /* -----------------------------------------------------------
   Page Recording (local download, teacher only)
----------------------------------------------------------- */
  const [isPageRecording, setIsPageRecording] = useState(false);
  const [pageRecError, setPageRecError] = useState(null);
  const [pageRecWarning, setPageRecWarning] = useState(null);

  useEffect(() => {
    if (!pageRecError) return;
    const t = setTimeout(() => setPageRecError(null), 6000);
    return () => clearTimeout(t);
  }, [pageRecError]);

  const pageRecorderRef = useRef(null);
  const pageStreamRef = useRef(null);
  const pageChunksRef = useRef([]);

  async function startPageRecording() {
    let displayStream = null;
    let micStream = null;
    let audioContext = null;

    try {
      setPageRecError(null);
      setPageRecWarning(null);

      const support = getPageRecordingSupport();
      if (!support.supported) {
        setPageRecError(ct(PAGE_RECORDING_UNSUPPORTED_KEY));
        return;
      }

      const mimeType = pickSupportedPageRecordingMime();
      if (!mimeType) {
        setPageRecError(ct(PAGE_RECORDING_UNSUPPORTED_KEY));
        return;
      }

      displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 30 },
        audio: true, // tab/system audio
        preferCurrentTab: true,
      });

      micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      // ✅ SOLUTION: Use Web Audio API to properly mix audio sources
      audioContext = new AudioContext();
      const baseLatency = Number(audioContext.baseLatency || 0);
      if (baseLatency > 0.03) {
        setPageRecWarning(
          ct("cr_rec_latency_msg", { ms: Math.round(baseLatency * 1000) })
        );
      }

      const destination = audioContext.createMediaStreamDestination();

      // Add display audio if available
      if (displayStream.getAudioTracks().length > 0) {
        const displaySource =
          audioContext.createMediaStreamSource(displayStream);
        displaySource.connect(destination);
      }

      // Add microphone audio
      const micSource = audioContext.createMediaStreamSource(micStream);
      micSource.connect(destination);

      // Create final stream with video + mixed audio
      const mixedStream = new MediaStream([
        ...displayStream.getVideoTracks(),
        ...destination.stream.getAudioTracks(), // ✅ Single mixed track!
      ]);

      // ✅ Store all resources for cleanup
      pageStreamRef.current = { mixedStream, audioContext, micStream };
      pageChunksRef.current = [];

      const recorder = new MediaRecorder(mixedStream, {
        mimeType,
      });

      pageRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size) {
          pageChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(pageChunksRef.current, {
          type: recorder.mimeType,
        });

        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `classroom-${sessionId}-${new Date().toISOString()}.webm`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      };

      displayStream
        .getVideoTracks()[0]
        ?.addEventListener("ended", stopPageRecording);

      recorder.start(1000);
      setIsPageRecording(true);
    } catch (err) {
      console.error("Page recording failed:", err);
      displayStream?.getTracks().forEach((track) => track.stop());
      micStream?.getTracks().forEach((track) => track.stop());
      audioContext?.close();
      const support = getPageRecordingSupport();
      setPageRecError(
        support.supported
          ? ct("cr_rec_failed")
          : ct(PAGE_RECORDING_UNSUPPORTED_KEY)
      );
      setPageRecWarning(null);
    }
  }

  function stopPageRecording() {
    try {
      if (pageRecorderRef.current?.state !== "inactive") {
        pageRecorderRef.current.stop();
      }

      // ✅ Clean up all streams and audio context
      if (pageStreamRef.current) {
        const { mixedStream, audioContext, micStream } = pageStreamRef.current;

        mixedStream?.getTracks().forEach((t) => t.stop());
        micStream?.getTracks().forEach((t) => t.stop());
        audioContext?.close(); // ✅ Important: close AudioContext
      }
    } finally {
      setIsPageRecording(false);
      setPageRecWarning(null);
      pageRecorderRef.current = null;
      pageStreamRef.current = null;
    }
  }

  /* -----------------------------------------------------------
     Header (FIXED: match SCSS classnames)
  ----------------------------------------------------------- */
  const headerTitle = session?.title || ct("cr_classroom");
  const typeLabel = isTraining
    ? showUnpaidTraining
      ? ct("cr_type_training_unpaid")
      : ct("cr_type_training")
    : isGroup ? ct("cr_type_group") : ct("cr_type_one");
  const countLabel = isGroup
    ? `${formatNumber(participantCount, locale)}${capacity ? `/${formatNumber(capacity, locale)}` : ""}`
    : "";
  const sessionEnded =
    session?.status === "canceled";

  // ─── Waiting Room: block classroom until admitted ───
  if (sessionEnded || lobby.isInWaitingRoom || lobby.isDenied || lobby.isEnded) {
    return (
      <>
      {!sessionEnded && <ClassroomBackupBanner backup={backupMeeting} isTeacher={false} sessionId={sessionId} />}
      <ClassroomWaitingRoom
        sessionId={sessionId}
        sessionInfo={{
          teacherName,
          sessionTitle: headerTitle,
          startTime: session?.startAt,
          participantCount,
          capacity,
        }}
        userName={userName}
        locale={locale}
        status={
          sessionEnded || lobby.isEnded
            ? "ended"
            : lobby.isRemoved
              ? "removed"
              : lobby.isDenied
                ? "denied"
              : lobby.isError
                ? "error"
                : lobby.isChecking || lobby.lobbyStatus === "not_joined"
                  ? "joining"
                  : "waiting"
        }
        wsConnected={lobby.isWaitingConnected}
        onRetry={lobby.retryJoin}
        onLeave={() => {
          if (typeof window !== "undefined") {
            window.location.href = `${prefix}/dashboard`;
          }
        }}
      />
      </>
    );
  }

  // ─── Ready check: camera, microphone and connection before the call ───
  if (readyState !== "done" && !callOnMeet) {
    return (
      <>
        <ClassroomBackupBanner backup={backupMeeting} isTeacher={false} />
        {readyState === "show" ? (
          <ClassroomReadyCheck
            sessionId={sessionId}
            sessionTitle={headerTitle}
            startAt={session?.startAt}
            userName={userName}
            locale={locale}
            prefix={prefix}
            onJoin={handleReadyJoin}
          />
        ) : (
          <div className="cr-ready" aria-busy="true" />
        )}
      </>
    );
  }

  // Our own buttons replace Jitsi's hidden ones, so they must not look usable
  // (or muted) before there is a call to control.
  const callControlsReady = Boolean(videoModeration.localParticipantId);

  const headerBar = (
    <ClassroomHeaderBar
      prefix={prefix}
      setShowLeaveConfirm={setShowLeaveConfirm}
      headerTitle={headerTitle}
      typeLabel={typeLabel}
      isGroup={isGroup}
      countLabel={countLabel}
      isTeacher={isTeacher}
      teacherName={teacherName}
      learnerName={isTeacher ? learnerName : userName}
      setShowParticipantList={setShowParticipantList}
      wsStatus={classroomChannel?.status}
      videoConnectionState={callOnMeet ? "on_meet" : videoConnectionState}
      onRestartVideo={callOnMeet ? undefined : restartVideo}
      startedAt={sessionStartedAt}
      endAt={session?.endAt}
      locale={locale}
      compact={isCompactLandscape}
    />
  );

  const controlBar = (
    <ClassroomControlBar
      variant={isCompactLandscape ? "compact" : isMobile ? "more" : "full"}
      micMuted={localAudioMuted}
      cameraMuted={localVideoMuted}
      callReady={callControlsReady}
      deviceProblems={deviceProblems}
      onToggleMic={callOnMeet ? undefined : handleToggleMic}
      onToggleCamera={callOnMeet ? undefined : handleToggleCamera}
      isMobile={isMobile}
      isTeacher={isTeacher}
      isPickerOpen={isPickerOpen}
      setIsPickerOpen={setIsPickerOpen}
      isPageRecording={isPageRecording}
      pageRecError={pageRecError}
      clearPageRecError={() => setPageRecError(null)}
      pageRecWarning={pageRecWarning}
      stopPageRecording={stopPageRecording}
      startPageRecording={startPageRecording}
      isGroup={isGroup}
      setShowParticipantList={setShowParticipantList}
      participantCount={participantCount}
      focusMode={focusMode}
      FOCUS_MODE_ORDER={FOCUS_MODE_ORDER}
      focusModeLabel={focusModeLabel}
      focusModeIcon={focusModeIcon}
      resetToMode={resetToMode}
      customSplit={customSplit}
      setCustomSplit={setCustomSplit}
      teacherAllowsFollowing={teacherAllowsFollowing}
      onTeacherAllowsFollowingChange={handleTeacherAllowsFollowingChange}
      learnerWantsToFollow={learnerWantsToFollow}
      onLearnerWantsToFollowChange={handleLearnerWantsToFollowChange}
      isChatOpen={isChatOpen}
      setIsChatOpen={setIsChatOpen}
      chatUnreadCount={chatUnreadCount}
      isHandRaised={isHandRaised}
      toggleHand={toggleHand}
      captionsEnabled={captionsEnabled}
      captionsSupported={captionsSupported}
      onToggleCaptions={toggleCaptions}
      captionsPausedForMute={captionsPausedForMute}
      onExportPage={(format) => exportFnRef.current?.(format)}
      hasResource={Boolean(resource)}
      screenShareIsLocalSharer={screenShare.isLocalSharer}
      screenShareIsRemoteSharing={screenShare.isRemoteSharing}
      screenShareBlockedByTeacher={
        !isTeacher && !screenShare.teacherAllowsScreenShare
      }
      // On Google Meet, sharing is there. The way back to the call here is in
      // its panel, except on phones, where that is too small for it.
      onRequestStartScreenShare={callOnMeet ? undefined : requestStartScreenShare}
      onStopScreenShare={stopScreenShare}
      onOpenBackup={isTeacher && (!callOnMeet || isMobile) ? handleTeacherBackup : undefined}
      onMeet={callOnMeet}
      backupActive={backupMeeting.active}
      teacherAllowsScreenShare={screenShare.teacherAllowsScreenShare}
      onTeacherAllowsScreenShareChange={
        screenShare.setTeacherAllowsScreenShare
      }
    />
  );

  return (
    <div className={`cr-shell${isCompactLandscape ? " cr-shell--compact-landscape" : ""}`}>
      {/* Lobby Panel (teacher only, for admitting waiting learners) */}
      {isTeacher && (
        <ClassroomLobbyPanel
          waitingLearners={lobby.waitingLearners}
          onAdmit={lobby.admitLearner}
          onDeny={lobby.denyLearner}
          onAdmitAll={lobby.admitAll}
          isOpen={lobby.isLobbyPanelOpen}
          onToggle={lobby.togglePanel}
          onClose={lobby.closePanel}
          locale={locale}
        />
      )}

      {/* Header (phones in landscape show it above the video instead) */}
      {!isCompactLandscape && headerBar}

      <ClassroomConnectionBanner channel={classroomChannel} />

      <ClassroomBackupBanner
        backup={backupMeeting}
        isTeacher={isTeacher}
        sessionId={sessionId}
        inClassroom
        onOpenDialog={() => setIsBackupDialogOpen(true)}
        onLeaveCall={leaveCall}
      />
      {callInTrouble && (
        <ClassroomBackupOffer
          backup={backupMeeting}
          mover={backupMover}
          isTeacher={isTeacher}
          onTeacherMove={handleTeacherBackup}
        />
      )}

      {!isTeacher && videoModerationControls.unmuteRequested && (
        <div className="cr-moderation-notice cr-moderation-notice--unmute" role="status">
          <div>
            <span>{ct("cr_mod_unmute_invitation")}</span>
            {videoModerationControls.unmuteError && <p role="alert">{ct("cr_mod_unmute_failed")}</p>}
          </div>
          <div className="cr-moderation-notice__actions">
            <button
              type="button"
              className="cr-moderation-notice__accept"
              disabled={videoModerationControls.unmuting}
              onClick={videoModerationControls.acceptUnmute}
            >
              {ct("cr_mod_unmute_accept")}
            </button>
            <button type="button" className="cr-moderation-notice__decline" onClick={videoModerationControls.dismissUnmuteRequest}>
              {ct("cr_mod_unmute_decline")}
            </button>
          </div>
        </div>
      )}

      {!isTeacher && videoModerationControls.learnerNotice && (
        <div className="cr-moderation-notice" role="status">
          <span>
            {t(
              moderationDict,
              videoModerationControls.learnerNotice === "video"
                ? "classroom_moderation_camera_stopped"
                : "classroom_moderation_muted"
            )}
          </span>
          <button
            type="button"
            className="cr-moderation-notice__close"
            onClick={videoModerationControls.dismissLearnerNotice}
            aria-label={t(moderationDict, "classroom_moderation_dismiss")}
          >
            ×
          </button>
        </div>
      )}

      {isTeacher && (
        <ClassroomTimeWarningClock
          startedAt={sessionStartedAt}
          endAt={session?.endAt}
          locale={locale}
        />
      )}

      {shareStartError && (
        <div className="cr-moderation-notice" role="alert">
          {ct("cr_stage_start_failed")}
        </div>
      )}

      <ClassroomScreenShareConfirmModal
        isOpen={showScreenShareConfirm}
        onConfirm={confirmStartScreenShare}
        onCancel={() => setShowScreenShareConfirm(false)}
      />

      {/* Late-Join Banner (learner only, when joining mid-session) */}
      {showLateJoinBanner && !isTeacher && (
        <ClassroomLateJoinBanner
          elapsedMinutes={lateJoinElapsedMinutes}
          currentResourceTitle={resource?.title || resource?.name || null}
          recentMessages={lateJoinMessages}
          onDismiss={() => setShowLateJoinBanner(false)}
          onOpenChat={() => setIsChatOpen(true)}
        />
      )}

      {/* Split classroom on desktop and in landscape. */}
      {(
        <div
          className={[
            "cr-main",
            isMobile ? `cr-main--portrait cr-main--portrait-${mobileActiveTab}` : "",
            isStackedTablet ? "cr-main--stacked" : "",
            isDragging ? "cr-main--dragging" : "",
            screenShare.isSomeoneSharing ? "cr-main--sharing" : "",
            isChatOpen ? "cr-main--chat-open" : "",
          ]
            .filter(Boolean)
            .join(" ")}
          ref={containerRef}
        >
          {/* Left Panel: Video + Chat */}
          <aside
            className={`cr-panel cr-panel--left${isPanelClosed ? " cr-panel--closed" : ""}`}
            style={{ width: `${leftPanelWidth}%` }}
          >
            {isCompactLandscape && headerBar}
            <div
              className={`cr-video-container ${videoLayoutClass}`}
              data-session-type={isGroup ? "group" : "one-on-one"}
              data-participant-count={videoParticipantCount}
            >
              <div className="cr-video-target" ref={attachVideoHost} />
            </div>
            {isCompactLandscape && controlBar}

          </aside>

          {/* Drag Handle */}
          <div
            ref={dividerRef}
            className={[
              "cr-divider",
              isDragging ? "cr-divider--active" : "",
              !canResizePanels ? "cr-divider--disabled" : "",
              isPanelClosed ? "cr-divider--closed" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onKeyDown={handleDividerKeyDown}
            role="separator"
            aria-orientation="vertical"
            aria-label={ct("cr_resize")}
            title={isPanelClosed ? ct("cr_panel_show") : undefined}
            aria-disabled={!canResizePanels}
            aria-valuemin={canClosePanel ? 0 : MIN_SPLIT_PERCENT}
            aria-valuemax={MAX_SPLIT_PERCENT}
            aria-valuenow={isPanelClosed ? 0 : Math.round(leftPanelWidth)}
            aria-valuetext={isPanelClosed
              ? ct("cr_panel_closed")
              : ct("cr_resize_value", { n: Math.round(leftPanelWidth) })}
            tabIndex={canResizePanels ? 0 : -1}
          >
            <div className="cr-divider__handle">
              {isPanelClosed ? <ChevronRight size={16} aria-hidden="true" /> : (
                <>
                  <span></span>
                  <span></span>
                  <span></span>
                </>
              )}
            </div>
          </div>

          {/* Right Panel: Content Viewer */}
          <section
            className="cr-panel cr-panel--right"
            style={{ width: `${isPanelClosed ? 100 : 100 - leftPanelWidth}%` }}
          >
            <div className="cr-content-viewer" data-lenis-prevent>
              {screenShare.isSomeoneSharing && (
                <ClassroomScreenStage
                  stream={screenShare.stream}
                  isTeacher={isTeacher}
                  sharerName={screenShare.sharerName}
                />
              )}
              {resourceWorkspace}
            </div>
          </section>
        </div>
      )}

      {/* Chat pops up over the lesson from the chat control and slides back
          when closed. It never resizes the video or the lesson. */}
      {(
        <aside
          id="classroom-chat-drawer"
          ref={chatDrawerRef}
          className={`cr-chat-drawer ${isMobile ? "cr-chat-drawer--portrait" : ""} ${isChatVisible ? "cr-chat-drawer--open" : ""}`}
          aria-hidden={!isChatVisible}
          aria-label={ct("cr_conversation")}
          inert={!isChatVisible}
          onKeyDown={handleChatKeyDown}
          data-lenis-prevent
        >
          <div className="cr-chat-drawer__panel" tabIndex={-1}>
            <header className="cr-chat-drawer__header">
              <div className="cr-chat-drawer__title">
                <MessageSquare size={16} aria-hidden="true" />
                <span>{ct("cr_conversation")}</span>
              </div>
              <span className="cr-chat-drawer__context">
                {isGroup ? ct("cr_group_thread") : ct("cr_private_thread")}
              </span>
              {!isMobile && (
                <button
                  type="button"
                  className="cr-chat-drawer__close"
                  onClick={closeChat}
                  aria-label={ct("cr_close_chat")}
                  title={ct("cr_close_chat")}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </header>
            <ClassroomChat
              classroomChannel={classroomChannel}
              sessionId={sessionId}
              isTeacher={isTeacher}
              teacherName={teacherName}
              learnerName={isTeacher ? learnerName : userName}
              isOpen={isChatVisible}
              onUnreadCountChange={setChatUnreadCount}
              allLearnerNames={allLearnerNames}
              chatParticipants={chatParticipants}
              currentUserId={localUserId}
              isGroup={isGroup}
              locale={locale}
            />
          </div>
        </aside>
      )}

      {/* Full classroom controls in the split layout. */}
      {!isCompactLandscape && !isMobile && controlBar}

      {/* Tabbed layout for portrait phones and narrow tablets. */}
      {isMobile && (
        <MobileClassroomLayout
          activeTab={mobileActiveTab}
          onTabChange={setMobileActiveTab}
          isTeacher={isTeacher}
          onOpenPicker={() => setIsPickerOpen(true)}
          onOpenParticipants={() => setShowParticipantList(true)}
          chatUnreadCount={chatUnreadCount}
          hasResource={!!resource}
          isHandRaised={isHandRaised}
          toggleHand={toggleHand}
          captionsEnabled={captionsEnabled}
          captionsSupported={captionsSupported}
          onToggleCaptions={toggleCaptions}
          micMuted={localAudioMuted}
          cameraMuted={localVideoMuted}
          callReady={callControlsReady}
          deviceProblems={deviceProblems}
          onToggleMic={callOnMeet ? undefined : handleToggleMic}
          onToggleCamera={callOnMeet ? undefined : handleToggleCamera}
          moreAction={controlBar}
          chromeOnly
        />
      )}

      {videoHost && createPortal(
        callOnMeet ? (
          <ClassroomMeetPanel
            backup={backupMeeting}
            isTeacher={isTeacher}
            sessionId={sessionId}
            onReturn={isMobile && !isCompactLandscape ? undefined : () => setIsBackupDialogOpen(true)}
          />
        ) : <>
          <PrepVideoCall
            key="classroom-call"
            roomId={sessionId}
            userName={userName}
            isTeacher={isTeacher}
            isGroup={isGroup}
            onModerationStateChange={handleVideoModerationChange}
            onConnectionStateChange={handleVideoConnectionState}
            onAudioMuteChange={handleAudioMuteChange}
            onVideoMuteChange={handleVideoMuteChange}
            onParticipantCountChange={handleVideoParticipantCountChange}
            onDeviceProblemChange={setDeviceProblems}
            initialDeviceProblems={initialDeviceProblems}
            isClassroomLinkQuiet={classroomChannel?.isLinkQuiet}
            getClassroomLinkHeardAt={classroomChannel?.getLinkHeardAt}
            askPeerAboutCall={peerCallCheck.askPeer}
            getPeerCallAnswer={peerCallCheck.getPeerAnswer}
            suspendTileViewLock={false}
            locale={locale}
          />
          <ClassroomRaiseHandOverlay
            raisedHands={raisedHands}
            isTeacher={isTeacher}
            onLowerHand={lowerHand}
          />
          <ClassroomCaptionsOverlay captions={captions} />
        </>,
        videoHost,
        'classroom-video'
      )}

      <ClassroomResourcePickerModal
        isOpen={isPickerOpen}
        setIsPickerOpen={setIsPickerOpen}
        isTeacher={isTeacher}
        mainRef={containerRef}
        sheetOnly={isMobile || isCompactLandscape || isStackedTablet}
        tracks={tracks}
        resourcesById={resourcesById}
        uploadedMaterials={uploadedMaterials}
        maxPdfBytes={maxPdfBytes}
        onUploadPdf={handleUploadPdf}
        canUploadPdf={session?.status === "scheduled" || session?.status === "completed"}
        selectedResourceId={selectedResourceId}
        onShare={handleShareMaterial}
        onUndoShare={handleUndoShare}
        isGroup={isGroup}
        learnerName={learnerName}
        learnerId={getParticipantId(learners[0])}
        sessionId={sessionId}
      />

      <ClassroomParticipantsModal
        show={showParticipantList}
        setShowParticipantList={setShowParticipantList}
        participantCount={participantCount}
        capacity={capacity}
        locale={locale}
        teacherName={teacherName}
        teacherUserId={session?.teacherId ?? session?.teacher?.id ?? null}
        learners={learners}
        buildDisplayName={buildDisplayName}
        isTeacher={isTeacher}
        identities={videoModerationControls.identities}
        selfInCall={Boolean(videoModeration.localParticipantId)}
        viewerUserId={localUserId}
        raisedHands={raisedHands}
        videoParticipants={videoModeration.participants}
        videoControlsReady={videoModeration.ready}
        isClassroomLocked={isClassroomLocked}
        moderationNotice={moderationNotice}
        onMuteAll={() => applyModerationResult(videoModerationControls.muteAll())}
        onAskAllToUnmute={() => applyModerationResult(videoModerationControls.askAllToUnmute())}
        onStopAllVideo={() => applyModerationResult(videoModerationControls.stopAllVideo())}
        onMuteParticipant={(participantId, learnerUserId) =>
          applyModerationResult(
            videoModerationControls.muteParticipant(participantId, learnerUserId)
          )
        }
        onAskToUnmute={(participantId, learnerUserId) =>
          applyModerationResult(videoModerationControls.askToUnmute(participantId, learnerUserId))
        }
        onStopParticipantVideo={(participantId, learnerUserId) =>
          applyModerationResult(
            videoModerationControls.stopParticipantVideo(participantId, learnerUserId)
          )
        }
        onPinParticipant={(participantId) =>
          runVideoModerationAction("pinParticipant", participantId)
        }
        onRemoveParticipant={handleRemoveParticipant}
        onLowerHand={lowerHand}
        onToggleClassroomLock={handleToggleClassroomLock}
      />

      <ClassroomLeaveConfirm
        isTraining={isTraining}
        isAdmin={session?.isAdmin === true}
        show={showLeaveConfirm}
        setShowLeaveConfirm={setShowLeaveConfirm}
        prefix={prefix}
        sessionId={sessionId}
        isTeacher={isTeacher}
        startedAt={sessionStartedAt}
        endAt={session?.endAt}
        locale={locale}
        participantLabel={leaveParticipantLabel}
        resourceLabel={leaveResourceLabel}
        onLeaveCall={leaveCall}
        canEndForAll={isTeacher && !isTraining}
        sessionStartAt={session?.startAt}
        classroomChannel={classroomChannel}
      />

      {isTeacher && (
        <ClassroomBackupDialog
          open={isBackupDialogOpen}
          onClose={() => setIsBackupDialogOpen(false)}
          backup={backupMeeting}
          mover={backupMover}
        />
      )}

      {deviceHelpProblem && (
        <div
          className="cr-device-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cr-device-dialog-title"
          dir={locale === "ar" ? "rtl" : "ltr"}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeDeviceHelp();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") closeDeviceHelp();
          }}
        >
          <div className="cr-device-dialog__panel" ref={deviceDialogRef} tabIndex={-1}>
            <ClassroomDeviceGuide
              problem={deviceHelpProblem}
              env={mediaEnvironment}
              onRetry={handleDeviceHelpRetry}
              retrying={deviceHelp.retrying}
              feedback={deviceHelp.feedback}
              onClose={closeDeviceHelp}
              closeLabelKey={deviceHelpProblem.cause === "missing" && deviceHelpProblem.kind === "video" ? "cr_fix_action_no_camera" : "cr_fix_action_close"}
              headingId="cr-device-dialog-title"
            />
          </div>
        </div>
      )}

      <ClassroomSessionEndedNotice
        classroomChannel={classroomChannel}
        isTeacher={isTeacher}
        prefix={prefix}
        sessionId={sessionId}
        onLeaveCall={leaveCall}
      />
    </div>
  );
}

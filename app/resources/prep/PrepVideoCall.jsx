// app/resources/prep/PrepVideoCall.jsx
"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";
import { buildJitsiOptions, fetchClassroomVideoAccess, JITSI_DOMAIN } from "@/lib/jitsiConfig";
import { loadJitsiScript } from "@/lib/loadJitsiScript.mjs";
import { monitorClassroomConnection } from "@/lib/classroomConnectionMonitor.mjs";
import { normalizeContentSharingIds } from "@/lib/classroomScreenShare.mjs";
import {
  classifyCallError,
  isVideoAccessRetryable,
  leaveJitsiCall,
  nextRejoinDelay,
  readMediaChoice,
  REJOIN_RESET_MS,
  saveMediaChoice,
  wasLocalParticipantKicked,
} from "@/lib/classroomCallSession.mjs";
import { takeClassroomJoin, watchClassroomMedia } from "@/lib/classroomMedia.mjs";
import { isBridgeTrialLesson } from "@/lib/classroomRouteTrial.mjs";
import { causeFromJitsiError, currentEnvironment, diagnoseMedia } from "@/lib/mediaAccess.mjs";
import api from "@/lib/api";
import { getDictionary, t } from "@/app/i18n";

// The Jitsi call lives in a cross-origin iframe (meet.speexify.com). Its
// document cannot be styled or inspected from here, so every layout decision
// goes through the documented iframe API (commands + events) only.

// Everyone (teacher and learners, 1:1 and group) joins with microphone and
// camera on, so lessons start without "can you hear me?" / "turn on your
// camera". People can still mute themselves, and the teacher can mute all;
// a choice made during the lesson then survives a reconnect or page reload
// (see readMediaChoice), so nobody's microphone comes back on by itself.
const START_WITH_AUDIO_MUTED = false;
const START_WITH_VIDEO_MUTED = false;
// Jitsi also reports "muted" while a call is being torn down. A change only
// counts as a choice once the call has stayed up this long after it.
const MEDIA_CHOICE_SETTLE_MS = 800;
const RESTORED_NOTICE_MS = 3000;

function PrepVideoCall({
  roomId,
  userName,
  isTeacher,
  isGroup = false,
  onLocalScreenShareChange,
  onContentSharingChange,
  onModerationStateChange,
  onConnectionStateChange,
  onAudioMuteChange,
  onVideoMuteChange,
  onParticipantCountChange,
  onDeviceProblemChange,
  // Found on the ready check: { audio: cause|null, video: cause|null }. Those
  // devices start off (rather than failing again in the call) and keep their
  // warning until the person fixes them.
  initialDeviceProblems = null,
  isClassroomLinkQuiet,
  getClassroomLinkHeardAt,
  askPeerAboutCall,
  getPeerCallAnswer,
  suspendTileViewLock = false,
  locale = "en",
}) {
  const containerRef = useRef(null);
  const apiRef = useRef(null);
  const [mediaHeight, setMediaHeight] = useState(720);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [joinDelayed, setJoinDelayed] = useState(false);
  // Closed here because the lesson was opened somewhere else.
  const [openedElsewhere, setOpenedElsewhere] = useState(false);
  const [rejoining, setRejoining] = useState(false);
  const [connection, setConnection] = useState("connecting");
  const [interruptedNames, setInterruptedNames] = useState([]);
  const [showRestored, setShowRestored] = useState(false);
  const [deviceNotice, setDeviceNotice] = useState(null);
  const [sessionAudioMuted, setSessionAudioMuted] = useState(true);
  const [sessionVideoMuted, setSessionVideoMuted] = useState(false);
  const [activeSpeakerName, setActiveSpeakerName] = useState("");
  const [remoteParticipantCount, setRemoteParticipantCount] = useState(0);

  const jitsiParticipantsRef = useRef(new Map());
  const localParticipantIdRef = useRef(null);
  const mediaCommandVersionRef = useRef({ audio: 0, video: 0 });
  const activeSpeakerIdRef = useRef(null);
  const contentSharingIdsRef = useRef([]);
  const monitorAttemptRef = useRef(null);
  // True while this client is leaving on purpose (Reconnect, Leave, removal).
  const expectedLeaveRef = useRef(false);
  const restartingRef = useRef(false);
  const rejoinAttemptRef = useRef(0);
  // This lesson's mute choice; null until one is made.
  const mediaChoiceRef = useRef(null);
  const flushMediaChoiceRef = useRef(() => { });
  const restartByHandRef = useRef(() => { });
  // Used by the first call only: a Reconnect tries every device again.
  const initialDeviceProblemsRef = useRef(initialDeviceProblems);

  // Callbacks are read through refs so a parent re-render never rebuilds the
  // call or re-registers Jitsi listeners.
  const callbacksRef = useRef({});
  callbacksRef.current = {
    onLocalScreenShareChange,
    onContentSharingChange,
    onModerationStateChange,
    onConnectionStateChange,
    onAudioMuteChange,
    onVideoMuteChange,
    onParticipantCountChange,
    onDeviceProblemChange,
    isClassroomLinkQuiet,
    getClassroomLinkHeardAt,
    askPeerAboutCall,
    getPeerCallAnswer,
  };
  const userNameRef = useRef(userName);
  userNameRef.current = userName;
  const isTeacherRef = useRef(isTeacher);
  isTeacherRef.current = isTeacher;

  const dict = getDictionary(locale, "classroom");

  const reportCallEvent = useCallback((event, details = {}) => {
    if (!roomId || typeof window === "undefined") return;
    const payload = {
      event,
      details: { ...details, attemptId: monitorAttemptRef.current?.id,
        build: process.env.NEXT_PUBLIC_APP_VERSION,
        platform: /Android/i.test(navigator.userAgent) ? "android" : /iPhone|iPad/i.test(navigator.userAgent) ? "ios" : "desktop" },
      clientId: monitorAttemptRef.current?.id,
      sequence: monitorAttemptRef.current ? ++monitorAttemptRef.current.sequence : undefined,
      userAgent: ["media_sample", "first_audio", "first_video"].includes(event) ? "" : window.navigator?.userAgent || "",
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        devicePixelRatio: window.devicePixelRatio || 1,
      },
      online: window.navigator?.onLine !== false,
      visibility: document.visibilityState,
      occurredAt: new Date().toISOString(),
    };
    void api.post(`/sessions/${roomId}/classroom-event`, payload).catch(() => {
      // Telemetry is best-effort and must never prevent someone joining.
    });
  }, [roomId]);

  const executeJitsiCommand = useCallback((command, ...args) => {
    const current = apiRef.current;
    if (!current || typeof current.executeCommand !== "function") return false;
    try {
      current.executeCommand(command, ...args);
      return true;
    } catch (err) {
      console.warn(`Jitsi command failed: ${command}`, err);
      return false;
    }
  }, []);

  // ─────────────────────────────────────────────
  // Tile view
  //
  // The classroom shows everyone as equal tiles. Jitsi switches viewers to
  // stage view by itself when someone presents (verified with synthetic
  // callers), and the shell passes `suspendTileViewLock` while a remote share
  // is active. Resizing the panel does NOT re-issue layout commands: Jitsi
  // handles its own resizes, and re-forcing tile view on every resize caused
  // extra layout passes and quality-layer switches.
  // ─────────────────────────────────────────────
  const suspendTileViewLockRef = useRef(suspendTileViewLock);
  suspendTileViewLockRef.current = suspendTileViewLock;
  const forceTileTimeoutRef = useRef(null);

  const scheduleForceTileView = useCallback((delayMs = 150) => {
    if (forceTileTimeoutRef.current) clearTimeout(forceTileTimeoutRef.current);
    forceTileTimeoutRef.current = setTimeout(() => {
      forceTileTimeoutRef.current = null;
      if (suspendTileViewLockRef.current || contentSharingIdsRef.current.length) return;
      executeJitsiCommand("setTileView", true);
    }, Math.max(0, delayMs));
  }, [executeJitsiCommand]);

  useEffect(() => () => {
    if (forceTileTimeoutRef.current) clearTimeout(forceTileTimeoutRef.current);
  }, []);

  useEffect(() => {
    if (!apiRef.current) return;
    if (suspendTileViewLock) {
      executeJitsiCommand("setTileView", false);
    } else {
      scheduleForceTileView(0);
    }
  }, [suspendTileViewLock, executeJitsiCommand, scheduleForceTileView]);

  useEffect(() => {
    const cb = callbacksRef.current.onParticipantCountChange;
    if (typeof cb === "function") cb(Math.max(1, remoteParticipantCount + 1));
  }, [remoteParticipantCount]);

  useEffect(() => {
    const cb = callbacksRef.current.onAudioMuteChange;
    if (typeof cb === "function") cb(sessionAudioMuted);
  }, [sessionAudioMuted]);

  useEffect(() => {
    const cb = callbacksRef.current.onVideoMuteChange;
    if (typeof cb === "function") cb(sessionVideoMuted);
  }, [sessionVideoMuted]);

  // ─────────────────────────────────────────────
  // Participants, moderation and screen sharing
  // ─────────────────────────────────────────────
  const normalizeJitsiParticipant = useCallback((participant) => {
    if (!participant || typeof participant !== "object") return null;
    const id =
      participant.participantId ||
      participant.id ||
      participant.jid ||
      participant.endpointId ||
      null;
    if (!id || id === "local" || String(id) === localParticipantIdRef.current) return null;
    const displayName =
      participant.displayName ||
      participant.formattedDisplayName ||
      participant.displayname ||
      participant.name ||
      "Participant";
    return {
      id: String(id),
      displayName,
      avatarUrl: participant.avatarURL || participant.avatarUrl || "",
    };
  }, []);

  const publishContentSharing = useCallback(() => {
    const cb = callbacksRef.current.onContentSharingChange;
    if (typeof cb !== "function") return;
    const names = new Map();
    for (const [id, participant] of jitsiParticipantsRef.current) {
      names.set(id, participant.displayName);
    }
    cb({
      sharingIds: [...contentSharingIdsRef.current],
      localId: localParticipantIdRef.current,
      participants: names,
    });
  }, []);

  // Set a definite state rather than blindly toggling. The latest intent wins,
  // and a response from a disposed call must never change the replacement call.
  const setLocalMediaMuted = useCallback(async (media, wantedMuted) => {
    const current = apiRef.current;
    if (!current || !localParticipantIdRef.current) return false;
    const version = ++mediaCommandVersionRef.current[media];
    try {
      const muted = await (media === "video" ? current.isVideoMuted?.() : current.isAudioMuted?.());
      if (typeof muted !== "boolean" || current !== apiRef.current ||
          !localParticipantIdRef.current || version !== mediaCommandVersionRef.current[media]) return false;
      return muted === wantedMuted || executeJitsiCommand(media === "video" ? "toggleVideo" : "toggleAudio");
    } catch {
      return false;
    }
  }, [executeJitsiCommand]);

  const toggleLocalMedia = useCallback((media) => {
    ++mediaCommandVersionRef.current[media];
    return executeJitsiCommand(media === "video" ? "toggleVideo" : "toggleAudio");
  }, [executeJitsiCommand]);

  const publishModerationState = useCallback(() => {
    const cb = callbacksRef.current.onModerationStateChange;
    const current = apiRef.current;
    if (current && typeof current.getParticipantsInfo === "function") {
      try {
        for (const participant of current.getParticipantsInfo() || []) {
          const normalized = normalizeJitsiParticipant(participant);
          if (normalized) jitsiParticipantsRef.current.set(normalized.id, normalized);
        }
      } catch (err) {
        console.warn("Failed to read Jitsi participants", err);
      }
    }
    setRemoteParticipantCount(jitsiParticipantsRef.current.size);
    if (typeof cb !== "function") return;

    cb({
      ready: Boolean(current),
      participants: Array.from(jitsiParticipantsRef.current.values()),
      localParticipantId: localParticipantIdRef.current || null,
      actions: {
        // Native Jitsi moderation; enforced by Jitsi only when this client
        // holds the moderator role (teacher JWT). The classroom channel
        // additionally asks each learner's client to comply.
        muteAll: () => executeJitsiCommand("muteEveryone", "audio"),
        stopAllVideo: () => executeJitsiCommand("muteEveryone", "video"),
        muteLocalAudio: () => setLocalMediaMuted("audio", true),
        muteLocalVideo: () => setLocalMediaMuted("video", true),
        unmuteLocalAudio: () => setLocalMediaMuted("audio", false),
        // The compact phone layout has its own mic and camera buttons.
        toggleLocalAudio: () => toggleLocalMedia("audio"),
        toggleLocalVideo: () => toggleLocalMedia("video"),
        // After a fix: turn the device on again. The call asks the browser
        // for it once more; success clears the warning, failure reports again.
        retryLocalMedia: (media) => setLocalMediaMuted(media === "video" ? "video" : "audio", false),
        hangup: () => {
          expectedLeaveRef.current = true;
          return executeJitsiCommand("hangup");
        },
        // Resolves once the others no longer see this person in the call.
        leaveCall: () => {
          flushMediaChoiceRef.current();
          expectedLeaveRef.current = true;
          return leaveJitsiCall(apiRef.current);
        },
        // Same as the Reconnect button, for the classroom's own controls.
        restartCall: () => {
          restartByHandRef.current();
          return true;
        },
        pinParticipant: (participantId) => executeJitsiCommand("pinParticipant", participantId),
        unpinParticipant: () => executeJitsiCommand("pinParticipant", ""),
        kickParticipant: (participantId) => executeJitsiCommand("kickParticipant", participantId),
        startScreenShare: () => executeJitsiCommand("toggleShareScreen"),
        stopScreenShare: () => executeJitsiCommand("toggleShareScreen"),
        setTileViewEnabled: (enabled) => executeJitsiCommand("setTileView", Boolean(enabled)),
      },
    });
  }, [executeJitsiCommand, normalizeJitsiParticipant, setLocalMediaMuted, toggleLocalMedia]);

  const clearDominantSpeaker = useCallback(() => {
    activeSpeakerIdRef.current = null;
    setActiveSpeakerName("");
  }, []);

  const clearModerationState = useCallback(() => {
    jitsiParticipantsRef.current = new Map();
    localParticipantIdRef.current = null;
    contentSharingIdsRef.current = [];
    const cb = callbacksRef.current.onModerationStateChange;
    if (typeof cb === "function") cb({ ready: false, participants: [], actions: null });
    publishContentSharing();
    clearDominantSpeaker();
  }, [clearDominantSpeaker, publishContentSharing]);

  const getSpeakerDisplayName = useCallback((speakerId) => {
    if (!speakerId) return "";
    const id = String(speakerId);
    if (localParticipantIdRef.current && id === localParticipantIdRef.current) {
      return userNameRef.current || (isTeacherRef.current ? "Teacher" : "You");
    }
    return jitsiParticipantsRef.current.get(id)?.displayName || "Speaking";
  }, []);

  // Reconnect / Retry: leave first, so the others don't keep a frozen extra
  // tile of this person, then build the call again.
  const restartCall = useCallback(async () => {
    if (restartingRef.current) return;
    restartingRef.current = true;
    flushMediaChoiceRef.current();
    expectedLeaveRef.current = true;
    setError(null);
    setOpenedElsewhere(false);
    setIsLoading(true);
    const current = apiRef.current;
    if (current && localParticipantIdRef.current) await leaveJitsiCall(current);
    restartingRef.current = false;
    setRetryAttempt((attempt) => attempt + 1);
  }, []);
  // A person pressing the button starts a fresh set of automatic attempts.
  const restartCallByHand = useCallback(() => {
    rejoinAttemptRef.current = 0;
    void restartCall();
  }, [restartCall]);
  restartByHandRef.current = restartCallByHand;

  // Keep lesson renders from restarting the call; rebuild on explicit Retry.
  useEffect(() => {
    let cancelled = false;
    let stopMedia = () => {};
    let joinTimer;
    let rejoinTimer;
    let rejoinResetTimer;
    let removeRejoinOnline = () => { };
    let stopConnectionMonitor;
    // Set when only a rejoin (automatic or by hand) can bring the call back.
    // Never set for a network problem: Jitsi recovers from those by itself.
    let fatalConnectionFailure = false;
    let interruptedAt = 0;
    let kicked = false;
    let joined = false;
    // One ending can raise both an error and a "left" event.
    let rejoinPending = false;
    let endedForGood = false;
    expectedLeaveRef.current = false;
    mediaChoiceRef.current = readMediaChoice(roomId);
    const choiceTimers = {};
    const rememberMediaChoice = (kind, muted) => {
      window.clearTimeout(choiceTimers[kind]?.timer);
      delete choiceTimers[kind];
      if (!joined || expectedLeaveRef.current || deviceFailed[kind]) return;
      const save = () => {
        delete choiceTimers[kind];
        mediaChoiceRef.current = { ...mediaChoiceRef.current, [kind]: muted };
        saveMediaChoice(roomId, mediaChoiceRef.current);
      };
      choiceTimers[kind] = { save, timer: window.setTimeout(save, MEDIA_CHOICE_SETTLE_MS) };
    };
    const dropPendingMediaChoices = () => {
      for (const kind of Object.keys(choiceTimers)) {
        window.clearTimeout(choiceTimers[kind].timer);
        delete choiceTimers[kind];
      }
    };
    flushMediaChoiceRef.current = () => {
      for (const kind of Object.keys(choiceTimers)) {
        window.clearTimeout(choiceTimers[kind].timer);
        choiceTimers[kind].save();
      }
    };
    let heartbeatTimer;
    let monitorFailed = false;
    monitorAttemptRef.current = {
      id: globalThis.crypto?.randomUUID?.() || `call-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      sequence: 0,
    };
    const stopHeartbeat = () => { window.clearInterval(heartbeatTimer); heartbeatTimer = undefined; };
    const startHeartbeat = () => {
      if (heartbeatTimer || !joined) return;
      heartbeatTimer = window.setInterval(() => reportCallEvent("presence_heartbeat"), 20000);
    };
    const joinStartedAt = takeClassroomJoin(roomId);
    const publishConnectionState = (state) => {
      if (cancelled) return;
      setConnection(state);
      callbacksRef.current.onConnectionStateChange?.(state, { elsewhere: kicked });
    };
    const failConnection = (message, reason = "unknown", details = {}) => {
      if (cancelled) return;
      stopHeartbeat();
      monitorFailed = true;
      fatalConnectionFailure = !["media_transport_timeout", "network_offline"].includes(reason);
      window.clearTimeout(joinTimer);
      setRejoining(false);
      setIsLoading(false);
      setJoinDelayed(false);
      setError(message);
      publishConnectionState("failed");
      reportCallEvent(reason === "conference_left" ? "conference_left" : "connection_failed", {
        reason,
        elapsedMs: Date.now() - joinStartedAt,
        ...details,
      });
    };

    // The call ended although nobody here left it. Join again without asking,
    // a few times, waiting for the network first if there is none.
    const rejoinAutomatically = () => {
      if (kicked || endedForGood || expectedLeaveRef.current) return false;
      if (rejoinPending) return true;
      const delay = nextRejoinDelay(rejoinAttemptRef.current);
      if (cancelled || delay === null) return false;
      rejoinAttemptRef.current += 1;
      rejoinPending = true;
      fatalConnectionFailure = true;
      stopHeartbeat();
      window.clearTimeout(joinTimer);
      setError(null);
      setJoinDelayed(false);
      setIsLoading(false);
      setRejoining(true);
      publishConnectionState("reconnecting");
      reportCallEvent("call_rejoining", { retryAttempt: rejoinAttemptRef.current });
      rejoinTimer = window.setTimeout(() => {
        if (cancelled || kicked || endedForGood || expectedLeaveRef.current) return;
        if (window.navigator?.onLine !== false) {
          void restartCall();
          return;
        }
        const whenOnline = () => {
          removeRejoinOnline();
          if (!cancelled && !kicked && !endedForGood && !expectedLeaveRef.current) void restartCall();
        };
        window.addEventListener("online", whenOnline);
        removeRejoinOnline = () => window.removeEventListener("online", whenOnline);
      }, delay);
      return true;
    };


    // Make sure the mic and camera really start on. Jitsi can still join
    // muted (for example from a setting saved in an earlier call). A device
    // that failed or was blocked is reported separately and not retried, and
    // one turned off during this lesson stays off.
    // Each entry is false, or why the device can't be used (see
    // lib/mediaAccess.mjs), so the buttons can open the right fix.
    const knownProblems = initialDeviceProblemsRef.current || {};
    initialDeviceProblemsRef.current = null;
    const deviceFailed = { audio: knownProblems.audio || false, video: knownProblems.video || false };
    const publishDeviceProblems = () => {
      if (!cancelled) {
        callbacksRef.current.onDeviceProblemChange?.({
          audio: deviceFailed.audio || null,
          video: deviceFailed.video || null,
        });
      }
    };
    const startMuted = (kind) =>
      Boolean(deviceFailed[kind]) ||
      (mediaChoiceRef.current?.[kind] ??
        (kind === "audio" ? START_WITH_AUDIO_MUTED : START_WITH_VIDEO_MUTED));
    publishDeviceProblems();
    function ensureStartedOn(jitsi) {
      const turnOn = (isMuted, kind, command) => {
        if (typeof isMuted?.then !== "function") return;
        isMuted
          .then((muted) => {
            if (cancelled || !muted || deviceFailed[kind]) return;
            executeJitsiCommand(command);
            reportCallEvent("start_unmuted", { kind });
          })
          .catch(() => { });
      };
      if (!startMuted("audio")) turnOn(jitsi.isAudioMuted?.(), "audio", "toggleAudio");
      if (!startMuted("video")) turnOn(jitsi.isVideoMuted?.(), "video", "toggleVideo");
    }

    async function init() {
      if (typeof window === "undefined") return;
      if (!roomId) return;
      if (!containerRef.current) return;

      setIsLoading(true);
      setError(null);
      setOpenedElsewhere(false);
      publishConnectionState(rejoinAttemptRef.current ? "reconnecting" : "connecting");
      setJoinDelayed(false);
      reportCallEvent("jitsi_initializing", { retryAttempt });
      joinTimer = window.setTimeout(() => {
        if (cancelled) return;
        // Permission prompts/lobby admission can legitimately take longer.
        // Keep the iframe usable and allow a later join to complete.
        setIsLoading(false);
        setJoinDelayed(true);
        setError(t(dict, "classroom_video_error_timeout"));
        reportCallEvent("join_delayed", {
          elapsedMs: Date.now() - joinStartedAt,
          retryAttempt,
        });
      }, 30000);

      setMediaHeight(720);
      reportCallEvent("join_requested");
      // The same deduplicated preload used on the classroom page. Never
      // construct the iframe until access has been granted.
      const cached = Boolean(window.JitsiMeetExternalAPI);
      const preload = loadJitsiScript(JITSI_DOMAIN).then(() => true, () => false);
      let access;
      try {
        access = await fetchClassroomVideoAccess(api, roomId);
      } catch (accessErr) {
        if (cancelled) return;
        // Only temporary failures are retried, including the initial join.
        if (isVideoAccessRetryable(accessErr) && rejoinAutomatically()) return;
        failConnection(
          t(dict, accessErr?.code === "classroom_locked" ? "classroom_video_error_locked" : "classroom_video_error_access"),
          "video_access_denied",
          { code: accessErr?.code, status: accessErr?.status }
        );
        return;
      }
      if (cancelled) return;

      try {
        reportCallEvent("access_granted", { elapsedMs: Date.now() - joinStartedAt });
        if (access.domain !== JITSI_DOMAIN || !(await preload)) await loadJitsiScript(access.domain);
        if (cancelled) return;
        reportCallEvent("iframe_start", { elapsedMs: Date.now() - joinStartedAt, stage: cached ? "cached" : "loaded" });

        const JitsiAPI = window.JitsiMeetExternalAPI;
        if (!JitsiAPI) throw new Error("JitsiMeetExternalAPI not available on window");

        const startWithAudioMuted = startMuted("audio");
        const startWithVideoMuted = startMuted("video");
        const options = buildJitsiOptions({
          roomId,
          roomName: access.roomName,
          jwt: access.jwt,
          userName: userNameRef.current,
          isTeacher: !!isTeacher,
          parentNode: containerRef.current,
          startWithAudioMuted,
          startWithVideoMuted,
          isGroup,
          useBridge: access.useBridge ?? isBridgeTrialLesson(roomId),
        });

        const jitsi = new JitsiAPI(access.domain, options);
        apiRef.current = jitsi;
        setSessionAudioMuted(startWithAudioMuted);
        setSessionVideoMuted(startWithVideoMuted);

        jitsi.addListener("videoConferenceJoined", (event) => {
          if (cancelled || kicked || expectedLeaveRef.current) return;
          joined = true;
          stopMedia();
          stopMedia = watchClassroomMedia({ jitsi, domain: access.domain, report: reportCallEvent,
            started: joinStartedAt, onQuality: setMediaHeight });
          kicked = false;
          monitorFailed = false;
          // Jitsi can rejoin by itself inside the same iframe; whatever went
          // wrong before is over.
          fatalConnectionFailure = false;
          rejoinPending = false;
          endedForGood = false;
          window.clearTimeout(rejoinTimer);
          removeRejoinOnline();
          window.clearTimeout(rejoinResetTimer);
          rejoinResetTimer = window.setTimeout(() => { rejoinAttemptRef.current = 0; }, REJOIN_RESET_MS);
          startHeartbeat();
          window.clearTimeout(joinTimer);
          setRejoining(false);
          setOpenedElsewhere(false);
          setIsLoading(false);
          setJoinDelayed(false);
          setError(null);
          try {
            const localId = event?.id || jitsi.getCurrentUserID?.();
            if (localId) localParticipantIdRef.current = String(localId);
          } catch {
            // Ignore local participant lookup failures.
          }
          // participantId is the Jitsi endpoint id; it links this classroom
          // user to the video-quality collector's per-participant summaries.
          reportCallEvent("conference_joined", {
            elapsedMs: Date.now() - joinStartedAt,
            retryAttempt,
            participantId: localParticipantIdRef.current || null,
            audioMuted: startWithAudioMuted, videoMuted: startWithVideoMuted,
            stage: jitsiParticipantsRef.current.size ? "in_call" : "waiting",
          });
          const audioMutedPromise = jitsi.isAudioMuted?.();
          if (typeof audioMutedPromise?.then === "function") {
            audioMutedPromise.then((muted) => setSessionAudioMuted(Boolean(muted))).catch(() => { });
          }
          publishModerationState();
          ensureStartedOn(jitsi);
          // Jitsi needs a short beat after join before it accepts layout
          // commands cleanly.
          scheduleForceTileView(150);
          window.setTimeout(() => {
            if (!cancelled) scheduleForceTileView(0);
          }, 900);
        });

        stopConnectionMonitor = monitorClassroomConnection(jitsi, {
          onStateChange: (state) => {
            if (fatalConnectionFailure) return;
            publishConnectionState(state);
            if (state === "reconnecting") {
              if (!interruptedAt) {
                interruptedAt = Date.now();
                reportCallEvent("media_interrupted");
              }
            } else if (interruptedAt && (state === "connected" || state === "waiting")) {
              reportCallEvent("media_restored", { elapsedMs: Date.now() - interruptedAt });
              interruptedAt = 0;
              if (state === "connected") setShowRestored(true);
            }
            if ((state === "connected" || state === "waiting") && monitorFailed && joined) {
              monitorFailed = false;
              reportCallEvent("conference_joined");
              startHeartbeat();
            }
            if (state === "waiting") {
              setError(null);
              setJoinDelayed(false);
            }
          },
          onTransportReady: () => {
            if (cancelled || fatalConnectionFailure) return;
            if (monitorFailed && joined) {
              monitorFailed = false;
              reportCallEvent("conference_joined");
              startHeartbeat();
            }
            setError(null);
            setJoinDelayed(false);
            setIsLoading(false);
          },
          onPathFailure: ({ isP2P }) => {
            // Not an error for the person: Jitsi switches or restarts paths.
            reportCallEvent("media_path_failed", { type: isP2P ? "p2p" : "bridge" });
          },
          onPeersInterrupted: (ids) => {
            if (cancelled) return;
            setInterruptedNames(ids.map((id) => jitsiParticipantsRef.current.get(id)?.displayName || ""));
          },
          isLinkQuiet: () => Boolean(callbacksRef.current.isClassroomLinkQuiet?.()),
          getLinkHeardAt: () => callbacksRef.current.getClassroomLinkHeardAt?.() || 0,
          askPeer: (id) => callbacksRef.current.askPeerAboutCall?.(id),
          getPeerAnswer: (id) => callbacksRef.current.getPeerCallAnswer?.(id) || null,
          onUnavailable: ({ reason }, { wasConnected } = {}) => {
            if (fatalConnectionFailure) return;
            failConnection(
              t(dict, wasConnected ? "classroom_video_error_dropped" : "classroom_video_error_media"),
              reason
            );
            // Preserve the iframe so a late ICE connection can still recover.
            setJoinDelayed(true);
          },
        });

        jitsi.addListener("audioMuteStatusChanged", (status) => {
          const muted = Boolean(status?.muted);
          setSessionAudioMuted(muted);
          rememberMediaChoice("audio", muted);
          if (!muted) {
            if (deviceFailed.audio) reportCallEvent("microphone_recovered");
            deviceFailed.audio = false;
            publishDeviceProblems();
            setDeviceNotice((current) => (current?.kind === "audio" ? null : current));
          }
        });

        jitsi.addListener("videoMuteStatusChanged", (status) => {
          setSessionVideoMuted(Boolean(status?.muted));
          rememberMediaChoice("video", Boolean(status?.muted));
          if (status?.muted === false) {
            if (deviceFailed.video) reportCallEvent("camera_recovered");
            deviceFailed.video = false;
            publishDeviceProblems();
            setDeviceNotice((current) => (current?.kind === "video" ? null : current));
          }
        });

        jitsi.addListener("participantJoined", (participant) => {
          const normalized = normalizeJitsiParticipant(participant);
          if (!normalized) return;
          jitsiParticipantsRef.current.set(normalized.id, normalized);
          publishModerationState();
          publishContentSharing();
        });

        jitsi.addListener("participantLeft", (participant) => {
          const id = participant?.participantId || participant?.id;
          if (!id) return;
          const normalizedId = String(id);
          jitsiParticipantsRef.current.delete(normalizedId);
          if (activeSpeakerIdRef.current === normalizedId) clearDominantSpeaker();
          publishModerationState();
          publishContentSharing();
        });

        jitsi.addListener("displayNameChange", (participant) => {
          const normalized = normalizeJitsiParticipant(participant);
          if (!normalized) return;
          jitsiParticipantsRef.current.set(normalized.id, normalized);
          if (activeSpeakerIdRef.current === normalized.id) {
            setActiveSpeakerName(getSpeakerDisplayName(normalized.id));
          }
          publishModerationState();
          publishContentSharing();
        });

        // Jitsi's own source of truth for presenters (local and remote).
        jitsi.addListener("contentSharingParticipantsChanged", (payload) => {
          contentSharingIdsRef.current = normalizeContentSharingIds(payload);
          publishContentSharing();
        });

        // If something other than a presentation flips us out of tile view
        // (a toolbar click, an internal Jitsi state change), snap back. The
        // delay lets the matching contentSharingParticipantsChanged event
        // arrive first: Jitsi emits the two within a few hundred ms.
        jitsi.addListener("tileViewChanged", (status) => {
          if (status && status.enabled === false) scheduleForceTileView(600);
        });

        jitsi.addListener("dominantSpeakerChanged", (payload) => {
          const speakerId = typeof payload === "string" ? payload : payload?.id || payload?.participantId || null;
          activeSpeakerIdRef.current = speakerId ? String(speakerId) : null;
          setActiveSpeakerName(getSpeakerDisplayName(speakerId));
        });

        jitsi.addListener("participantKickedOut", (event) => {
          if (wasLocalParticipantKicked(event)) {
            kicked = true;
            window.clearTimeout(rejoinTimer);
            removeRejoinOnline();
          }
        });
        jitsi.addListener("videoConferenceLeft", () => {
          stopMedia();
          const wasJoined = joined;
          joined = false;
          // Anything reported while leaving is teardown, not a choice.
          dropPendingMediaChoices();
          window.clearTimeout(rejoinResetTimer);
          if (cancelled || expectedLeaveRef.current) return;
          clearModerationState();
          setRemoteParticipantCount(0);
          if (endedForGood) return;
          if (kicked) {
            // Rejoining by itself would throw out the other tab or device,
            // which would then do the same, and so on.
            setOpenedElsewhere(true);
            failConnection(t(dict, "classroom_video_opened_elsewhere"), "conference_left");
            return;
          }
          if (rejoinPending || (wasJoined && rejoinAutomatically())) return;
          failConnection(t(dict, "classroom_video_error_connection"), "conference_left");
        });
        jitsi.addListener("errorOccurred", (e) => {
          if (cancelled || kicked || expectedLeaveRef.current) return;
          const { action, name, type } = classifyCallError(e);
          console.error("Jitsi error:", name || e);
          if (action === "ignore" || (fatalConnectionFailure && action !== "final")) return;
          if (action === "final") {
            window.clearTimeout(rejoinTimer);
            removeRejoinOnline();
          }
          if (action === "rejoin" && rejoinAutomatically()) return;
          const isConnection = action === "rejoin";
          endedForGood = true;
          failConnection(
            t(dict, isConnection ? "classroom_video_error_connection" : "classroom_video_error_generic"),
            isConnection ? "jitsi_connection_error" : "jitsi_fatal_error",
            { name, type }
          );
        });

        // A device the call could not start. Jitsi only says what kind of
        // error it was; the page then checks the browser's setting and the
        // device list itself, to tell "blocked in the browser" from
        // "blocked by the phone's settings" or "no camera at all".
        const onDeviceError = (kind, event) => {
          const type = event?.type || event?.name || "";
          const firstGuess = causeFromJitsiError(type);
          deviceFailed[kind] = firstGuess;
          window.clearTimeout(choiceTimers[kind]?.timer);
          delete choiceTimers[kind];
          publishDeviceProblems();
          const showNotice = (cause) => {
            // No camera at all is not an alarm: the lesson works by voice.
            if (cause === "missing" && kind === "video") {
              setDeviceNotice((current) => (current?.kind === kind ? null : current));
              return;
            }
            setDeviceNotice({
              kind,
              text: t(dict, kind === "video" ? "classroom_video_camera_unavailable" : "classroom_video_mic_unavailable"),
            });
          };
          showNotice(firstGuess);
          const environment = currentEnvironment();
          void diagnoseMedia(kind, firstGuess, { environment })
            .catch(() => firstGuess)
            .then((cause) => {
              if (cancelled) return;
              // Still failing (not fixed in the meantime): show the sharper cause.
              if (deviceFailed[kind]) {
                deviceFailed[kind] = cause;
                publishDeviceProblems();
                showNotice(cause);
              }
              reportCallEvent(kind === "video" ? "camera_error" : "microphone_error", {
                name: type || (kind === "video" ? "camera_error" : "microphone_error"),
                reason: cause,
                device: environment.label,
              });
            });
        };
        jitsi.addListener("cameraError", (event) => onDeviceError("video", event));
        jitsi.addListener("micError", (event) => onDeviceError("audio", event));

        // The iframe API reports only on/off for the local share; media
        // streams never cross the iframe boundary.
        jitsi.addListener("screenSharingStatusChanged", (status) => {
          callbacksRef.current.onLocalScreenShareChange?.(Boolean(status?.on));
        });

        publishModerationState();
      } catch (err) {
        console.error("Failed to initialize Jitsi:", err);
        clearModerationState();
        if (!cancelled) {
          failConnection(t(dict, "classroom_video_error_generic"), "initialization_error", {
            name: err?.name || "Error",
            message: err?.message || "Jitsi initialization failed",
          });
        }
      }
    }

    init();

    // Reloading or closing the tab: leave the call properly, so the others
    // don't keep a leftover tile until the video server times it out.
    const leaveOnPageHide = (event) => {
      flushMediaChoiceRef.current();
      if (event.persisted) return;
      try {
        apiRef.current?.executeCommand?.("hangup");
      } catch {
        // The page is going away; nothing else to do.
      }
    };
    window.addEventListener("pagehide", leaveOnPageHide);

    return () => {
      window.removeEventListener("pagehide", leaveOnPageHide);
      stopHeartbeat();
      stopMedia();
      if (joined && !monitorFailed) reportCallEvent("conference_left");
      cancelled = true;
      dropPendingMediaChoices();
      flushMediaChoiceRef.current = () => { };
      window.clearTimeout(joinTimer);
      window.clearTimeout(rejoinTimer);
      window.clearTimeout(rejoinResetTimer);
      removeRejoinOnline();
      setInterruptedNames([]);
      stopConnectionMonitor?.();
      try {
        callbacksRef.current.onLocalScreenShareChange?.(false);
        apiRef.current?.dispose();
      } catch (e) {
        console.warn("Error disposing Jitsi API:", e);
      }
      apiRef.current = null;
      clearModerationState();
      setRemoteParticipantCount(0);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, retryAttempt]); // Retry rebuilds only the call, preserving lesson state.

  useEffect(() => {
    if (!showRestored) return undefined;
    const timer = window.setTimeout(() => setShowRestored(false), RESTORED_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [showRestored]);

  // One short status at a time, and always whose connection it is. Without
  // it, people took the other side's frozen picture for their own problem
  // and restarted calls that were already recovering.
  const namedPeers = interruptedNames.filter(Boolean);
  const callStatus = rejoining
    ? { tone: "warn", text: t(dict, "classroom_video_rejoining") }
    : connection === "reconnecting"
      ? { tone: "warn", text: t(dict, "classroom_video_self_interrupted") }
      : interruptedNames.length
        ? {
          tone: "warn",
          text: interruptedNames.length === 1 && namedPeers.length === 1
            ? t(dict, "classroom_video_peer_interrupted").replace("{name}", namedPeers[0])
            : t(dict, "classroom_video_peers_interrupted"),
        }
        : mediaHeight < 720 && connection === "connected"
          ? { tone: "warn", text: t(dict, mediaHeight ? "cr_video_limited" : "cr_video_paused") }
        : showRestored && connection === "connected"
          ? { tone: "ok", text: t(dict, "classroom_video_restored") }
          : null;
  // Restarting only helps when the trouble is on this side.
  const offerReconnect = !isLoading && !error && (rejoining || connection === "reconnecting");

  // Keep the external call identity in sync if auth data arrives after the
  // call starts. Group learners must remain labeled as their own account.
  useEffect(() => {
    if (!userName || !apiRef.current) return;
    executeJitsiCommand("displayName", userName);
  }, [userName, executeJitsiCommand]);

  return (
    <div
      className={[
        "cr-video",
        activeSpeakerName ? "cr-video--active-speaker" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {isLoading && !error && !callStatus && (
        <div className="cr-video__loading" role="status">
          <div className="cr-video__spinner" />
          <span>{t(dict, "classroom_video_connecting")}</span>
        </div>
      )}

      {error && (
        <div className={`cr-video__error${joinDelayed ? " cr-video__error--waiting" : ""}`} role="alert">
          <span className="cr-video__error-icon" aria-hidden="true">
            <AlertTriangle size={28} />
          </span>
          <p>{error}</p>
          <button
            type="button"
            className="cr-video__retry"
            onClick={restartCallByHand}
          >
            {t(dict, openedElsewhere ? "classroom_video_use_here" : "classroom_video_retry")}
          </button>
        </div>
      )}

      {/* One column below the speaker badge and reconnect button, so notices
          never cover them or each other. */}
      <div className="cr-video__notices">
        {/* Always present, so it announces each change; empty when all is well. */}
        <div
          className={`cr-video__status${callStatus && !error ? ` cr-video__status--${callStatus.tone}` : ""}`}
          role="status"
        >
          {callStatus && !error ? callStatus.text : ""}
        </div>
        {deviceNotice && !error && <div className="cr-video__device-notice" role="status">{deviceNotice.text}</div>}
      </div>

      {offerReconnect && (
        <button
          type="button"
          className="cr-video__reconnect"
          title={t(dict, "classroom_video_reconnect_hint")}
          aria-label={t(dict, "classroom_video_reconnect")}
          onClick={restartCallByHand}
        >
          <RotateCw size={14} aria-hidden="true" />
          <span className="cr-video__reconnect-label">{t(dict, "classroom_video_reconnect")}</span>
        </button>
      )}

      <div
        ref={containerRef}
        className="cr-video__frame"
        style={{
          width: "100%",
          height: "100%",
          opacity: error && !joinDelayed ? 0.2 : 1,
          transition: "opacity 0.3s ease",
        }}
      />

      {activeSpeakerName && (
        <div className="cr-video__speaker-indicator" aria-live="polite">
          <span className="cr-video__speaker-dot" aria-hidden="true" />
          <span>{t(dict, "classroom_video_speaking").replace("{name}", activeSpeakerName)}</span>
        </div>
      )}
    </div>
  );
}

export default memo(PrepVideoCall);

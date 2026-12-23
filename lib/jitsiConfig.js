// lib/jitsiConfig.js

// Central Jitsi configuration + helpers so we don't hard-code everything
// inside the PrepVideoCall component.

import { slowVideoQuality } from "./classroomSlowConnection.mjs";

export const JITSI_DOMAIN =
  process.env.NEXT_PUBLIC_JITSI_DOMAIN || "meet.speexify.com";

/**
 * Build a stable room name based on a roomId and kind.
 * This makes it easy to add more room types later (admin/QA, etc.).
 */
export function buildJitsiRoomName(roomId, kind = "classroom") {
  const id = String(roomId || "").trim() || "unknown";
  return `speexify-${kind}-${id}`;
}

/**
 * Toolbar buttons may differ per role / environment later.
 * For now we keep them the same, but centralized here.
 */
export function getToolbarButtons({ isTeacher }) {
  // `tileview` is intentionally omitted — the classroom locks the
  // conference into a Teams-style adaptive grid so the toggle would
  // only let users break the layout for themselves.
  //
  // `desktop` is also omitted: screen sharing is driven by our own
  // control-bar button which goes through a confirmation modal,
  // role gating, and a sticky banner. Letting Jitsi's own button
  // start a share bypasses all of that.
  //
  // `microphone` and `camera` are omitted too: every layout has its own
  // always-visible buttons. Jitsi's were a second pair that hid themselves.
  // Choosing devices stays here, under `settings`.
  //
  // `fullscreen` is omitted as well: on phones it made the call cover the
  // whole screen, hiding the lesson. The classroom's own fullscreen (in the
  // More menu) enlarges the whole classroom, slides included.
  return [
    "settings",
    "select-background",
    "videoquality",
  ];
}

// Jitsi notification title keys the classroom keeps. Suppressing all of them
// hid "your microphone isn't picking up sound", noisy-mic warnings, the
// "new audio device detected" switch prompt and moderator mutes.
export const JITSI_ALLOWED_NOTIFICATIONS = Object.freeze([
  "toolbar.noAudioSignalTitle", // broken/silent microphone detected
  "toolbar.noisyAudioInputTitle", // noisy microphone detected
  "toolbar.talkWhileMutedPopup", // speaking while muted
  "notify.newDeviceAudioTitle", // offer to switch to a newly plugged-in headset
  "notify.newDeviceCameraTitle", // offer to switch to a newly plugged-in camera
  "notify.mutedRemotelyTitle", // muted by the teacher
  "notify.videoMutedRemotelyTitle", // camera stopped by the teacher
  "notify.audioUnmuteBlockedTitle",
  "notify.videoUnmuteBlockedTitle",
  "notify.noiseSuppressionFailedTitle",
  "notify.suboptimalExperienceTitle", // unsupported browser warning
  "dialog.cameraNotSendingData",
  "dialog.micNotSendingData",
  "dialog.cameraConstraintFailedError",
  "dialog.screenSharingFailedTitle",
  "dialog.tokenAuthFailed",
  "dialog.tokenAuthFailedWithReasons",
]);

/**
 * Build configOverwrite for Jitsi.
 * This is pure data and easy to tweak / test.
 */
export function buildJitsiConfigOverwrite({
  isTeacher,
  startWithAudioMuted = true,
  startWithVideoMuted = false,
  isGroup = false,
  useBridge = false,
  slowConnection = false,
} = {}) {
  return {
    // Only for lessons in the route trial (see classroomRouteTrial.mjs).
    ...(useBridge ? { p2p: { enabled: false } } : {}),

    // Core settings
    disableDeepLinking: true,

    // Jitsi's one-letter keyboard shortcuts act whenever the video has
    // focus, which it does after any click on it. A teacher typing there
    // (thinking she was in the chat or on the page) switched layouts, hid the
    // learner's tile, turned her own camera or mic off and opened panels over
    // the video: "0" shows yourself, "w" leaves the grid, "f" hides the tiles,
    // "v"/"m" camera/mic, "t"/"a"/"?" open panels. The classroom's own buttons
    // do all of this, so the shortcuts are off.
    disableShortcuts: true,
    startWithAudioMuted: Boolean(startWithAudioMuted),
    startWithVideoMuted: Boolean(startWithVideoMuted),

    // UI simplification
    disableModeratorIndicator: false,
    disableReactions: true,
    disablePolls: true,
    toolbarButtons: getToolbarButtons({ isTeacher }),
    disableAEC: false,
    disableVirtualBackground: false,
    disableAddingBackgroundImages: false,

    // Quality settings
    resolution: 720,
    constraints: {
      video: {
        height: { ideal: 720, max: 720, min: 240 },
        width: { ideal: 1280, max: 1280, min: 320 },
      },
    },

    // Jitsi asks for a quality layer from the *CSS* height of each tile and
    // ignores screen density. Its defaults (360px for SD, 720px for HD) made
    // a classroom-sized panel receive 320x180 while 720p was being sent.
    // These thresholds were verified with two synthetic callers: the same
    // 560x620 panel went from 180p to 720p received.
    videoQuality: {
      minHeightForQualityLvl: {
        [isGroup ? 180 : 120]: "standard",
        [isGroup ? 400 : 240]: "high",
      },
      ...(slowConnection ? slowVideoQuality() : {}),
    },

    // Teams-style adaptive grid: never suspend a participant's video,
    // so every tile stays populated regardless of who's speaking or
    // how the panel is resized. `enableLayerSuspension` still lets
    // the SFU drop down to a lower simulcast layer for small tiles —
    // that saves bandwidth without making tiles vanish.
    enableLayerSuspension: true,
    channelLastN: -1,

    // Always render in tile view; uniform tiles, no surprise stage flips.
    disableTileEnlargement: true,
    tileView: {
      numberOfVisibleTiles: 25,
    },
    filmstrip: {
      disableResizable: true,
      disableStageFilmstrip: true,
      disableTopPanel: true,
    },

    // Self-view must stay visible; lock the setting so a stray click
    // can't hide a learner from themselves.
    disableSelfView: false,
    disableSelfViewSettings: true,

    // Only the notices that help someone fix their own audio/video are
    // shown; everything else is handled by the classroom UI.
    notifications: JITSI_ALLOWED_NOTIFICATIONS,
    hideConferenceTimer: true,
    hideConferenceSubject: true,

    // Disable features we don't need
    enableWelcomePage: false,
    enableClosePage: false,

    // Speexify owns classroom admission, so Jitsi must not add a second
    // join gate.
    prejoinConfig: {
      enabled: false,
      hideDisplayName: true,
      hideExtraJoinButtons: ["no-audio", "by-phone"],
    },

    // Lobby settings
    enableLobbyChat: false,

    // Recording / streaming
    fileRecordingsEnabled: false,
    liveStreamingEnabled: false,

    // Etherpad
    etherpad_base: undefined,

    // Breakout rooms
    breakoutRooms: {
      hideAddRoomButton: true,
      hideAutoAssignButton: true,
      hideJoinRoomButton: true,
    },
  };
}

/**
 * Build interfaceConfigOverwrite for Jitsi.
 * Again, pure data so you can adjust by environment/role later.
 */
export function buildJitsiInterfaceConfigOverwrite({ isTeacher }) {
  return {
    APP_NAME: "Speexify Classroom",
    DEFAULT_BACKGROUND: "#0f172a",
    DEFAULT_LOCAL_DISPLAY_NAME: isTeacher ? "Teacher" : "Learner",
    DEFAULT_REMOTE_DISPLAY_NAME: "Participant",

    SHOW_JITSI_WATERMARK: false,
    SHOW_WATERMARK_FOR_GUESTS: false,
    SHOW_BRAND_WATERMARK: false,
    SHOW_POWERED_BY: false,
    SHOW_PROMOTIONAL_CLOSE_PAGE: false,
    HIDE_INVITE_MORE_HEADER: true,
    HIDE_DEEP_LINKING_LOGO: true,

    TOOLBAR_BUTTONS: getToolbarButtons({ isTeacher }),

    DISABLE_FOCUS_INDICATOR: true,
    DISABLE_DOMINANT_SPEAKER_INDICATOR: false,
    DISABLE_VIDEO_BACKGROUND: false,
    DISABLE_TRANSCRIPTION_SUBTITLES: true,

    // Filmstrip is intentionally suppressed — we're in tile view always.
    FILM_STRIP_MAX_HEIGHT: 0,
    VERTICAL_FILMSTRIP: false,
    MOBILE_APP_PROMO: false,

    // Up to 5 columns lets Jitsi pick the best grid for the panel width
    // and participant count (Teams-like adaptive grid).
    TILE_VIEW_MAX_COLUMNS: 5,
    VIDEO_LAYOUT_FIT: "both",
  };
}

/**
 * Build the full options object for JitsiMeetExternalAPI.
 * PrepVideoCall just calls this, instead of having a giant inline object.
 */
export function buildJitsiOptions({
  roomId,
  roomName: serverRoomName,
  jwt,
  userName,
  isTeacher,
  parentNode,
  devices = {},
  startWithAudioMuted = true,
  startWithVideoMuted = false,
  isGroup = false,
  useBridge = false,
  slowConnection = false,
}) {
  // The backend issues the room name (unguessable once token auth is on);
  // the id-based name is only a fallback for older backends.
  const roomName = serverRoomName || buildJitsiRoomName(roomId, "classroom");
  const selectedDevices = {
    ...(devices.audioInput ? { audioInput: devices.audioInput } : {}),
    ...(devices.audioOutput ? { audioOutput: devices.audioOutput } : {}),
    ...(devices.videoInput ? { videoInput: devices.videoInput } : {}),
  };

  return {
    roomName,
    ...(jwt ? { jwt } : {}),
    parentNode,
    width: "100%",
    height: "100%",
    userInfo: {
      displayName: userName || (isTeacher ? "Teacher" : "Learner"),
    },
    configOverwrite: buildJitsiConfigOverwrite({
      isTeacher,
      startWithAudioMuted,
      startWithVideoMuted,
      isGroup,
      useBridge,
      slowConnection,
    }),
    interfaceConfigOverwrite: buildJitsiInterfaceConfigOverwrite({ isTeacher }),
    ...(Object.keys(selectedDevices).length ? { devices: selectedDevices } : {}),
  };
}

/**
 * Ask the backend for this classroom's video room + Jitsi token. The backend
 * applies the same membership/admission rules as the classroom socket.
 * Falls back to the legacy room only when the endpoint does not exist yet
 * (404 from an older backend); any authorization failure is surfaced.
 */
export async function fetchClassroomVideoAccess(apiClient, sessionId) {
  try {
    const { data } = await apiClient.get(
      `/sessions/${encodeURIComponent(sessionId)}/video-access`
    );
    return {
      domain: data?.domain || JITSI_DOMAIN,
      roomName: data?.roomName || buildJitsiRoomName(sessionId, "classroom"),
      jwt: data?.jwt || null,
      moderator: Boolean(data?.moderator),
      ...(typeof data?.useBridge === "boolean" && { useBridge: data.useBridge }),
    };
  } catch (err) {
    if (err?.response?.status === 404) {
      return {
        domain: JITSI_DOMAIN,
        roomName: buildJitsiRoomName(sessionId, "classroom"),
        jwt: null,
        moderator: false,
      };
    }
    const error = new Error("classroom_video_access_denied");
    error.code = err?.response?.data?.code || "video_access_failed";
    error.status = err?.response?.status || 0;
    throw error;
  }
}

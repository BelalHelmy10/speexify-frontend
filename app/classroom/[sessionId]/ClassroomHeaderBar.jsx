"use client";

import { memo, useEffect, useRef, useState } from "react";
import { useSessionTiming } from "./classroomTime";
import { ChevronLeft, GraduationCap, RotateCw, UserRound, Users } from "lucide-react";
import { readSlowConnectionMode, saveSlowConnectionMode } from "@/lib/classroomSlowConnection.mjs";
import { useClassroomText } from "./classroomText";

/* ─── WS status map ───────────────────────────────────────────────────── */
const WS_STATUSES = new Set([
  "ready",
  "connecting",
  "joining",
  "awaiting_admission",
  "forbidden",
  "reconnecting",
  "error",
  "closed",
  "idle",
]);
const VIDEO_STATES = new Set(["connecting", "connected", "waiting", "reconnecting", "failed"]);

/* ─── Signal strength bars (3-bar) ────────────────────────────────────── */
const LEVEL_TO_BARS = { excellent: 3, good: 3, fair: 2, poor: 1, unknown: 0 };
const LEVEL_TO_COLOR = {
  excellent: "var(--cr-accent-success, #15803d)",
  good: "var(--cr-accent-success, #15803d)",
  fair: "var(--cr-accent-teacher, #f59e0b)",
  poor: "var(--cr-accent-danger, #ef4444)",
  unknown: "var(--cr-text-muted, #64748b)",
};

function SignalBars({ level = "unknown", size = 16 }) {
  const bars = LEVEL_TO_BARS[level] ?? 0;
  const active = LEVEL_TO_COLOR[level] || LEVEL_TO_COLOR.unknown;
  const muted = "var(--cr-border-default, #334155)";
  const h = [5, 9, 13]; // bar heights (bottom-aligned)
  const w = 3;
  const gap = 2;
  const totalW = w * 3 + gap * 2;
  const totalH = 13;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${totalW} ${totalH}`}
      fill="none"
      aria-hidden="true"
      style={{ display: "block" }}
    >
      {h.map((barH, i) => (
        <rect
          key={i}
          x={i * (w + gap)}
          y={totalH - barH}
          width={w}
          height={barH}
          rx={1}
          fill={i < bars ? active : muted}
          opacity={i < bars ? 1 : 0.3}
        />
      ))}
    </svg>
  );
}

/* ─── Connection popover ──────────────────────────────────────────────── */
function ConnectionPopover({ wsStatus, wsLabel, videoState, videoLabel, onRestartVideo, onClose }) {
  const ct = useClassroomText();
  // Only mounted after a click, so never rendered on the server.
  const [slowMode, setSlowMode] = useState(() => readSlowConnectionMode());
  const toggleSlowMode = () => {
    const next = !slowMode;
    // Without storage the new call could not read the choice.
    if (!saveSlowConnectionMode(next)) return;
    setSlowMode(next);
    // The limit is part of the call's settings, so it starts with a new call.
    // The menu stays open to show that the mode is on.
    onRestartVideo();
  };
  const tone = (ok) => `cr-conn-popover__value cr-conn-popover__value--${ok ? "ok" : "warn"}`;

  return (
    <div id="classroom-connection-details" className="cr-conn-popover">
      <div className="cr-conn-popover__title">{ct("cr_conn_details")}</div>

      <div className="cr-conn-popover__row">
        <span className="cr-conn-popover__label">{ct("cr_conn_classroom")}</span>
        <span className={tone(wsStatus === "ready")}>{wsLabel}</span>
      </div>

      <div className="cr-conn-popover__row">
        <span className="cr-conn-popover__label">{ct("cr_conn_video")}</span>
        <span className={tone(videoState === "connected" || videoState === "waiting")}>{videoLabel}</span>
      </div>

      {onRestartVideo && (
        <button
          type="button"
          role="switch"
          aria-checked={slowMode}
          aria-describedby="classroom-slow-mode-hint"
          className="cr-conn-popover__switch"
          onClick={toggleSlowMode}
        >
          <span>{ct("cr_slow_mode")}</span>
          <span className="cr-conn-popover__switch-track" aria-hidden="true" />
        </button>
      )}
      {onRestartVideo && (
        <p id="classroom-slow-mode-hint" className="cr-conn-popover__hint">{ct("cr_slow_mode_hint")}</p>
      )}

      {onRestartVideo && (
        <button type="button" className="cr-conn-popover__action" onClick={() => { onClose(); onRestartVideo(); }}>
          <RotateCw size={14} aria-hidden="true" />
          {ct("cr_restart_video")}
        </button>
      )}
    </div>
  );
}

function ClassroomHeaderBar({
  prefix,
  setShowLeaveConfirm,
  headerTitle,
  typeLabel,
  isGroup,
  countLabel,
  isTeacher,
  teacherName,
  learnerName,
  setShowParticipantList,
  wsStatus,
  videoConnectionState = "connecting",
  onRestartVideo,
  startedAt,
  endAt,
  locale = "en",
  compact = false,
}) {
  const ct = useClassroomText();
  const [showConnPopover, setShowConnPopover] = useState(false);
  const timing = useSessionTiming({ startedAt, endAt, locale });
  const wsInfo = { label: ct(`cr_ws_${WS_STATUSES.has(wsStatus) ? wsStatus : "idle"}`) };
  const videoLabel = VIDEO_STATES.has(videoConnectionState)
    ? ct(`cr_video_state_${videoConnectionState}`)
    : videoConnectionState;

  // The bars show connection state, not measured quality: the embedded call
  // reports no quality figures to this page.
  const combinedLevel =
    wsStatus === "error" || wsStatus === "closed" || videoConnectionState === "failed"
      ? "poor"
      : videoConnectionState === "reconnecting" || wsStatus === "reconnecting"
        ? "fair"
        : videoConnectionState === "connected"
          ? "good"
          : "unknown";

  const signalRef = useRef(null);
  useEffect(() => {
    if (!showConnPopover) return undefined;
    const closeOutside = (event) => {
      if (!signalRef.current?.contains(event.target)) setShowConnPopover(false);
    };
    const closeOnEscape = (event) => {
      if (event.key !== "Escape") return;
      setShowConnPopover(false);
      signalRef.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [showConnPopover]);

  const countdownWarningLevel = isTeacher ? timing.warningLevel : null;
  const displayElapsedLabel = timing.displayElapsedLabel || timing.elapsedLabel;
  const endsInClassName = [
    "cr-header__pill-timer",
    "cr-header__pill-timer--ends",
    countdownWarningLevel ? `cr-header__pill-timer--${countdownWarningLevel}` : "",
    timing.hasEnded ? "cr-header__pill-timer--ended" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <header className={`cr-header${compact ? " cr-header--compact" : ""}`}>
      {/* ── Left: Back / Leave ── */}
      <div className="cr-header__left">
        <a
          href={`${prefix}/dashboard`}
          className="cr-header__back"
          onClick={(e) => {
            e.preventDefault();
            setShowLeaveConfirm(true);
          }}
          title={ct("cr_leave_classroom")}
        >
          <ChevronLeft size={18} className="cr-flip-rtl" />
          <span className="cr-header__back-label">{ct("cr_leave")}</span>
        </a>
      </div>

      {/* ── Center: Title ── */}
      <div className="cr-header__center">
        <div className="cr-header__resource-name">
          {headerTitle} • {typeLabel}
          {isGroup ? ` • ${countLabel}` : ""}
        </div>
      </div>

      {/* ── Right: Session pill + Role badge ── */}
      <div className="cr-header__right">
        {/* Session pill: signal + elapsed + countdown clustered */}
        <div className="cr-header__session-pill">
          {/* Connection state; opens details and "Restart video" */}
          <span className="cr-header__pill-signal-wrap" ref={signalRef}>
            <button
              type="button"
              className="cr-header__pill-signal"
              onClick={() => setShowConnPopover((open) => !open)}
              aria-expanded={showConnPopover}
              aria-controls="classroom-connection-details"
              aria-label={ct("cr_conn_aria", { ws: wsInfo.label, video: videoLabel })}
              title={ct("cr_conn_details")}
            >
              <SignalBars level={combinedLevel} size={16} />
            </button>

            {showConnPopover && (
              <ConnectionPopover
                wsStatus={wsStatus}
                wsLabel={wsInfo.label}
                videoState={videoConnectionState}
                videoLabel={videoLabel}
                onRestartVideo={onRestartVideo}
                onClose={() => setShowConnPopover(false)}
              />
            )}
          </span>

          {displayElapsedLabel && (
            <span className={`cr-header__pill-timer${timing.hasEnded ? " cr-header__pill-timer--ended" : ""}`}>
              <span className="cr-header__pill-dot" />
              {displayElapsedLabel}
            </span>
          )}

          {timing.endMs && (
            <span className={endsInClassName}>
              <span className="cr-header__pill-sep">|</span>
              {timing.hasEnded ? ct("cr_ended") : timing.remainingLabel}
            </span>
          )}
        </div>

        <span
          className="cr-header__role-badge"
          data-role={isTeacher ? "teacher" : "learner"}
        >
          {isTeacher ? <UserRound size={14} /> : <GraduationCap size={14} />}
          {isTeacher ? teacherName : learnerName}
        </span>

        {isGroup && (
          <button
            type="button"
            className="cr-header__participants-btn"
            onClick={() => setShowParticipantList(true)}
            title={ct("cr_view_participants")}
          >
            <Users size={14} />
            <span>{countLabel}</span>
          </button>
        )}
      </div>
    </header>
  );
}

export default memo(ClassroomHeaderBar);

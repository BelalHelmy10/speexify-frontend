"use client";

import { Mic, MicOff, TriangleAlert, Video, VideoOff } from "lucide-react";
import { useClassroomText } from "./classroomText";

const KINDS = {
  audio: { on: Mic, off: MicOff, mute: "cr_mic_mute", unmute: "cr_mic_unmute", problem: "cr_mic_unavailable", missing: "cr_mic_missing", name: "cr_mic" },
  video: { on: Video, off: VideoOff, mute: "cr_cam_off", unmute: "cr_cam_on", problem: "cr_cam_unavailable", missing: "cr_cam_missing", name: "cr_camera" },
};

/**
 * The microphone or camera button, the same in every layout. Four states
 * that must never look alike: connecting (can't be used yet), unavailable
 * (blocked, busy or missing; pressing opens the fix for that cause), off
 * and on. `problem` is false/null or the cause from lib/mediaAccess.mjs.
 * No camera at all shows as plainly off, without the alarm.
 */
export default function ClassroomMediaButton({
  kind,
  muted,
  ready = true,
  problem = false,
  onToggle,
  className,
  offClassName,
  iconSize = 18,
  showName = false,
}) {
  const ct = useClassroomText();
  const copy = KINDS[kind];
  const state = !ready ? "connecting" : problem ? "unavailable" : muted ? "off" : "on";
  const missing = state === "unavailable" && problem === "missing";
  const label = {
    connecting: `${ct(copy.name)}: ${ct("cr_call_connecting")}`,
    unavailable: ct(missing ? copy.missing : copy.problem),
    off: ct(copy.unmute),
    on: ct(copy.mute),
  }[state];
  const Icon = state === "off" || state === "unavailable" ? copy.off : copy.on;

  return (
    <button
      type="button"
      className={[
        className,
        "cr-media-btn",
        `cr-media-btn--${state}`,
        missing ? "cr-media-btn--missing" : "",
        state === "off" ? offClassName : "",
      ].filter(Boolean).join(" ")}
      data-media={kind}
      data-state={state}
      data-problem={state === "unavailable" ? String(problem) : undefined}
      onClick={onToggle}
      disabled={!onToggle || state === "connecting"}
      aria-pressed={state === "on"}
      aria-haspopup={state === "unavailable" ? "dialog" : undefined}
      aria-label={label}
      title={label}
    >
      <span className="cr-media-btn__icon">
        <Icon size={iconSize} aria-hidden="true" />
        {state === "unavailable" && (
          <TriangleAlert className="cr-media-btn__alert" size={12} aria-hidden="true" />
        )}
      </span>
      {showName && <span className="cr-controls__btn-label cr-media-btn__name">{ct(copy.name)}</span>}
    </button>
  );
}

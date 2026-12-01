"use client";

import { Mic, MicOff, TriangleAlert, Video, VideoOff } from "lucide-react";
import { useClassroomText } from "./classroomText";

const KINDS = {
  audio: { on: Mic, off: MicOff, mute: "cr_mic_mute", unmute: "cr_mic_unmute", problem: "cr_mic_unavailable", name: "cr_mic" },
  video: { on: Video, off: VideoOff, mute: "cr_cam_off", unmute: "cr_cam_on", problem: "cr_cam_unavailable", name: "cr_camera" },
};

/**
 * The microphone or camera button, the same in every layout. Four states
 * that must never look alike: connecting (can't be used yet), unavailable
 * (blocked or missing; pressing tries again), off and on.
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
  const label = {
    connecting: `${ct(copy.name)}: ${ct("cr_call_connecting")}`,
    unavailable: ct(copy.problem),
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
        state === "off" ? offClassName : "",
      ].filter(Boolean).join(" ")}
      data-media={kind}
      data-state={state}
      onClick={onToggle}
      disabled={!onToggle || state === "connecting"}
      aria-pressed={state === "on"}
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

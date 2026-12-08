"use client";

import { useEffect, useState } from "react";
import { Clock3, X } from "lucide-react";
import { useClassroomText } from "./classroomText";

// How long each warning stays on screen before it fades away by itself.
const VISIBLE_MS = 10_000;
// Must match the fade-out transition in .cr-time-warning--leaving.
const FADE_MS = 250;

export default function ClassroomTimeWarning({ warningLevel, remainingLabel }) {
  const ct = useClassroomText();
  // The warning level that has already been shown and closed. A new level
  // (5-minute → 1-minute) shows again; the same level never comes back.
  const [closedLevel, setClosedLevel] = useState(null);
  const [leaving, setLeaving] = useState(false);

  const visible = Boolean(warningLevel) && warningLevel !== closedLevel;

  useEffect(() => {
    if (!visible) return undefined;
    setLeaving(false);
    const hideTimer = setTimeout(() => setLeaving(true), VISIBLE_MS);
    return () => clearTimeout(hideTimer);
  }, [visible, warningLevel]);

  useEffect(() => {
    if (!leaving) return undefined;
    const closeTimer = setTimeout(() => {
      setClosedLevel(warningLevel);
      setLeaving(false);
    }, FADE_MS);
    return () => clearTimeout(closeTimer);
  }, [leaving, warningLevel]);

  if (!visible) return null;

  const isHard = warningLevel === "hard";

  return (
    <div
      className={`cr-time-warning cr-time-warning--${warningLevel}${
        leaving ? " cr-time-warning--leaving" : ""
      }`}
    >
      <span
        className="sr-only"
        role="status"
        aria-live={isHard ? "assertive" : "polite"}
      >
        {isHard ? ct("cr_warn_hard_sr") : ct("cr_warn_soft_sr")}
      </span>
      <Clock3 size={16} aria-hidden="true" />
      <strong>{isHard ? ct("cr_warn_hard") : ct("cr_warn_soft")}</strong>
      <span>
        {isHard
          ? ct("cr_warn_hard_text", { time: remainingLabel })
          : ct("cr_warn_soft_text", { time: remainingLabel })}
      </span>
      <button
        type="button"
        className="cr-time-warning__close"
        aria-label={ct("cr_warn_dismiss")}
        title={ct("cr_warn_dismiss")}
        onClick={() => setLeaving(true)}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

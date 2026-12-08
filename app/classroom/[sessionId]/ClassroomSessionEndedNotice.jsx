"use client";

import { useEffect, useRef, useState } from "react";
import { Power } from "lucide-react";
import useFocusTrap from "@/hooks/useFocusTrap";
import { isPrivilegedSender } from "@/lib/classroomVideoModeration.mjs";
import { useClassroomText } from "./classroomText";

// Sent by the trainer's "End session for all". The server only relays it from
// the session's trainer or an admin.
export const SESSION_ENDED_EVENT = "SESSION_ENDED";

const REDIRECT_AFTER_MS = 4000;

/**
 * Learners: when the trainer ends the session for everyone, hang up the call,
 * say so, and move on to the lesson recap.
 */
export default function ClassroomSessionEndedNotice({ classroomChannel, isTeacher, prefix, sessionId, onLeaveCall }) {
  const ct = useClassroomText();
  const [ended, setEnded] = useState(false);
  const leaveRef = useRef(onLeaveCall);
  leaveRef.current = onLeaveCall;
  const subscribe = classroomChannel?.subscribe;
  const recapHref = `${prefix}/dashboard/sessions/${sessionId}#lesson`;
  const modalRef = useFocusTrap(ended);

  useEffect(() => {
    if (isTeacher || typeof subscribe !== "function") return undefined;
    return subscribe((msg) => {
      if (msg?.type === SESSION_ENDED_EVENT && isPrivilegedSender(msg)) setEnded(true);
    });
  }, [isTeacher, subscribe]);

  useEffect(() => {
    if (!ended) return undefined;
    Promise.resolve()
      .then(() => leaveRef.current?.())
      .catch(() => {});
    const timer = setTimeout(() => window.location.assign(recapHref), REDIRECT_AFTER_MS);
    return () => clearTimeout(timer);
  }, [ended, recapHref]);

  if (!ended) return null;

  return (
    <div className="cr-modal-overlay">
      <div
        ref={modalRef}
        className="cr-modal cr-modal--small"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="cr-session-ended-title"
        aria-describedby="cr-session-ended-text"
      >
        <div className="cr-modal__header">
          <h2 id="cr-session-ended-title" className="cr-modal__title">
            <Power size={18} />
            {ct("cr_ended_title")}
          </h2>
        </div>
        <div className="cr-modal__body">
          <p id="cr-session-ended-text" className="cr-leave-notice">{ct("cr_ended_text")}</p>
        </div>
        <div className="cr-modal__footer">
          <a href={recapHref} className="cr-button cr-button--primary">
            {ct("cr_leave_open_recap")}
          </a>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { BookOpen, CalendarClock, Clock3, LogOut, Power, Timer, Users } from "lucide-react";
import api from "@/lib/api";
import useFocusTrap from "@/hooks/useFocusTrap";
import { useClassroomText } from "./classroomText";
import { SESSION_ENDED_EVENT } from "./ClassroomSessionEndedNotice";

// Long enough for the "session ended" message to reach the others before this
// page hangs up and goes away.
const END_MESSAGE_GRACE_MS = 600;

export default function ClassroomLeaveConfirmModal({
  show,
  setShowLeaveConfirm,
  prefix,
  sessionId,
  summary,
  isTeacher,
  isTraining = false,
  isAdmin = false,
  onLeaveCall,
  // The session's trainer may also end the session for everyone.
  canEndForAll = false,
  sessionStartAt = null,
  classroomChannel = null,
}) {
  const ct = useClassroomText();
  const [isLeaving, setIsLeaving] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const [endFailed, setEndFailed] = useState(false);
  const busy = isLeaving || isEnding;
  const close = () => {
    if (busy) return;
    setEndFailed(false);
    setShowLeaveConfirm(false);
  };
  const modalRef = useFocusTrap(Boolean(show), { onEscape: close });

  if (!show) return null;

  const hasEnded = Boolean(summary?.hasEnded);
  // Only once the session has started: ending it marks it complete.
  const showEndForAll =
    canEndForAll && (!sessionStartAt || new Date(sessionStartAt).getTime() <= Date.now());

  const leaveHref = isTraining && isAdmin
    ? `${prefix}/admin`
    : isTeacher
    ? `${prefix}/dashboard`
    : `${prefix}/dashboard/sessions/${sessionId}#lesson`;

  // Hang up before the page goes away. Going straight to the next page cuts
  // the message off, and the others keep a frozen tile for about a minute.
  const handleLeave = async (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (busy) return;
    const href = event.currentTarget.href;
    setIsLeaving(true);
    try {
      await onLeaveCall?.();
    } finally {
      window.location.assign(href);
    }
  };

  // Mark the session complete (the same as on the session page), tell everyone
  // in the classroom it has ended so they hang up, then leave.
  const handleEndForAll = async () => {
    if (busy) return;
    setIsEnding(true);
    setEndFailed(false);
    try {
      await api.post(`/sessions/${sessionId}/complete`);
    } catch {
      setIsEnding(false);
      setEndFailed(true);
      return;
    }
    try {
      classroomChannel?.send?.({ type: SESSION_ENDED_EVENT });
      await new Promise((resolve) => setTimeout(resolve, END_MESSAGE_GRACE_MS));
      await onLeaveCall?.();
    } finally {
      window.location.assign(leaveHref);
    }
  };

  return (
    <div className="cr-modal-overlay" onClick={close}>
      <div
        ref={modalRef}
        className="cr-modal cr-modal--small"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cr-leave-confirm-title"
      >
        <div className="cr-modal__header">
          <h2 id="cr-leave-confirm-title" className="cr-modal__title">
            <LogOut size={18} />
            {showEndForAll ? ct("cr_leave_or_end_title") : ct("cr_leave_title")}
          </h2>
        </div>
        <div className="cr-modal__body">
          {summary?.elapsedLabel && (
            <div className="cr-leave-elapsed">
              <Timer size={20} />
              <div className="cr-leave-elapsed__text">
                <span className="cr-leave-elapsed__time">{summary.elapsedLabel}</span>
                <span className="cr-leave-elapsed__label">{ct("cr_leave_in_session")}</span>
              </div>
            </div>
          )}

          <p className="cr-leave-notice">
            {hasEnded
              ? ct("cr_leave_ended")
              : isTraining
                ? ct("cr_leave_training")
              : isTeacher
                ? ct("cr_leave_teacher")
                : ct("cr_leave_learner")}
          </p>

          {showEndForAll && (
            <p className="cr-leave-end-hint">
              <Power size={15} aria-hidden="true" />
              <span>{ct("cr_end_all_hint")}</span>
            </p>
          )}
          {endFailed && (
            <p className="cr-leave-end-error" role="alert">
              {ct("cr_end_all_failed")}
            </p>
          )}

          {summary && (
            <section className="cr-leave-summary" aria-label={ct("cr_leave_summary")}>
              <div className="cr-leave-summary__grid">
                <div className="cr-leave-summary__item">
                  <Clock3 size={14} />
                  <span>{ct("cr_leave_scheduled")}</span>
                  <strong>{summary.scheduledLabel}</strong>
                </div>
                <div className="cr-leave-summary__item">
                  <Users size={14} />
                  <span>{ct("cr_leave_participants")}</span>
                  <strong>{summary.participantLabel}</strong>
                </div>
                <div className="cr-leave-summary__item">
                  <BookOpen size={14} />
                  <span>{ct("cr_leave_resource")}</span>
                  <strong>{summary.resourceLabel}</strong>
                </div>
                {summary.statusLabel && (
                  <div className="cr-leave-summary__item">
                    <CalendarClock size={14} />
                    <span>{ct("cr_leave_status")}</span>
                    <strong>{summary.statusLabel}</strong>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
        <div className={`cr-modal__footer cr-leave-actions${showEndForAll ? " cr-leave-actions--end" : ""}`}>
          <button
            type="button"
            className="cr-button cr-button--ghost"
            onClick={close}
            disabled={busy}
          >
            {ct("cr_leave_stay")}
          </button>
          <a
            href={leaveHref}
            data-session-leave={sessionId}
            className={`cr-button ${showEndForAll ? "cr-button--danger-outline" : "cr-button--danger"}`}
            onClick={handleLeave}
            aria-disabled={busy}
          >
            {isLeaving
              ? ct("cr_leaving")
              : isTeacher ? ct("cr_leave_session") : ct("cr_leave_open_recap")}
          </a>
          {showEndForAll && (
            <button
              type="button"
              className="cr-button cr-button--danger cr-leave-actions__end"
              onClick={handleEndForAll}
              disabled={busy}
            >
              <Power size={15} aria-hidden="true" />
              {isEnding ? ct("cr_ending_all") : ct("cr_end_all")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

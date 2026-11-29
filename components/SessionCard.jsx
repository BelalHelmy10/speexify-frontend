// components/SessionCard.jsx
"use client";

import { useMemo } from "react";
import Link from "next/link";
import { formatNumber, getIntlLocale } from "@/utils/locale";

/**
 * SessionCard - Displays a session with support for both ONE_ON_ONE and GROUP types
 *
 * Props:
 * - session: Session object from API
 * - userRole: "learner" | "teacher" | "admin"
 * - onCancel: Optional callback for cancel action
 * - onJoin: Optional callback for join action
 * - locale: "en" | "ar"
 * - compact: boolean - Show compact version
 */
export default function SessionCard({
  session,
  userRole = "learner",
  currentUserId = null,
  onCancel,
  onJoin,
  locale = "en",
  timezone,
  compact = false,
}) {
  const prefix = locale === "ar" ? "/ar" : "";

  // Parse session data
  const {
    id,
    title,
    startAt,
    endAt,
    status,
    type = "ONE_ON_ONE",
    capacity,
    participantCount = 0,
    learners = [],
    teacher,
    hasFeedback,
  } = session || {};

  const isGroup = type === "GROUP";
  const isTraining = type === "TRAINING";
  const isTeacher = userRole === "teacher";
  const isAdmin = userRole === "admin";
  const managesTraining = isAdmin || (isTeacher && Number(session?.teacherId) === Number(currentUserId));
  const trainingLabel = isTeacher || isAdmin
    ? locale === "ar" ? "تدريب · بدون أجر" : "TRAINING · UNPAID"
    : locale === "ar" ? "تدريب" : "TRAINING";

  // Format dates
  const { dateStr, timeStr, endTimeStr, isToday, isPast, isUpcoming, canOpenClassroom } =
    useMemo(() => {
      const start = startAt ? new Date(startAt) : null;
      const end = endAt ? new Date(endAt) : null;
      const now = new Date();

      if (!start || isNaN(start.getTime())) {
        return {
          dateStr: "",
          timeStr: "",
          endTimeStr: "",
          isToday: false,
          isPast: false,
          isUpcoming: false,
          canOpenClassroom: false,
        };
      }

      const dateStr = start.toLocaleDateString(
        getIntlLocale(locale),
        {
          timeZone: timezone,
          weekday: "short",
          month: "short",
          day: "numeric",
        }
      );

      const timeStr = start.toLocaleTimeString(
        getIntlLocale(locale),
        {
          timeZone: timezone,
          hour: "2-digit",
          minute: "2-digit",
        }
      );

      const endTimeStr = end
        ? end.toLocaleTimeString(getIntlLocale(locale), {
          timeZone: timezone,
          hour: "2-digit",
          minute: "2-digit",
        })
        : null;

      const todayStart = new Date(now);
      todayStart.setHours(0, 0, 0, 0);
      const todayEnd = new Date(now);
      todayEnd.setHours(23, 59, 59, 999);

      const isToday = start >= todayStart && start <= todayEnd;
      const isPast = end ? end < now : start < now;
      const isUpcoming = start > now;

      // The scheduled end is informational. Members can reopen the classroom
      // after it passes, while the 15-minute early-entry guard remains.
      const joinWindowStart = new Date(start.getTime() - 15 * 60 * 1000);
      const canOpenClassroom = status !== "canceled" && now >= joinWindowStart;

      return {
        dateStr,
        timeStr,
        endTimeStr,
        isToday,
        isPast,
        isUpcoming,
        canOpenClassroom,
      };
    }, [startAt, endAt, locale, status]);

  // Status badge
  const statusConfig = useMemo(() => {
    if (status === "canceled") {
      return { label: "Canceled", className: "session-card__status--canceled" };
    }
    if (status === "completed") {
      return {
        label: "Completed",
        className: "session-card__status--completed",
      };
    }
    if (canOpenClassroom && !isPast) {
      return { label: "Live Now", className: "session-card__status--live" };
    }
    if (isToday) {
      return { label: "Today", className: "session-card__status--today" };
    }
    if (isUpcoming) {
      return { label: "Upcoming", className: "session-card__status--upcoming" };
    }
    return { label: "Scheduled", className: "session-card__status--scheduled" };
  }, [status, canOpenClassroom, isPast, isToday, isUpcoming]);

  const classroomActionLabel = isPast || status === "completed"
    ? "Open Classroom"
    : "Join Classroom";

  // Participant display
  const participantDisplay = useMemo(() => {
    if (!isGroup) return null;

    const count = participantCount || learners?.length || 0;
    const cap = capacity || "∞";

    return `${formatNumber(count, locale)}/${cap === "∞" ? cap : formatNumber(cap, locale)} participants`;
  }, [isGroup, participantCount, learners, capacity, locale]);

  // Learner names for teacher view
  const learnerNames = useMemo(() => {
    if (!learners || learners.length === 0) return "";

    const names = learners
      .slice(0, 3)
      .map((l) => l.name || l.email?.split("@")[0] || "Learner")
      .join(", ");

    if (learners.length > 3) {
      return `${names} +${formatNumber(learners.length - 3, locale)} more`;
    }
    return names;
  }, [learners, locale]);

  // Render compact version
  if (compact) {
    return (
      <div
        className={`session-card session-card--compact ${status === "canceled" ? "session-card--canceled" : ""
          }`}
      >
        <div className="session-card__compact-main">
          <div className="session-card__compact-time">
            <span className="session-card__time">{timeStr}</span>
            {endTimeStr && <span className="session-card__time-sep">–</span>}
            {endTimeStr && (
              <span className="session-card__time">{endTimeStr}</span>
            )}
          </div>

          <div className="session-card__compact-info">
            <span className="session-card__title">{title || "Session"}</span>
            {isTraining && <span className="session-card__type-badge">{trainingLabel}</span>}
            {isGroup && (
              <span className="session-card__type-badge session-card__type-badge--group">
                GROUP
              </span>
            )}
          </div>

          {canOpenClassroom && id && status !== "canceled" && (
            <a
              href={`${prefix}/classroom/${id}`}
              data-session-activity-ignore={isPast || status === "completed" ? "true" : undefined}
              className="session-card__join-btn session-card__join-btn--compact"
            >
              {isPast || status === "completed" ? "Open" : "Join"}
            </a>
          )}
        </div>
      </div>
    );
  }

  // Full card render
  return (
    <div
      className={`session-card ${status === "canceled" ? "session-card--canceled" : ""
        } ${canOpenClassroom && !isPast ? "session-card--live" : ""}`}
    >
      {/* Header */}
      <div className="session-card__header">
        <div className="session-card__header-left">
          <h3 className="session-card__title">{title || "Session"}</h3>
          <div className="session-card__badges">
            {isTraining ? (
              <span className="session-card__type-badge">🎓 {trainingLabel}</span>
            ) : isGroup ? (
              <span className="session-card__type-badge session-card__type-badge--group">
                👥 GROUP
              </span>
            ) : (
              <span className="session-card__type-badge session-card__type-badge--one-on-one">
                👤 1:1
              </span>
            )}
            <span className={`session-card__status ${statusConfig.className}`}>
              {statusConfig.label}
            </span>
          </div>
        </div>

        {hasFeedback && (
          <Link
            href={`${prefix}/dashboard/sessions/${id}/feedback`}
            className="session-card__feedback-link"
            title="View feedback"
          >
            📝
          </Link>
        )}
      </div>

      {/* Date & Time */}
      <div className="session-card__datetime">
        <div className="session-card__date">
          <span className="session-card__icon">📅</span>
          <span>{dateStr}</span>
        </div>
        <div className="session-card__time-range">
          <span className="session-card__icon">🕐</span>
          <span>
            {timeStr}
            {endTimeStr && ` – ${endTimeStr}`}
          </span>
        </div>
      </div>

      {/* Participants section */}
      <div className="session-card__participants">
        {/* Teacher info (for learner view) */}
        {!isTeacher && teacher && (
          <div className="session-card__person">
            <span className="session-card__person-icon">👨‍🏫</span>
            <span className="session-card__person-label">Teacher:</span>
            <span className="session-card__person-name">
              {teacher.name || teacher.email}
            </span>
          </div>
        )}

        {/* Learner info (for teacher view) */}
        {isTeacher && !isTraining && (
          <div className="session-card__person">
            <span className="session-card__person-icon">👨‍🎓</span>
            <span className="session-card__person-label">
              {isGroup ? "Learners:" : "Learner:"}
            </span>
            <span className="session-card__person-name">
              {learnerNames || "No learners assigned"}
            </span>
          </div>
        )}

        {/* Participant count for GROUP */}
        {(isGroup || isTraining) && (
          <div className="session-card__capacity">
            <span className="session-card__capacity-icon">👥</span>
            <span className="session-card__capacity-text">
              {participantDisplay}
            </span>
            {isGroup && capacity && participantCount >= capacity && (
              <span className="session-card__capacity-full">FULL</span>
            )}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="session-card__actions">
        {/* Join button */}
        {canOpenClassroom && id && status !== "canceled" && (
          <a
            href={`${prefix}/classroom/${id}`}
            data-session-activity-ignore={isPast || status === "completed" ? "true" : undefined}
            className="session-card__btn session-card__btn--primary"
            onClick={onJoin}
          >
            🎥 {classroomActionLabel}
          </a>
        )}

        {/* View details */}
        <Link
          href={`${prefix}/dashboard/sessions/${id}`}
          className="session-card__btn session-card__btn--secondary"
        >
          View Details
        </Link>

        {/* Cancel button (if upcoming and not canceled) */}
        {status === "scheduled" && isUpcoming && onCancel && !(isTraining && !managesTraining && participantCount <= 1) && (
          <button
            type="button"
            className="session-card__btn session-card__btn--danger"
            onClick={() => onCancel(session)}
          >
            {isTraining && !managesTraining ? "Leave training" : "Cancel"}
          </button>
        )}
      </div>
    </div>
  );
}

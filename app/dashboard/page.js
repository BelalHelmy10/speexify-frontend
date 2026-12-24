// app/dashboard/page.js
"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import useAuth from "@/hooks/useAuth";
import api, { clearCsrfToken } from "@/lib/api";
import { learnerIntakePromptsEnabled } from "@/lib/learnerIntake";
import LevelHero from "@/components/placement/LevelHero";
import DashboardTrialCard from "@/components/trial/DashboardTrialCard";
import useMyPlacement from "@/components/placement/useMyPlacement";
import { fmtInTz, fmtSessionSchedule } from "@/utils/date";
import { formatNumber, getIntlLocale } from "@/utils/locale";
import { useToast } from "@/components/ToastProvider";
import { getDictionary, t } from "@/app/i18n";
import SessionRow from "./components/SessionRow";
import BackupMoveButton from "@/components/backup/BackupMoveButton";
import PlannedMeetButtons from "@/components/backup/PlannedMeetButtons";
import { backupCopy } from "@/components/backup/backupCopy";
import BackupLinkReminder from "@/components/backup/BackupLinkReminder";
import DashboardModal from "./components/DashboardModal";
import DashboardKpiCard from "./components/DashboardKpiCard";
import PreloadVideoCall from "@/components/PreloadVideoCall";
import ImpersonationBanner from "./components/ImpersonationBanner";
import LearnerFeedbackPanel from "./components/LearnerFeedbackPanel";
import TeacherEarningsCard from "./components/TeacherEarningsCard";
import TeacherActionPanel from "./components/TeacherActionPanel";
import { groupUpcoming } from "./components/groupUpcoming";
import CurrentUnitCard from "@/components/units/CurrentUnitCard";
import useLessonUnits from "@/components/units/useLessonUnits";

// The dashboard shows the latest few; the archive has the rest, by month.
const PAST_PREVIEW_COUNT = 5;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Retry GETs that fail transiently (network error / timeout / 5xx) within a
// time budget. A definitive client error (4xx, e.g. 401/403) is rethrown right
// away — retrying won't help. This mirrors the resilient auth check so the
// dashboard survives a cold-starting backend instead of dying on attempt one.
async function withRetry(fn, { tries = 4, baseDelay = 1200, budgetMs = 30000 } = {}) {
  const deadline = Date.now() + budgetMs;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await fn();
    } catch (e) {
      const httpStatus = e?.response?.status;
      const transient = !httpStatus || httpStatus >= 500;
      const timeLeft = deadline - Date.now();
      if (!transient || attempt >= tries - 1 || timeLeft <= 0) throw e;
      await sleep(Math.min(baseDelay * 2 ** attempt, 6000, timeLeft));
    }
  }
}

const canOpenClassroom = (startAt, status, windowMins = 15) => {
  if (!startAt || String(status || "").toLowerCase() === "canceled") return false;
  const start = new Date(startAt);
  if (Number.isNaN(start.getTime())) return false;
  const early = new Date(start.getTime() - windowMins * 60 * 1000);
  return Date.now() >= early;
};

function DashboardNextActionIcon({ tone }) {
  if (tone === "live") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <polygon points="8 5 19 12 8 19 8 5" />
      </svg>
    );
  }

  if (tone === "setup") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M9 11l3 3L22 4" />
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
      </svg>
    );
  }

  if (tone === "feedback") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M21 15a4 4 0 0 1-4 4H7l-4 4V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" />
      </svg>
    );
  }

  if (tone === "progress") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M3 3v18h18" />
        <path d="M7 15l4-4 4 3 5-7" />
      </svg>
    );
  }

  if (tone === "schedule") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4" />
        <path d="M8 2v4" />
        <path d="M3 10h18" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 2l3 7 7 .5-5.4 4.6 1.7 6.9L12 17.3 5.7 21l1.7-6.9L2 9.5 9 9z" />
    </svg>
  );
}

function DashboardNextAction({ action, hidden = false }) {
  if (!action) return null;

  return (
    <section
      className={`dashboard-next-action dashboard-next-action--${action.tone}`}
      hidden={hidden}
      style={hidden ? { display: "none" } : undefined}
    >
      <div className="dashboard-next-action__icon" aria-hidden="true">
        <DashboardNextActionIcon tone={action.tone} />
      </div>

      <div className="dashboard-next-action__content">
        <div className="dashboard-next-action__topline">
          <span>{action.kicker}</span>
          {action.meta ? <strong>{action.meta}</strong> : null}
        </div>
        <h3>{action.title}</h3>
        <p>{action.body}</p>
      </div>

      <div className="dashboard-next-action__actions">
        {action.primary.external ? (
          <a href={action.primary.href} data-session-join={action.primary.sessionId} className="btn btn--primary" target="_blank" rel="noopener noreferrer">
            {action.primary.label}
          </a>
        ) : (
          <Link href={action.primary.href} className="btn btn--primary">
            {action.primary.label}
          </Link>
        )}
        {action.secondary?.map((item) => (
          <Link key={`${item.href}-${item.label}`} href={item.href} className="btn btn--ghost">
            {item.label}
          </Link>
        ))}
      </div>
    </section>
  );
}

function DashboardInner({ dict, navDict, locale, prefix }) {
  const { toast, confirmModal } = useToast();
  const router = useRouter();

  const searchParams = useSearchParams();
  const notice = searchParams.get("notice");

  const [status, setStatus] = useState(() => t(dict, "status_loading"));
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState(false);
  const { user, status: authStatus, checking, refresh } = useAuth();
  // ...

  // ─────────────────────────────────────────────
  // IMPERSONATION DETECTION
  // ─────────────────────────────────────────────
  const isImpersonating = !!user?._impersonating;
  const realAdminRole = user?._adminRole; // The actual admin's role

  // Role checks - when impersonating, use the impersonated user's role for display
  // but allow admin-level actions
  const isTeacher = user?.role === "teacher";
  const isAdmin = user?.role === "admin" && !isImpersonating; // Real admin (not impersonating)
  const isLearner = !!user && !isTeacher && !isAdmin;

  const [teachSummary, setTeachSummary] = useState({
    nextTeach: null,
    upcomingTeachCount: 0,
    taughtCount: 0,
    actionItems: null,
  });

  const [upcoming, setUpcoming] = useState([]);
  const [past, setPast] = useState([]);
  const [packs, setPacks] = useState([]);
  const [onboarding, setOnboarding] = useState(null);
  const [assessment, setAssessment] = useState(null);
  // False until the server answers, so nobody is asked to take a test they've
  // already taken while it loads or when it fails.
  const [assessmentLoaded, setAssessmentLoaded] = useState(false);
  const placement = useMyPlacement(user?.role === "learner" ? user.id : null);
  const [continueLesson, setContinueLesson] = useState(null);
  // The learner's lessons grouped into course units (current unit card).
  const lessonUnits = useLessonUnits({
    enabled: authStatus !== "checking" && (isLearner || (isImpersonating && user?.role === "learner")),
  });
  const currentUnit = lessonUnits.groups?.current || null;
  const [reschedOpen, setReschedOpen] = useState(false);
  const [reschedSession, setReschedSession] = useState(null);
  const [newStart, setNewStart] = useState("");
  const [newEnd, setNewEnd] = useState("");

  // ─────────────────────────────────────────────
  // STOP IMPERSONATION HANDLER
  // ─────────────────────────────────────────────
  const handleStopImpersonate = async () => {
    try {
      await api.post("/admin/impersonate/stop");
      clearCsrfToken();
      toast.success("Stopped viewing as user");
      // Redirect back to admin page and refresh
      router.push("/admin");
      setTimeout(() => window.location.reload(), 100);
    } catch (e) {
      toast.error(e?.response?.data?.error || "Failed to stop impersonation");
    }
  };

  const fetchSummary = useCallback(async () => {
    try {
      const res = await withRetry(() =>
        api.get("/me/summary", { params: { t: Date.now() } })
      );
      setSummary(res.data);
      setSummaryError(false);
      setStatus("");
    } catch (e) {
      setSummaryError(true);
      setStatus(e?.response?.data?.error || t(dict, "status_failed"));
    }
  }, [dict]);

  const fetchSessions = useCallback(async () => {
    try {
      const [u, p] = await Promise.all([
        withRetry(() =>
          api.get("/me/sessions", {
            params: { range: "upcoming", limit: 20, t: Date.now() },
          })
        ),
        withRetry(() =>
          api.get("/me/sessions", {
            params: { range: "past", limit: 20, t: Date.now() },
          })
        ),
      ]);

      const pickList = (payload, preferredKey) => {
        const d = payload?.data;
        if (Array.isArray(d)) return d;
        if (Array.isArray(d?.[preferredKey])) return d[preferredKey];
        if (Array.isArray(d?.sessions)) return d.sessions;
        if (Array.isArray(d?.data)) return d.data;
        return [];
      };

      setUpcoming(pickList(u, "upcoming"));
      setPast(pickList(p, "past"));
    } catch (e) {
      console.warn(
        "[dashboard] sessions fetch failed",
        e?.response?.data || e?.message || e
      );
    }
  }, []);

  const fetchPackages = useCallback(async () => {
    try {
      const { data } = await withRetry(() =>
        api.get("/me/packages", { params: { t: Date.now() } })
      );
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.items)
          ? data.items
          : [];
      setPacks(list);
    } catch (e) {
      console.warn(
        "[dashboard] packages fetch failed",
        e?.response?.data || e?.message || e
      );
    }
  }, []);

  const fetchOnboarding = useCallback(async () => {
    try {
      const { data } = await api.get("/me/onboarding", {
        params: { t: Date.now() },
      });
      setOnboarding(data || null);
    } catch { }
  }, []);

  const fetchAssessment = useCallback(async () => {
    try {
      const { data } = await api.get("/me/assessment", {
        params: { t: Date.now() },
      });
      setAssessment(data || null);
      setAssessmentLoaded(true);
    } catch { }
  }, []);

  // The newest finished lesson with a step left (review, practise, homework).
  const fetchContinueLesson = useCallback(async () => {
    try {
      const { data } = await api.get("/me/lessons/continue", {
        params: { t: Date.now() },
      });
      setContinueLesson(data?.lesson || null);
    } catch {
      setContinueLesson(null);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.all([fetchSummary(), fetchSessions(), fetchPackages()]);
  }, [fetchSummary, fetchSessions, fetchPackages]);

  useEffect(() => {
    // A verification is genuinely in progress: wait for it to settle.
    if (authStatus === "checking") return;
    // Couldn't reach the backend AND no cached user (e.g. it's cold-starting):
    // never log out for a failed check — the retry UI below handles this.
    // Bailing here whenever authStatus was "error" is what used to strand a
    // logged-in user on a blank dashboard until they manually reloaded.
    if (authStatus === "error" && !user) return;
    if (authStatus === "unauthenticated" || !user) {
      api.post("/auth/logout").catch(() => {}).finally(() => {
        window.location.replace(`${prefix}/login`);
      });
      return;
    }
    // From here a user is present (authenticated, or "error" with a still-valid
    // cached session) — load their data; the fetches retry transient failures.

    // ─────────────────────────────────────────────
    // FIXED: When impersonating, DO fetch user data (we want to see their view)
    // Only skip for real admins who are NOT impersonating
    // ─────────────────────────────────────────────
    if (isAdmin && !isImpersonating) {
      // Real admin dashboard (not impersonating) - don't use learner endpoints
      setSummary({
        nextSession: null,
        upcomingCount: 0,
        completedCount: 0,
        timezone: user?.timezone || null,
      });
      setUpcoming([]);
      setPast([]);
      setPacks([]);
      setOnboarding(null);
      setAssessment(null);
      setStatus("");
      return;
    }

    // When impersonating OR for regular learners/teachers - fetch their data
    refreshAll();

    if (isLearner || (isImpersonating && user?.role === "learner")) {
      if (learnerIntakePromptsEnabled) {
        fetchOnboarding();
        fetchAssessment();
      }
      fetchContinueLesson();
    }
  }, [
    authStatus,
    user,
    isAdmin,
    isLearner,
    isImpersonating,
    refreshAll,
    fetchOnboarding,
    fetchAssessment,
    fetchContinueLesson,
    dict,
  ]);

  useEffect(() => {
    if (!notice) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("notice");
    window.history.replaceState({}, "", url.toString());
  }, [notice]);

  // Teacher summary - fetch for teachers OR when impersonating a teacher.
  // Also reloaded when the tab comes back into view, so after-class cards
  // finished in another tab turn green and fold away without a full reload.
  const teachSummaryWanted =
    !checking && Boolean(user) && (isTeacher || (isImpersonating && user?.role === "teacher"));
  const loadTeachSummary = useCallback(() => {
    if (!teachSummaryWanted) return;
    (async () => {
      try {
        const { data } = await api.get("/teacher/summary", {
          params: { t: Date.now() },
        });
        setTeachSummary({
          nextTeach: data?.nextTeach || null,
          upcomingTeachCount: data?.upcomingTeachCount || 0,
          taughtCount: data?.taughtCount || 0,
          actionItems: data?.actionItems || null,
        });
      } catch {
        setTeachSummary({
          nextTeach: null,
          upcomingTeachCount: 0,
          taughtCount: 0,
          actionItems: null,
        });
      }
    })();
  }, [teachSummaryWanted]);

  useEffect(() => {
    loadTeachSummary();
  }, [loadTeachSummary]);

  // Keep fresh when tab regains focus / becomes visible
  useEffect(() => {
    const onFocus = () => {
      // Refresh for learners, teachers, and when impersonating
      if (!isAdmin || isImpersonating) refreshAll();
      loadTeachSummary();
    };
    const onVis = () => {
      if (document.visibilityState !== "visible") return;
      if (!isAdmin || isImpersonating) refreshAll();
      loadTeachSummary();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [refreshAll, isAdmin, isImpersonating, loadTeachSummary]);

  const handleCancel = async (s) => {
    const isGroup = String(s.type || "").toUpperCase() === "GROUP";
    const isTraining = String(s.type || "").toUpperCase() === "TRAINING";
    const canManageTraining = user?.role === "admin" || Number(s.teacherId) === Number(user?.id);
    const title =
      isTraining && !canManageTraining
        ? "Leave this training session?"
        : isGroup && !isTeacher && user?.role !== "admin"
        ? t(dict, "session_leave_title") || "Leave this group session?"
        : t(dict, "session_cancel_title") || "Cancel session?";

    const ok = await confirmModal(title);
    if (!ok) return;

    try {
      const res = await api.post(`/sessions/${s.id}/cancel`);
      const scope = res?.data?.scope;

      if (scope === "participant") {
        toast.success(
          t(dict, "session_left_success") || "You left the session."
        );
      } else if (scope === "session") {
        toast.success(
          t(dict, "session_canceled_success") || "Session canceled."
        );
      } else {
        toast.success(t(dict, "success_saved") || "Done.");
      }

      await refreshAll();
    } catch (e) {
      toast.error(e?.response?.data?.error || t(dict, "error_cancel_failed"));
    }
  };

  const openReschedule = (s) => {
    setReschedSession(s);
    const toLocalInput = (iso) => new Date(iso).toISOString().slice(0, 16);
    setNewStart(toLocalInput(s.startAt));
    setNewEnd(s.endAt ? toLocalInput(s.endAt) : "");
    setReschedOpen(true);
  };

  const submitReschedule = async () => {
    if (!reschedSession) return;
    try {
      await api.post(`/sessions/${reschedSession.id}/reschedule`, {
        startAt: new Date(newStart).toISOString(),
        endAt: newEnd ? new Date(newEnd).toISOString() : null,
      });
      setReschedOpen(false);
      setReschedSession(null);
      await refreshAll();
    } catch (e) {
      toast.error(
        e?.response?.data?.error || t(dict, "error_reschedule_failed")
      );
    }
  };

  if (authStatus === "error" && !user) {
    return (
      <div className="loading-state" role="status" aria-live="polite">
        <p>{t(dict, "status_unreachable")}</p>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => refresh()}
        >
          {t(dict, "retry")}
        </button>
      </div>
    );
  }

  // Data load failed (after retries) but the session is valid: offer a retry
  // instead of leaving the user staring at a dead/blank screen.
  if (summaryError && !summary) {
    return (
      <div className="loading-state" role="alert">
        <p>{status || t(dict, "status_failed")}</p>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => {
            setSummaryError(false);
            setStatus(t(dict, "status_loading"));
            refreshAll();
          }}
        >
          {t(dict, "retry")}
        </button>
      </div>
    );
  }

  if (status) return <p className="loading-state" role="status" aria-live="polite">{status}</p>;
  // Safety net: never render a silent blank — show the loading state instead.
  if (!summary) return <p className="loading-state" role="status" aria-live="polite">{t(dict, "status_loading")}</p>;

  const visibleNext =
    summary?.nextSession?.status === "canceled" ? null : summary?.nextSession;
  const { upcomingCount, completedCount } = summary;
  const kpiTotal = upcomingCount + completedCount;
  // Each KPI ring fills to its share of the learner's total sessions
  const kpiPct = (n) =>
    kpiTotal > 0 ? Math.round((Number(n) / kpiTotal) * 100) : 0;
  const timezone = user?.timezone || summary?.timezone;

  const joinableTeach =
    teachSummary.nextTeach &&
    canOpenClassroom(teachSummary.nextTeach.startAt, teachSummary.nextTeach.status);

  const teachingLearners = Array.isArray(teachSummary.nextTeach?.learners)
    ? teachSummary.nextTeach.learners
    : [];
  const teachingParticipantCount = Number(
    teachSummary.nextTeach?.participantCount || teachingLearners.length || 0
  );
  const teachingLearnerLabel =
    teachingParticipantCount > 1
      ? t(dict, "teaching_learner_count", { count: formatNumber(teachingParticipantCount, locale) })
      : teachingLearners[0]
        ? [teachingLearners[0].name, teachingLearners[0].email]
            .filter(Boolean)
            .join(" · ")
        : teachingParticipantCount === 1
          ? t(dict, "teaching_one_learner")
          : t(dict, "teaching_no_learner");

  const activePacks = packs.filter((p) => p.status === "active" && !p.expired);
  const totalSessions = activePacks.reduce(
    (s, p) => s + Number(p.sessionsTotal || 0),
    0
  );
  const usedSessions = activePacks.reduce(
    (s, p) => s + Number(p.sessionsUsed || 0),
    0
  );
  const remainingSessions = Math.max(0, totalSessions - usedSessions);
  const progressPct =
    totalSessions > 0
      ? Math.min(100, Math.round((remainingSessions / totalSessions) * 100))
      : 0;

  const primaryPack = activePacks[0];
  const expiryLabel = primaryPack?.expiresAt
    ? new Date(primaryPack.expiresAt).toLocaleDateString(getIntlLocale(locale))
    : null;

  const outOfCredits = remainingSessions <= 0;

  const onbComplete = onboarding?.status === "submitted" || (!!onboarding && !onboarding.status);
  const assComplete = !!assessment;
  const assNeeded = assessmentLoaded && !assessment;
  const pendingActionsCount = [!onbComplete, assNeeded].filter(
    Boolean
  ).length;

  const subtitleText = t(dict, isAdmin ? "admin_dashboard_subtitle" : "subtitle", {
    name: user?.name || user?.email || "",
  });

  // Determine if we should show learner-specific content
  const showLearnerContent =
    isLearner || (isImpersonating && user?.role === "learner");
  const showTeacherContent =
    isTeacher || (isImpersonating && user?.role === "teacher");
  const nextLearnerSession =
    visibleNext ||
    upcoming.find((s) => String(s.status || "").toLowerCase() !== "canceled");
  const nextLearnerJoinable =
    nextLearnerSession &&
    canOpenClassroom(nextLearnerSession.startAt, nextLearnerSession.status);
  const pastArchiveHref = `${prefix}/dashboard/sessions/past`;
  const pastArchiveCount = Math.max(Number(completedCount || 0), past.length);
  const latestFeedbackSession = past.find((s) => s.teacherFeedback);
  const actionSessionTitle = (session) =>
    session?.title || t(dict, "session_title_default");
  const actionSessionTime = (session) =>
    session?.startAt
      ? fmtSessionSchedule(session.startAt, session.endAt, timezone, locale).label
      : "";

  const nextAction = (() => {
    if (showTeacherContent) {
      const teachingSession = teachSummary.nextTeach;

      if (teachingSession && joinableTeach) {
        return {
          tone: "live",
          kicker: t(dict, "next_action_label"),
          meta: t(dict, "next_action_meta_live"),
          title: t(dict, "next_action_teach_join_title"),
          body: t(dict, "next_action_teach_join_body", {
            title: actionSessionTitle(teachingSession),
          }),
          primary: {
            href: `/classroom/${teachingSession.id}`,
            label: t(dict, "next_action_cta_join"),
          },
          secondary: [
            {
              href: `${prefix}/calendar`,
              label: t(dict, "next_action_secondary_calendar"),
            },
          ],
        };
      }

      if (teachingSession) {
        return {
          tone: "schedule",
          kicker: t(dict, "next_action_label"),
          meta: t(dict, "next_action_meta_next"),
          title: t(dict, "next_action_teach_prepare_title"),
          body: t(dict, "next_action_teach_prepare_body", {
            title: actionSessionTitle(teachingSession),
            time: actionSessionTime(teachingSession),
          }),
          primary: {
            href: `${prefix}/resources`,
            label: t(dict, "next_action_cta_prepare"),
          },
          secondary: [
            {
              href: `${prefix}/calendar`,
              label: t(dict, "next_action_secondary_calendar"),
            },
          ],
        };
      }

      return {
        tone: "schedule",
        kicker: t(dict, "next_action_label"),
        meta: t(dict, "next_action_meta_schedule"),
        title: t(dict, "next_action_coach_empty_title"),
        body: t(dict, "next_action_coach_empty_body"),
        primary: {
          href: `${prefix}/calendar`,
          label: t(dict, "next_action_cta_calendar"),
        },
        secondary: [
          {
            href: `${prefix}/resources`,
            label: t(dict, "next_action_secondary_resources"),
          },
        ],
      };
    }

    if (showLearnerContent) {
      // Planned on Google Meet, or moved there after a problem (Plan B).
      if (nextLearnerSession?.backupMeetingUrl && nextLearnerJoinable) {
        const planned = Boolean(nextLearnerSession.onMeet);
        return {
          tone: "live",
          kicker: t(dict, "next_action_label"),
          meta: t(dict, "next_action_meta_live"),
          title: t(dict, planned ? "next_action_join_title" : "next_action_backup_title"),
          body: t(dict, planned ? "next_action_meet_body" : "next_action_backup_body", {
            title: actionSessionTitle(nextLearnerSession),
          }),
          primary: {
            href: nextLearnerSession.backupMeetingUrl,
            label: planned ? backupCopy(locale).plannedJoin : t(dict, "next_action_cta_backup"),
            external: true,
            // Joining there is the only sign Speexify gets that they came.
            sessionId: planned ? nextLearnerSession.id : undefined,
          },
          secondary: [
            {
              href: `${prefix}/dashboard/sessions/${nextLearnerSession.id}`,
              label: t(dict, "session_view_details"),
            },
          ],
        };
      }

      if (nextLearnerSession && nextLearnerJoinable) {
        return {
          tone: "live",
          kicker: t(dict, "next_action_label"),
          meta: t(dict, "next_action_meta_live"),
          title: t(dict, "next_action_join_title"),
          body: t(dict, "next_action_join_body", {
            title: actionSessionTitle(nextLearnerSession),
          }),
          primary: {
            href: `/classroom/${nextLearnerSession.id}`,
            label: t(dict, "next_action_cta_join"),
          },
          secondary: [
            {
              href: `${prefix}/dashboard/sessions/${nextLearnerSession.id}`,
              label: t(dict, "session_view_details"),
            },
          ],
        };
      }

      if (continueLesson?.steps?.next) {
        const step = continueLesson.steps.next;
        const homework = continueLesson.steps.homework;
        const lessonUnitId = lessonUnits.groups?.lessonUnit?.[continueLesson.id];
        const lessonUnit = lessonUnits.groups?.units.find((unit) => unit.id === lessonUnitId) || null;
        return {
          tone: "feedback",
          kicker: t(dict, "next_action_label"),
          meta: lessonUnit
            ? [lessonUnit.number != null ? t(dict, "unit_number", { n: lessonUnit.number }) : null, lessonUnit.topic]
                .filter(Boolean)
                .join(" · ")
            : t(dict, "next_action_meta_lesson"),
          title: t(dict, "next_action_lesson_title"),
          body: t(dict, `next_action_lesson_${step}_body`, {
            title: actionSessionTitle(continueLesson),
            done: homework?.completed ?? 0,
            total: homework?.total ?? 0,
          }),
          primary: {
            href: `${prefix}/dashboard/sessions/${continueLesson.id}#lesson-${step}`,
            label: t(dict, `next_action_cta_lesson_${step}`),
          },
          secondary: [
            {
              href: `${prefix}/dashboard/progress`,
              label: t(dict, "next_action_secondary_progress"),
            },
          ],
        };
      }

      if (learnerIntakePromptsEnabled && !onbComplete) {
        return {
          tone: "setup",
          kicker: t(dict, "next_action_label"),
          meta: t(dict, "next_action_meta_setup"),
          title: t(dict, "next_action_onboarding_title"),
          body: t(dict, "next_action_onboarding_body"),
          primary: {
            href: `${prefix}/onboarding`,
            label: t(dict, "next_action_cta_onboarding"),
          },
          secondary: [
            ...(assNeeded
              ? [{
                  href: `${prefix}/assessment`,
                  label: t(dict, "next_action_cta_assessment"),
                }]
              : []),
            {
              href: `${prefix}/dashboard/progress`,
              label: t(dict, "next_action_secondary_progress"),
            },
          ],
        };
      }

      if (learnerIntakePromptsEnabled && assNeeded) {
        return {
          tone: "setup",
          kicker: t(dict, "next_action_label"),
          meta: t(dict, "next_action_meta_setup"),
          title: t(dict, "next_action_assessment_title"),
          body: t(dict, "next_action_assessment_body"),
          primary: {
            href: `${prefix}/assessment`,
            label: t(dict, "next_action_cta_assessment"),
          },
          secondary: [
            {
              href: `${prefix}/dashboard/progress`,
              label: t(dict, "next_action_secondary_progress"),
            },
          ],
        };
      }

      if (nextLearnerSession) {
        return {
          tone: "schedule",
          kicker: t(dict, "next_action_label"),
          meta: t(dict, "next_action_meta_next"),
          title: t(dict, "next_action_prepare_title"),
          body: t(dict, "next_action_prepare_body", {
            title: actionSessionTitle(nextLearnerSession),
            time: actionSessionTime(nextLearnerSession),
          }),
          primary: {
            href: `${prefix}/resources`,
            label: t(dict, "next_action_cta_prepare"),
          },
          secondary: [
            {
              href: `${prefix}/dashboard/sessions/${nextLearnerSession.id}`,
              label: t(dict, "session_view_details"),
            },
          ],
        };
      }

      if (latestFeedbackSession) {
        return {
          tone: "feedback",
          kicker: t(dict, "next_action_label"),
          meta: t(dict, "next_action_meta_feedback"),
          title: t(dict, "next_action_feedback_title"),
          body: t(dict, "next_action_feedback_body", {
            title: actionSessionTitle(latestFeedbackSession),
          }),
          primary: {
            href: `${prefix}/dashboard/sessions/${latestFeedbackSession.id}#lesson`,
            label: t(dict, "next_action_cta_feedback"),
          },
          secondary: [
            {
              href: `${prefix}/dashboard/progress`,
              label: t(dict, "next_action_secondary_progress"),
            },
          ],
        };
      }

      if (outOfCredits) {
        return {
          tone: "progress",
          kicker: t(dict, "next_action_label"),
          meta: t(dict, "next_action_meta_progress"),
          title: t(dict, "next_action_package_title"),
          body: t(dict, "next_action_package_body"),
          primary: {
            href: `${prefix}/packages`,
            label: t(dict, "warning_browse_packages"),
          },
          secondary: [
            {
              href: `${prefix}/dashboard/progress`,
              label: t(dict, "next_action_secondary_progress"),
            },
          ],
        };
      }

      return {
        tone: "progress",
        kicker: t(dict, "next_action_label"),
        meta: t(dict, "next_action_meta_progress"),
        title: t(dict, "next_action_progress_title"),
        body: t(dict, "next_action_progress_body"),
        primary: {
          href: `${prefix}/dashboard/progress`,
          label: t(dict, "next_action_cta_progress"),
        },
        secondary: [
          {
            href: `${prefix}/calendar`,
            label: t(dict, "next_action_secondary_calendar"),
          },
          {
            href: `${prefix}/resources`,
            label: t(dict, "next_action_secondary_resources"),
          },
        ],
      };
    }

    return {
      tone: "schedule",
      kicker: t(dict, "next_action_label"),
      meta: t(dict, "next_action_meta_admin"),
      title: t(dict, "next_action_admin_title"),
      body: t(dict, "next_action_admin_body"),
      primary: {
        href: "/admin",
        label: t(dict, "next_action_cta_admin"),
      },
      secondary: [
        {
          href: `${prefix}/calendar`,
          label: t(dict, "next_action_secondary_calendar"),
        },
      ],
    };
  })();

  return (
    <>
      {/* So the next lesson's video opens quickly, above all the first one. */}
      <PreloadVideoCall whenIdle />

      {/* ═══════════════════════════════════════════════════════════════════
          IMPERSONATION BANNER - Shows when admin is viewing as another user
          ═══════════════════════════════════════════════════════════════════ */}
      {isImpersonating && (
        <ImpersonationBanner user={user} onStop={handleStopImpersonate} />
      )}

      <div className="dashboard">
        {notice ? (
          <div
            style={{
              marginBottom: 16,
              padding: 12,
              border: "1px solid #cde8d5",
              background: "#f3fff6",
              borderRadius: 12,
            }}
          >
            {notice}
          </div>
        ) : null}

        <div className="dashboard__header">
          <div>
            <h2>{t(dict, isAdmin ? "admin_dashboard_title" : "title")}</h2>
            <p className="dashboard__subtitle">{subtitleText}</p>

            {isImpersonating && (
              <p
                style={{
                  color: "#d97706",
                  fontSize: "14px",
                  marginTop: "4px",
                  fontWeight: "500",
                }}
              >
                🔍 Admin preview mode - viewing {user?.role}&rsquo;s dashboard
              </p>
            )}
          </div>
          <div className="dashboard__header-meta">
            <time
              className="dashboard__date"
              dateTime={new Date().toISOString().slice(0, 10)}
            >
              <span className="dashboard__date-weekday">
                {new Date().toLocaleDateString(getIntlLocale(locale), { weekday: "long" })}
              </span>
              <span className="dashboard__date-main">
                {new Date().toLocaleDateString(getIntlLocale(locale), { month: "long", day: "numeric" })}
              </span>
            </time>
            {isTeacher && (
              <span className="dashboard__role-badge dashboard__role-badge--teacher">
                <svg className="dashboard__role-icon" width="13" height="13" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                  <path d="M10.394 2.08a1 1 0 00-.788 0l-7 3a1 1 0 000 1.84L5.25 8.051a.999.999 0 01.356-.257l4-1.714a1 1 0 11.788 1.838L7.667 9.088l1.94.831a1 1 0 00.787 0l7-3a1 1 0 000-1.838l-7-3zM3.31 9.397L5 10.12v4.102a8.969 8.969 0 00-1.05-.174 1 1 0 01-.89-.89 11.115 11.115 0 01.25-3.762zM9.3 16.573A9.026 9.026 0 007 14.935v-3.957l1.818.78a3 3 0 002.364 0l5.508-2.361a11.026 11.026 0 01.25 3.762 1 1 0 01-.89.89 8.968 8.968 0 00-5.35 2.524 1 1 0 01-1.4 0zM6 18a1 1 0 001-1v-2.065a8.935 8.935 0 00-2-.712V17a1 1 0 001 1z" />
                </svg>
                {t(navDict, "role_coach")}
              </span>
            )}
            {isLearner && (
              <span className="dashboard__role-badge dashboard__role-badge--learner">
                <svg className="dashboard__role-icon" width="13" height="13" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                  <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                </svg>
                {t(navDict, "role_learner")}
              </span>
            )}
            {isAdmin && (
              <span className="dashboard__role-badge dashboard__role-badge--admin">
                <svg className="dashboard__role-icon" width="13" height="13" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                  <path fillRule="evenodd" d="M2.166 4.999A11.954 11.954 0 0010 1.944 11.954 11.954 0 0017.834 5c.11.65.166 1.32.166 2.001 0 5.225-3.34 9.67-8 11.317C5.34 16.67 2 12.225 2 7c0-.682.057-1.35.166-2.001zm11.541 3.708a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                </svg>
                {t(navDict, "role_admin")}
              </span>
            )}
          </div>
        </div>

        {!showLearnerContent && (
        <nav className="dashboard__quicknav" aria-label="Dashboard navigation">
          <Link href={`${prefix}/dashboard`} className="is-active">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" />
            </svg>
            {t(dict, "quicknav_overview")}
          </Link>
          <Link href={`${prefix}/calendar`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            {t(dict, "quicknav_calendar")}
          </Link>
          {showLearnerContent && (
            <Link href={`${prefix}/dashboard/progress`}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M3 3v18h18" /><path d="M7 15l4-4 4 3 5-7" />
              </svg>
              {t(dict, "quicknav_progress")}
            </Link>
          )}
          <Link href={`${prefix}/resources`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
            </svg>
            {t(dict, "quicknav_resources")}
          </Link>
          {showTeacherContent && (
            <Link href={`${prefix}/dashboard/earnings`}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="12" cy="12" r="9" /><path d="M12 7v10M15 9.5c-.8-.8-1.8-1.2-3-1.2-1.7 0-2.8.8-2.8 2s1 1.8 2.8 2.2 2.8 1.1 2.8 2.2-1.1 2-2.8 2c-1.2 0-2.3-.4-3-1.2" />
              </svg>
              {t(getDictionary(locale, "earnings"), "eyebrow")}
            </Link>
          )}
          <Link href={`${prefix}/dashboard/notifications`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            {t(dict, "quicknav_notifications")}
          </Link>
        </nav>
        )}

        {isAdmin ? (
          <section className="dashboard-admin-command" aria-labelledby="admin-command-title">
            <div className="dashboard-admin-command__copy">
              <span className="dashboard-admin-command__eyebrow">{t(dict, "admin_dashboard_eyebrow")}</span>
              <h3 id="admin-command-title">{t(dict, "admin_dashboard_panel_title")}</h3>
              <p>{t(dict, "admin_dashboard_panel_body")}</p>
            </div>
            <div className="dashboard-admin-command__actions">
              <Link href="/admin" className="btn btn--primary">{t(dict, "admin_dashboard_open_admin")}</Link>
              <Link href={`${prefix}/calendar`} className="btn btn--ghost">{t(dict, "admin_dashboard_calendar")}</Link>
            </div>
          </section>
        ) : (
          <>
          <DashboardNextAction action={nextAction} hidden={showLearnerContent} />

        {/* A free session booked from the trial page, linked to this account */}
        {isLearner && (
          <DashboardTrialCard
            locale={locale}
            prefix={prefix}
            firstName={String(user?.name || "").trim().split(/\s+/)[0] || ""}
          />
        )}

        {/* The learner's level: the first thing they see */}
        {showLearnerContent && (
          <LevelHero
            placement={placement}
            firstName={String(user?.name || "").trim().split(/\s+/)[0] || ""}
            locale={locale}
            prefix={prefix}
          />
        )}

        <section
          className="dashboard__stats"
          aria-label={t(dict, "kpi_section_title")}
        >
          <div className="dashboard__stats-head">
            <div>
              <div className="dashboard__stats-eyebrow">
              {t(dict, isTeacher ? "teacher_kpi_section_eyebrow" : "kpi_section_eyebrow")}
              </div>
              <h3 className="dashboard__stats-title">
                {t(dict, isTeacher ? "teacher_kpi_section_title" : "kpi_section_title")}
              </h3>
            </div>
            <span className="dashboard__stats-scope">
              <span className="dashboard__stat-dot dashboard__stat-dot--green" />
              {t(dict, "kpi_section_scope")}
            </span>
          </div>

          <div className="dashboard__kpis">
            <DashboardKpiCard
              eyebrow={t(dict, "kpi_upcoming")}
              value={upcomingCount}
              locale={locale}
              tone="upcoming"
              index={0}
              icon={
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="4.5" width="18" height="16" rx="2.6" />
                  <line x1="3" y1="9.3" x2="21" y2="9.3" />
                  <line x1="8" y1="2.5" x2="8" y2="6.4" />
                  <line x1="16" y1="2.5" x2="16" y2="6.4" />
                </svg>
              }
              footer={
                <span className="dashboard__stat-status">
                  <span
                    className={`dashboard__stat-dot dashboard__stat-dot--orange${
                      upcomingCount === 0 ? " dashboard__stat-dot--pulse" : ""
                    }`}
                  />
                  <span className="dashboard__stat-status-text">
                    {upcomingCount === 0
                      ? t(dict, "kpi_foot_none_scheduled")
                      : t(dict, "kpi_foot_scheduled", { count: formatNumber(upcomingCount, locale) })}
                  </span>
                </span>
              }
            />

            <DashboardKpiCard
              eyebrow={t(dict, "kpi_completed")}
              value={completedCount}
              locale={locale}
              tone="completed"
              index={1}
              icon={
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="5 12.5 10 17.5 19 7" />
                </svg>
              }
              footer={
                <span className="dashboard__stat-status">
                  <span className="dashboard__stat-dot dashboard__stat-dot--green" />
                  <span className="dashboard__stat-status-text">
                    {t(dict, "kpi_foot_completion_rate", {
                      pct: kpiPct(completedCount),
                    })}
                  </span>
                </span>
              }
            />

            <DashboardKpiCard
              eyebrow={t(dict, "kpi_total")}
              value={kpiTotal}
              locale={locale}
              tone="total"
              index={2}
              icon={
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3.5" y="3.5" width="7" height="7" rx="1.8" />
                  <rect x="13.5" y="3.5" width="7" height="7" rx="1.8" />
                  <rect x="3.5" y="13.5" width="7" height="7" rx="1.8" />
                  <rect x="13.5" y="13.5" width="7" height="7" rx="1.8" />
                </svg>
              }
              footer={
                <>
                  <span className="dashboard__stat-status">
                    <span className="dashboard__stat-dot dashboard__stat-dot--green" />
                    <span className="dashboard__stat-status-text">
                      {t(dict, "kpi_foot_completed_count", {
                        count: formatNumber(completedCount, locale),
                      })}
                    </span>
                  </span>
                  <span className="dashboard__stat-status">
                    <span className="dashboard__stat-dot dashboard__stat-dot--orange" />
                    <span className="dashboard__stat-status-text">
                      {t(dict, "kpi_foot_upcoming_count", {
                        count: formatNumber(upcomingCount, locale),
                      })}
                    </span>
                  </span>
                </>
              }
            />
          </div>
        </section>

        {/* Two-column body: aside (plan/teacher/feedback) + main (sessions) */}
        <div className="dashboard__body">
          <aside className="dashboard__aside">

        {showTeacherContent && <TeacherEarningsCard prefix={prefix} locale={locale} />}

        {/* ═══════════════════════════════════════════════════════════════════
            FIXED: Out-of-credits warning – learners only, NOT when impersonating
            When admin is impersonating, they should see the full view without restrictions
            ═══════════════════════════════════════════════════════════════════ */}
        {showLearnerContent && outOfCredits && !isImpersonating && (
          <div
            className="panel panel--warning"
            style={{ borderLeft: "4px solid #f59e0b" }}
          >
            <div
              className="panel__badge"
              style={{ background: "#fff7ed", color: "#9a3412" }}
            >
              {t(dict, "warning_action_needed")}
            </div>
            <h3 style={{ marginTop: 8 }}>
              {t(dict, "warning_out_of_credits_title")}
            </h3>
            <p style={{ margin: "6px 0 12px", opacity: 0.9 }}>
              {t(dict, "warning_out_of_credits_body")}
            </p>
            <div className="button-row">
              <Link href={`${prefix}/packages`} className="btn btn--primary">
                {t(dict, "warning_browse_packages")}
              </Link>
            </div>
          </div>
        )}

        {/* Info banner when impersonating a user with no credits */}
        {isImpersonating && outOfCredits && showLearnerContent && (
          <div
            className="panel"
            style={{
              borderLeft: "4px solid #3b82f6",
              background: "#eff6ff",
            }}
          >
            <div
              className="panel__badge"
              style={{ background: "#dbeafe", color: "#1d4ed8" }}
            >
              Admin Info
            </div>
            <h3 style={{ marginTop: 8, color: "#1e40af" }}>
              ℹ️ This user has no remaining credits
            </h3>
            <p style={{ margin: "6px 0 12px", opacity: 0.9, color: "#1e40af" }}>
              The learner would normally see an &ldquo;out of credits&rdquo;
              warning here.
              As an admin, you can see their full dashboard.
            </p>
          </div>
        )}

        {/* Plan / packages panel – learners only (or impersonating learner) */}
        {showLearnerContent && (
          <div className="plan-card">

            {activePacks.length === 0 ? (
              /* ── No active pack ── */
              <div className="plan-card__empty">
                <div className="plan-card__empty-icon" aria-hidden="true">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
                    <polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>
                  </svg>
                </div>
                <p className="plan-card__empty-title">{t(dict, "plan_no_active")}</p>
                <p className="plan-card__empty-sub">{t(dict, "plan_no_active_body")}</p>
                <Link href={`${prefix}/packages`} className="plan-card__cta">
                  {t(dict, "plan_browse_packages")}
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                </Link>
              </div>
            ) : (
              <>
                {/* ── Header ── */}
                <div className="plan-card__top">
                  <span className="plan-card__badge">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                    {t(dict, "plan_badge") || "Your Plan"}
                  </span>
                  <h3 className="plan-card__title">
                    {primaryPack?.title || t(dict, "plan_default_title")}
                  </h3>
                  <div className="plan-card__meta">
                    {primaryPack?.minutesPerSession && (
                      <span className="plan-card__meta-item">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                        {t(dict, "plan_minutes_per_session", {
                          minutes: formatNumber(primaryPack.minutesPerSession, locale),
                        })}
                      </span>
                    )}
                    {expiryLabel && (
                      <span className="plan-card__meta-item">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                        {t(dict, "plan_expires_with_date", { date: expiryLabel })}
                      </span>
                    )}
                  </div>
                </div>

                {/* ── Sessions counter + XP bar ── */}
                <div className="plan-xp-block">
                  <div className="plan-xp-block__counter">
                    <span className="plan-xp-block__num">{formatNumber(remainingSessions, locale)}</span>
                    <span className="plan-xp-block__lbl">
                      {t(dict, "plan_sessions_label")}<br />{t(dict, "plan_remaining_label")}
                    </span>
                  </div>
                  <div className="plan-xp-block__bar-wrap">
                    <div className="plan-xp-bar">
                      <div
                        className="plan-xp-bar__fill"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <div className="plan-xp-bar__legend">
                      <span>{t(dict, "plan_used_label", { count: formatNumber(usedSessions, locale) })}</span>
                      <span>{t(dict, "plan_total_label", { count: formatNumber(totalSessions, locale) })}</span>
                    </div>
                  </div>
                </div>

                {/* ── Quests (incomplete actions) ── */}
                {learnerIntakePromptsEnabled && (!onbComplete || assNeeded) && !isImpersonating && (
                  <div className="plan-quests">
                    <div className="plan-quests__header">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>
                      {t(dict, pendingActionsCount === 1 ? "plan_quest_available_one" : "plan_quests_available_many", {
                        count: formatNumber(pendingActionsCount, locale),
                      })}
                    </div>

                    {!onbComplete && (
                      <Link href={`${prefix}/onboarding`} className="plan-quest">
                        <div className="plan-quest__icon plan-quest__icon--profile" aria-hidden="true">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                        </div>
                        <div className="plan-quest__body">
                          <span className="plan-quest__name">{t(dict, "onboarding_complete") || "Complete onboarding form"}</span>
                          <span className="plan-quest__sub">{t(dict, "onboarding_quest_sub")}</span>
                        </div>
                        <svg className="plan-quest__arrow" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                      </Link>
                    )}

                    {assNeeded && (
                      <Link href={`${prefix}/assessment`} className="plan-quest">
                        <div className="plan-quest__icon plan-quest__icon--brain" aria-hidden="true">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>
                        </div>
                        <div className="plan-quest__body">
                          <span className="plan-quest__name">{t(dict, "assessment_take") || "Take written assessment"}</span>
                          <span className="plan-quest__sub">{t(dict, "assessment_quest_sub")}</span>
                        </div>
                        <svg className="plan-quest__arrow" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                      </Link>
                    )}
                  </div>
                )}

                {/* ── Completed action ghost links ── */}
                {learnerIntakePromptsEnabled && (onbComplete || assComplete) && (
                  <div className="plan-done-links">
                    {onbComplete && (
                      <Link href={`${prefix}/onboarding`} className="plan-done-link">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                        {t(dict, "onboarding_view")}
                      </Link>
                    )}
                    {assComplete && (
                      <Link href={`${prefix}/assessment`} className="plan-done-link">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                        {t(dict, "assessment_view")}
                      </Link>
                    )}
                  </div>
                )}

                {/* ── Footer ── */}
                <div className="plan-card__footer">
                  <Link href={`${prefix}/packages`} className="plan-card__explore">
                    {t(dict, "view_all_plans")}
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                  </Link>
                </div>
              </>
            )}
          </div>
        )}

        {/* Current course unit - learners only */}
        {showLearnerContent && currentUnit && (
          <CurrentUnitCard
            group={currentUnit}
            prefix={prefix}
            labels={{
              title: t(dict, "unit_card_title"),
              open: t(dict, "unit_card_open"),
              all: t(dict, "unit_card_all"),
              unitNumber: (n) => t(dict, "unit_number", { n }),
              progress: (done, total) => t(dict, "unit_card_progress", { done, total }),
            }}
          />
        )}

        {/* Feedback panel - show for learners or when impersonating a learner */}
        {showLearnerContent && (
          <LearnerFeedbackPanel dict={dict} prefix={prefix} timezone={timezone} />
        )}

        {/* Teacher panel - show for teachers or when impersonating a teacher */}
        {showTeacherContent && (
          <div className="panel panel--featured">
            <div className="panel__badge">{t(dict, "teaching_badge")}</div>
            <h3>{t(dict, "teaching_title")}</h3>
            {!teachSummary.nextTeach ? (
              <div className="empty-state">
                <svg
                  width="48"
                  height="48"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                >
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                <p>{t(dict, "teaching_none")}</p>
              </div>
            ) : (
              <>
                <div className="next-session">
                  <div className="next-session__title">
                    {teachSummary.nextTeach.title}
                  </div>
                  {(() => {
                    const schedule = fmtSessionSchedule(
                      teachSummary.nextTeach.startAt,
                      teachSummary.nextTeach.endAt,
                      timezone,
                      locale
                    );
                    return (
                      <div className="next-session__time" aria-label={[schedule.label, schedule.timezoneLabel].filter(Boolean).join(", ")}>
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <circle cx="12" cy="12" r="10" />
                          <polyline points="12 6 12 12 16 14" />
                        </svg>
                        <span>{schedule.label}</span>
                        {schedule.timezoneLabel && (
                          <span className="session-item__timezone">{schedule.timezoneLabel}</span>
                        )}
                      </div>
                    );
                  })()}
                  <div className="next-session__learner">
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                    {teachingLearnerLabel}
                  </div>
                </div>
                <div className="button-row">
                  {joinableTeach && teachSummary.nextTeach.onMeet ? (
                    <PlannedMeetButtons session={teachSummary.nextTeach} locale={locale} prefix={prefix} />
                  ) : joinableTeach ? (
                    <>
                      <Link
                        href={`/classroom/${teachSummary.nextTeach.id}`}
                        className="btn btn--primary btn--glow"
                      >
                        {t(dict, "session_join_classroom")}
                      </Link>
                      {isTeacher && !isImpersonating && (
                        <BackupMoveButton
                          sessionId={teachSummary.nextTeach.id}
                          locale={locale}
                          url={teachSummary.nextTeach.backupMeetingUrl || ""}
                        />
                      )}
                    </>
                  ) : (
                    <Link
                      href={`${prefix}/calendar`}
                      className="btn btn--ghost"
                    >
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <rect
                          x="3"
                          y="4"
                          width="18"
                          height="18"
                          rx="2"
                          ry="2"
                        />
                        <line x1="16" y1="2" x2="16" y2="6" />
                        <line x1="8" y1="2" x2="8" y2="6" />
                        <line x1="3" y1="10" x2="21" y2="10" />
                      </svg>
                      {t(dict, "teaching_view_calendar")}
                    </Link>
                  )}
                </div>
              </>
            )}
          </div>
        )}

          </aside>
          <div className="dashboard__main">

        {isTeacher && !isImpersonating && <BackupLinkReminder locale={locale} />}

        {showTeacherContent && (
          <TeacherActionPanel
            actionItems={teachSummary.actionItems}
            dict={dict}
            prefix={prefix}
            timezone={timezone}
            locale={locale}
            userId={user?.id}
            onRefresh={loadTeachSummary}
          />
        )}

        {/* =========================================================================
            UPCOMING SESSIONS
           ========================================================================= */}
        <div className="panel">
          <div className="panel__head">
            <div>
              <h3>{t(dict, "upcoming_title")}</h3>
              {upcoming.length > 0 && (
                <span className="session-count">
                  {formatNumber(upcoming.length, locale)}{" "}
                  {upcoming.length === 1 ? "session" : "sessions"}
                </span>
              )}
            </div>

            <Link
              href={`${prefix}/calendar`}
              className="btn btn--ghost btn--sm"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              {t(dict, "upcoming_open_calendar")}
            </Link>
          </div>

          {upcoming.length === 0 ? (
            <div className="empty-state empty-state--compact">
              <p>{t(dict, "upcoming_none")}</p>
            </div>
          ) : (
            <>
              <div className="session-list session-list--scrollable session-list--grouped" data-lenis-prevent>
                {groupUpcoming(upcoming, timezone).map((group) => (
                  <section key={group.key} className="session-group" aria-label={t(dict, `upcoming_group_${group.key}`)}>
                    <h4 className={`session-group__title session-group__title--${group.key}`}>
                      {t(dict, `upcoming_group_${group.key}`)}
                      <span>{formatNumber(group.sessions.length, locale)}</span>
                    </h4>
                    {group.sessions.map((s) => (
                      <SessionRow
                        key={s.id}
                        s={s}
                        timezone={timezone}
                        isUpcoming
                        onCancel={handleCancel}
                        onRescheduleClick={openReschedule}
                        isTeacher={isTeacher}
                        isAdmin={isAdmin}
                        isImpersonating={isImpersonating}
                        currentUserId={user?.id}
                        dict={dict}
                        prefix={prefix}
                      />
                    ))}
                  </section>
                ))}
              </div>

              {upcoming.length >= 10 && (
                <div className="panel__footer">
                  <Link
                    href={`${prefix}/calendar`}
                    className="btn btn--secondary btn--full"
                  >
                    {t(dict, "upcoming_view_all_calendar")}
                  </Link>
                </div>
              )}
            </>
          )}
        </div>

        {/* =========================================================================
            PAST SESSIONS
           ========================================================================= */}
        <div className="panel">
          <div className="panel__head">
            <div>
              <h3>{t(dict, "past_title")}</h3>
              {past.length > 0 && (
                <span className="session-count">
                  {formatNumber(past.length, locale)} {past.length === 1 ? "session" : "sessions"}
                </span>
              )}
            </div>

            <Link
              href={pastArchiveHref}
              className="btn btn--ghost btn--sm"
            >
              {t(dict, "past_view_all")}
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M9 18l6-6-6-6" />
              </svg>
            </Link>
          </div>

          {past.length === 0 ? (
            <div className="empty-state empty-state--compact">
              <p>{t(dict, "past_none")}</p>
            </div>
          ) : (
            <>
              <div className="session-list session-list--scrollable" data-lenis-prevent>
                {past.slice(0, PAST_PREVIEW_COUNT).map((s) => (
                  <SessionRow
                    key={s.id}
                    s={s}
                    timezone={timezone}
                    isUpcoming={false}
                    onCancel={() => { }}
                    onRescheduleClick={() => { }}
                    isTeacher={isTeacher}
                    isImpersonating={isImpersonating}
                    currentUserId={user?.id}
                    dict={dict}
                    prefix={prefix}
                  />
                ))}
              </div>

              {past.length > PAST_PREVIEW_COUNT && (
                <div className="panel__footer">
                  <Link
                    href={pastArchiveHref}
                    className="btn btn--secondary btn--full dashboard-past__view-all"
                  >
                    <span>
                      {t(dict, "past_archive_view_all_count", {
                        count: formatNumber(pastArchiveCount, locale),
                      })}
                    </span>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path d="M5 12h14" />
                      <path d="m12 5 7 7-7 7" />
                    </svg>
                  </Link>
                </div>
              )}
            </>
          )}
        </div>

          </div>{/* dashboard__main */}
        </div>{/* dashboard__body */}
          </>
        )}

        {reschedOpen && (
          <DashboardModal
            title={t(dict, "modal_reschedule_title")}
            onClose={() => setReschedOpen(false)}
          >
            <div className="form-grid">
              <label>
                <span>{t(dict, "modal_start_time")}</span>
                <input
                  type="datetime-local"
                  value={newStart}
                  onChange={(e) => setNewStart(e.target.value)}
                />
              </label>
              <label>
                <span>{t(dict, "modal_end_time")}</span>
                <input
                  type="datetime-local"
                  value={newEnd}
                  onChange={(e) => setNewEnd(e.target.value)}
                />
              </label>
            </div>
            <div className="button-row">
              <button
                className="btn btn--ghost"
                onClick={() => setReschedOpen(false)}
              >
                {t(dict, "modal_cancel")}
              </button>
              <button className="btn btn--primary" onClick={submitReschedule}>
                {t(dict, "modal_save_changes")}
              </button>
            </div>
          </DashboardModal>
        )}
      </div>
    </>
  );
}

export default function DashboardPage() {
  const pathname = usePathname();
  const locale = pathname?.startsWith("/ar") ? "ar" : "en";
  const prefix = locale === "ar" ? "/ar" : "";
  const dict = getDictionary(locale, "dashboard");
  const navDict = getDictionary(locale, "nav");
  return <DashboardInner dict={dict} navDict={navDict} locale={locale} prefix={prefix} />;
}

import {
  Bell,
  Calendar,
  CalendarCheck,
  CalendarX,
  Clock,
  CreditCard,
  MessageSquare,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Banknote,
  ClipboardCheck,
  Headphones,
  LifeBuoy,
  ShieldAlert,
  UserPlus,
  Video,
} from "lucide-react";

export const API_LIST = "/api/notifications";
export const API_STREAM = "/api/notifications/stream";
export const API_MARK_READ = (id) => `/api/notifications/${id}/read`;
export const API_MARK_ALL_READ = "/api/notifications/read-all";
export const API_CLEAR_READ = "/api/notifications/clear-read";
export const API_DELETE = (id) => `/api/notifications/${id}/delete`;
export const API_CSRF = "/api/csrf-token";

const REMINDER_TYPES = new Set(["reminder_24h", "reminder_6h", "reminder_1h", "reminder_30m", "reminder_15m", "reminder_start"]);
export function isSessionReminder(notification) { return REMINDER_TYPES.has(notification?.type); }

export function getNotificationIcon(type) {
  const size = 18;
  const props = { size, strokeWidth: 2, "aria-hidden": true };

  switch (type) {
    case "booking_confirmed":
      return <CalendarCheck {...props} />;
    case "new_booking":
    case "session_updated":
      return <Calendar {...props} />;
    case "session_canceled":
      return <CalendarX {...props} />;
    case "reminder_24h":
    case "reminder_6h":
    case "reminder_1h":
    case "reminder_30m":
    case "reminder_15m":
    case "reminder_start":
      return <Clock {...props} />;
    case "session_completed":
      return <CheckCircle2 {...props} />;
    case "class_backup_meeting":
    case "learner_on_backup":
    case "backup_requested":
      return <LifeBuoy {...props} />;
    case "feedback_received":
      return <MessageSquare {...props} />;
    case "payment_receipt":
      return <CreditCard {...props} />;
    case "user_registered":
      return <UserPlus {...props} />;
    case "admin_payment_succeeded":
    case "admin_payment_attention":
    case "admin_credit_attention":
    case "admin_payroll_alert":
      return <Banknote {...props} />;
    case "admin_session_activity":
    case "admin_session_attention":
      return <Calendar {...props} />;
    case "admin_support_ticket":
    case "admin_support_reply":
    case "admin_support_sla":
      return <Headphones {...props} />;
    case "admin_intake_submitted":
    case "admin_assessment_submitted":
    case "admin_daily_digest":
      return <ClipboardCheck {...props} />;
    case "admin_recording_ready":
    case "admin_recording_failed":
      return <Video {...props} />;
    case "admin_security_alert":
    case "admin_system_alert":
      return <ShieldAlert {...props} />;
    default:
      return <Bell {...props} />;
  }
}

export function getNotificationIconTone(notificationOrType) {
  const notification = typeof notificationOrType === "object" ? notificationOrType : null;
  const type = notification?.type || notificationOrType;
  const severity = notification?.data?.severity;
  if (severity === "critical") return "danger";
  if (severity === "warning") return "warning";
  if (severity === "success") return "success";
  if (type === "session_canceled") return "danger";
  if (REMINDER_TYPES.has(type)) return "warning";
  if (type === "session_completed") return "success";
  if (type === "user_registered") return "coral";
  if (type === "class_backup_meeting" || type === "learner_on_backup" || type === "backup_requested") return "warning";
  if (type === "admin_payment_succeeded" || type === "admin_recording_ready") return "success";
  if ([
    "admin_payment_attention",
    "admin_session_attention",
    "admin_credit_attention",
    "admin_support_sla",
    "admin_recording_failed",
    "admin_security_alert",
    "admin_payroll_alert",
    "admin_system_alert",
  ].includes(type)) return "danger";
  return "default";
}

/**
 * Learner notices are stored in Arabic and English together ("AR | EN"
 * titles, "AR\nEN" bodies). The bell shows only the half in the page's
 * language, never both on one line. Other notices are shown as they are.
 */
export function noticeInLanguage(notification, locale = "en") {
  const title = String(notification?.title || "");
  const body = String(notification?.body || "");
  const titles = title.split(" | ");
  if (titles.length !== 2) return { title, body };
  const i = locale === "ar" ? 0 : 1;
  const bodies = body.split("\n");
  return { title: titles[i].trim(), body: (bodies.length === 2 ? bodies[i] : body).trim() };
}

export function getNotificationHref(notification, locale = "en") {
  const data = notification?.data || {};
  const prefix = locale === "ar" ? "/ar" : "";
  if (isSessionReminder(notification) && data.sessionId) return `${prefix}/dashboard/sessions/${data.sessionId}`;
  const adminPath = typeof data.adminPath === "string" ? data.adminPath.trim() : "";
  if (adminPath.startsWith("/") && !adminPath.startsWith("//")) {
    return locale === "ar" && adminPath.startsWith("/admin")
      ? `/ar${adminPath}`
      : adminPath;
  }

  switch (notification?.type) {
    case "booking_confirmed":
    case "new_booking":
    case "session_updated":
    case "session_canceled":
    case "reminder_24h":
    case "reminder_6h":
    case "reminder_1h":
    case "session_completed":
      if (data.sessionId) return `${prefix}/dashboard/sessions/${data.sessionId}`;
      return `${prefix}/dashboard`;
    case "feedback_received":
      return data.sessionId ? `${prefix}/dashboard/sessions/${data.sessionId}#lesson` : `${prefix}/dashboard/feedback`;
    case "homework_assigned":
    case "homework_reviewed":
    case "homework_submitted":
    case "homework_due":
      return data.homeworkId ? `${prefix}/dashboard/homework/${encodeURIComponent(data.homeworkId)}` : `${prefix}/dashboard/homework`;
    // The plan lives in Settings (there is no /dashboard/packages page).
    case "payment_receipt":
    case "plan_one_left":
    case "plan_ending":
    case "plan_used_up":
      return `${prefix}/settings#plan`;
    case "session_missed":
    case "book_next":
      return `${prefix}/dashboard`;
    // Plan B: the lesson page holds the Google Meet button.
    case "class_backup_meeting":
    case "learner_on_backup":
    case "backup_requested":
    case "coach_waiting":
      return data.sessionId ? `${prefix}/dashboard/sessions/${data.sessionId}` : `${prefix}/dashboard`;
    // Signed up, free session not booked yet.
    case "free_session_waiting":
      return `${prefix}/trial-booking`;
    // The team books a missed free session again.
    case "trial_missed":
      return `${prefix}/contact`;
    case "trial_followup":
    case "ready_again":
      return `${prefix}/packages`;
    case "sessions_waiting":
      return `${prefix}/dashboard`;
    case "lesson_ready":
    case "lesson_shared":
    case "lesson_not_shared":
      return data.lessonId ? `${prefix}/lesson-maker?lesson=${encodeURIComponent(data.lessonId)}` : `${prefix}/lesson-maker`;
    case "placement_report_published":
      return `${prefix}/dashboard/level`;
    case "user_registered":
      return data.registrationUserId
        ? `${prefix}/admin/registrations/${data.registrationUserId}`
        : `${prefix}/admin`;
    default:
      return "/dashboard";
  }
}

export function getJoinUrl(notification) {
  const url = notification?.data?.joinUrl;
  return typeof url === "string" && url.length > 0 ? url : null;
}

export function isSessionRelated(notification) {
  return Boolean(notification?.data?.sessionId);
}

export function isRegistrationRelated(notification) {
  return notification?.type === "user_registered" && Boolean(notification?.data?.registrationUserId);
}

export function fmtTime(ts, locale = "en") {
  try {
    const d = new Date(ts);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return locale === "ar" ? "دلوقتي" : "Just now";
    if (diffMins < 60)
      return locale === "ar" ? `من ${diffMins} دقيقة` : `${diffMins}m ago`;
    if (diffHours < 24)
      return locale === "ar" ? `من ${diffHours} ساعة` : `${diffHours}h ago`;
    if (diffDays < 7)
      return locale === "ar" ? `من ${diffDays} يوم` : `${diffDays}d ago`;

    return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-US", {
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d);
  } catch {
    return "";
  }
}

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function getDateGroupLabel(dateInput, locale = "en") {
  const date = new Date(dateInput);
  const today = startOfDay(new Date());
  const target = startOfDay(date);
  const diffDays = Math.round((today - target) / 86400000);

  if (diffDays === 0) return locale === "ar" ? "النهارده" : "Today";
  if (diffDays === 1) return locale === "ar" ? "مبارح" : "Yesterday";
  if (diffDays < 7) return locale === "ar" ? "الأسبوع ده" : "This week";
  return locale === "ar" ? "قبل كده" : "Earlier";
}

/**
 * Collapse multiple session reminders for the same session into one stack card.
 */
export function groupNotificationsForDisplay(items = []) {
  const result = [];
  const reminderStacks = new Map();

  for (const item of items) {
    const sessionId = item?.data?.sessionId;
    const isReminder = REMINDER_TYPES.has(item?.type);

    if (isReminder && sessionId) {
      const key = `reminder:${sessionId}`;
      if (!reminderStacks.has(key)) {
        const stack = {
          id: `stack-${key}`,
          isStack: true,
          stackKey: key,
          sessionId,
          items: [],
          createdAt: item.createdAt,
          readAt: item.readAt,
          type: item.type,
        };
        reminderStacks.set(key, stack);
        result.push(stack);
      }
      const stack = reminderStacks.get(key);
      stack.items.push(item);
      if (new Date(item.createdAt) > new Date(stack.createdAt)) {
        stack.createdAt = item.createdAt;
        stack.type = item.type;
      }
      if (!item.readAt) stack.readAt = null;
      continue;
    }

    result.push(item);
  }

  return result.map((entry) => {
    if (!entry.isStack) return entry;
    const unreadInStack = entry.items.filter((n) => !n.readAt).length;
    const latest = [...entry.items].sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    )[0];
    return {
      ...entry,
      readAt: unreadInStack > 0 ? null : latest?.readAt,
      title:
        entry.items.length > 1
          ? `${latest?.data?.learnerBilingual ? `تذكيرات الجلسة (${entry.items.length}) | ` : ""}Session reminders (${entry.items.length})`
          : latest?.title,
      body: latest?.body,
      data: latest?.data,
      type: latest?.type,
      stackCount: entry.items.length,
    };
  });
}

export function groupByDateLabel(entries, locale = "en") {
  const groups = [];
  let currentLabel = null;

  for (const entry of entries) {
    const label = getDateGroupLabel(entry.createdAt, locale);
    if (label !== currentLabel) {
      currentLabel = label;
      groups.push({ kind: "label", id: `label-${label}`, label });
    }
    groups.push({ kind: "item", id: String(entry.id), entry });
  }

  return groups;
}

export function copy(locale) {
  const en = {
    title: "Notifications",
    all: "All",
    unread: "Unread",
    markAllRead: "Mark all read",
    close: "Close",
    settings: "Settings",
    loading: "Loading...",
    empty: "No notifications yet",
    emptyUnread: "You're all caught up",
    refresh: "Refresh",
    clearRead: "Clear read",
    loadMore: "Load more",
    viewAll: "View all",
    delete: "Delete",
    dismiss: "Dismiss",
    join: "Join session",
    open: "Open",
    viewProfile: "View learner",
    retry: "Retry",
    confirmClear: "Remove all read notifications? This cannot be undone.",
    undo: "Undo",
    deleted: "Notification removed",
    cleared: "Read notifications cleared",
    newNotification: "New notification",
    channelInApp: "In-app",
    channelEmail: "Email",
  };

  const ar = {
    title: "الإشعارات",
    all: "الكل",
    unread: "اللي مش مقروء",
    markAllRead: "علّم الكل كمقروء",
    close: "قفل",
    settings: "الإعدادات",
    loading: "بيتحمّل...",
    empty: "مفيش إشعارات",
    emptyUnread: "مفيش إشعارات جديدة",
    refresh: "حدّث",
    clearRead: "امسح المقروء",
    loadMore: "عرض المزيد",
    viewAll: "شوف الكل",
    delete: "امسح",
    dismiss: "تجاهل",
    join: "ادخل الجلسة",
    open: "افتح",
    viewProfile: "عرض المتعلم",
    retry: "حاول تاني",
    confirmClear: "امسح كل الإشعارات المقروءة؟ مفيش تراجع بعدين.",
    undo: "تراجع",
    deleted: "اتمسح الإشعار",
    cleared: "اتمسحت الإشعارات المقروءة",
    newNotification: "إشعار جديد",
    channelInApp: "جوّا التطبيق",
    channelEmail: "إيميل",
  };

  return locale === "ar" ? ar : en;
}

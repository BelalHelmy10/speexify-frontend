// src/components/NotificationsBell.jsx
"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Bell } from "lucide-react";
import { useRouter } from "next/navigation";
import useAuth from "@/hooks/useAuth";
import { useNotificationStream } from "@/hooks/useNotificationStream";
import { useToast } from "@/components/ToastProvider";
import NotificationsPanel from "@/components/notifications/NotificationsPanel";
import { API_LIST, copy, getNotificationHref, isSessionReminder, noticeInLanguage } from "@/lib/notifications";
import { setVisibleInterval } from "@/lib/visibleInterval.mjs";
import { BACKUP_NOTICE_TYPES } from "@/lib/backupAlert.mjs";

// Desktop/mobile headers can both be mounted, and stream/poll delivery can
// overlap. Show each reminder toast once across those paths.
const shownReminderIds = new Set();

function useIsMobile(breakpoint = 640) {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" && window.innerWidth <= breakpoint
  );
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth <= breakpoint);
    check();
    window.addEventListener("resize", check, { passive: true });
    return () => window.removeEventListener("resize", check);
  }, [breakpoint]);
  return isMobile;
}

export default function NotificationsBell({ locale = "en" }) {
  const router = useRouter();
  const { user } = useAuth();
  const isMobile = useIsMobile(640);
  const { toast } = useToast();
  const t = copy(locale);
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const showReminderToast = useCallback((notification) => {
    if (!isSessionReminder(notification) || !notification.id || notification.readAt) return;
    const createdAt = new Date(notification.createdAt).getTime();
    if (!Number.isFinite(createdAt) || Date.now() - createdAt > 2 * 60_000) return;
    if (shownReminderIds.has(notification.id)) return;
    shownReminderIds.add(notification.id);
    if (shownReminderIds.size > 200) shownReminderIds.delete(shownReminderIds.values().next().value);
    toastRef.current.info(noticeInLanguage(notification, locale).title, {
      duration: 10000,
      actionLabel: locale === "ar" ? "افتح الجلسة" : "Open session",
      onAction: () => router.push(getNotificationHref(notification, locale)),
    });
  }, [locale, router]);

  const [open, setOpen] = useState(false);
  const [polledUnreadCount, setPolledUnreadCount] = useState(0);
  const [panelStyle, setPanelStyle] = useState({
    position: "fixed",
    top: -9999,
    left: -9999,
    zIndex: 9999999,
  });

  const panelRef = useRef(null);
  const btnRef = useRef(null);

  const pollUnreadCount = useCallback(async () => {
    if (!user || open) return;
    try {
      const res = await fetch(`${API_LIST}?limit=5`, { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        (data.items || []).forEach(showReminderToast);
        if (typeof data.unreadCount === "number") {
          setPolledUnreadCount(data.unreadCount);
        }
      }
    } catch {
      /* best-effort */
    }
  }, [user, open, showReminderToast]);

  useEffect(() => {
    if (!user) return undefined;
    pollUnreadCount();
    // The notification stream pushes new items live; this poll is only the
    // fallback, so once a minute and only while the tab is visible.
    return setVisibleInterval(pollUnreadCount, 60000);
  }, [user, pollUnreadCount]);

  useNotificationStream({
    enabled: Boolean(user),
    onEvent: (payload) => {
      if (payload?.kind === "created") {
        setPolledUnreadCount((c) => c + (payload.unreadDelta || 1));
        if (isSessionReminder(payload.notification)) {
          showReminderToast(payload.notification);
        // Plan B notices open their own alert (BackupMeetingAlert).
        } else if (!open && !BACKUP_NOTICE_TYPES.has(payload.notification?.type)) toast.info(t.newNotification);
      }
      if (payload?.kind === "read" || payload?.kind === "read_all") {
        pollUnreadCount();
      }
    },
  });

  useLayoutEffect(() => {
    if (open && isMobile) document.body.style.overflow = "hidden";

    if (open && !isMobile) {
      const updatePosition = () => {
        if (!btnRef.current) return;
        const rect = btnRef.current.getBoundingClientRect();
        const panelWidth = Math.min(420, window.innerWidth - 24);
        const maxLeft = Math.max(12, window.innerWidth - panelWidth - 12);
        const left = Math.max(12, Math.min(rect.right - panelWidth, maxLeft));
        setPanelStyle({
          position: "fixed",
          top: rect.bottom + 24,
          left,
          right: "auto",
          zIndex: 9999999,
          transform: "none",
        });
      };

      updatePosition();
      window.addEventListener("scroll", updatePosition, { passive: true });
      window.addEventListener("resize", updatePosition, { passive: true });

      return () => {
        document.body.style.overflow = "";
        window.removeEventListener("scroll", updatePosition);
        window.removeEventListener("resize", updatePosition);
      };
    }

    return () => {
      document.body.style.overflow = "";
    };
  }, [open, isMobile]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      const panel = panelRef.current;
      const btn = btnRef.current;
      if (!panel || !btn) return;
      if (panel.contains(e.target) || btn.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (!user) return null;

  const displayUnreadCount = polledUnreadCount;

  return (
    <div className="spx-notif">
      <button
        ref={btnRef}
        type="button"
        className={`spx-notif__btn${open ? " is-open" : ""}`}
        aria-label={t.title}
        aria-haspopup="dialog"
        aria-expanded={open ? "true" : "false"}
        onClick={() => setOpen((v) => !v)}
      >
        <Bell size={20} />
        {displayUnreadCount > 0 && (
          <span
            className="spx-notif__badge"
            aria-label={`${displayUnreadCount} unread`}
          >
            {displayUnreadCount > 9 ? "9+" : displayUnreadCount}
          </span>
        )}
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            <div
              className="spx-notif__backdrop"
              onClick={() => setOpen(false)}
            />
            <NotificationsPanel
              locale={locale}
              variant="popover"
              open={open}
              onClose={() => {
                setOpen(false);
                pollUnreadCount();
              }}
              onUnreadChange={setPolledUnreadCount}
              panelRef={panelRef}
              panelStyle={
                !isMobile ? panelStyle : { zIndex: 9999999 }
              }
              className={isMobile ? "is-sheet" : ""}
            />
          </>,
          document.body
        )}
    </div>
  );
}

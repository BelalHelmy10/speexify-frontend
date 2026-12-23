"use client";

// Plan B, on any open Speexify page: a coach hears and sees that a learner is
// waiting on Google Meet (or can't connect), and a learner who isn't in the
// classroom sees that the coach moved the lesson.
import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { ExternalLink, LifeBuoy, X } from "lucide-react";
import { useNotificationStream } from "@/hooks/useNotificationStream";
import { noticeInLanguage } from "@/lib/notifications";
import { BACKUP_NOTICE_TYPES, announceMeetOpened, backupNoticeFor, playBackupChime } from "@/lib/backupAlert.mjs";
import BackupMoveButton from "./BackupMoveButton";
import { backupCopy, safeMeetUrl } from "./backupCopy";

const SHOW_MS = 10 * 60_000;

export default function BackupMeetingAlert({ user }) {
  const pathname = usePathname() || "";
  const locale = pathname.startsWith("/ar") ? "ar" : "en";
  const copy = backupCopy(locale);
  const [notice, setNotice] = useState(null);
  const close = useCallback(() => setNotice(null), []);

  useNotificationStream({
    enabled: Boolean(user?.id) && !user?._impersonating,
    onEvent: (payload) => {
      if (payload?.kind !== "created") return;
      const next = backupNoticeFor(payload.notification, pathname);
      if (!next) return;
      setNotice(next);
      playBackupChime();
    },
  });

  // Worth nothing once the moment has passed.
  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(close, SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [notice, close]);

  if (!notice || !BACKUP_NOTICE_TYPES.has(notice.type)) return null;
  const text = noticeInLanguage(notice, locale);
  const joinUrl = safeMeetUrl(notice.data?.joinUrl);
  const learnerName = String(notice.data?.learnerName || "").trim();

  return (
    <aside className="backup-alert" role="alertdialog" aria-labelledby="backup-alert-title" dir={locale === "ar" ? "rtl" : "ltr"}>
      <span className="backup-alert__icon" aria-hidden="true"><LifeBuoy size={22} /></span>
      <div className="backup-alert__text">
        <h2 id="backup-alert-title" dir="auto">{text.title}</h2>
        {/* The Arabic text can't hold a name in Latin letters, so it gets its own line. */}
        {learnerName && !text.title.includes(learnerName.split(/\s+/)[0]) ? <strong><bdi>{learnerName}</bdi></strong> : null}
        {text.body ? <p dir="auto">{text.body}</p> : null}
        <div className="backup-alert__actions">
          {joinUrl ? (
            <a
              className="btn btn--primary"
              href={joinUrl}
              data-session-join={notice.data?.sessionId}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => { announceMeetOpened(notice.data?.sessionId); close(); }}
            >
              <ExternalLink size={16} aria-hidden="true" /> {copy.join}
            </a>
          ) : (
            <BackupMoveButton
              key={notice.id}
              sessionId={notice.data?.sessionId}
              locale={locale}
              className="btn btn--primary"
              onMoved={() => announceMeetOpened(notice.data?.sessionId)}
            />
          )}
        </div>
      </div>
      <button type="button" className="backup-alert__close" onClick={close} aria-label={copy.dismiss} title={copy.dismiss}><X size={18} aria-hidden="true" /></button>
    </aside>
  );
}

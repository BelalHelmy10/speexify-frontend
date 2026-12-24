"use client";

// A lesson planned on Google Meet, on the dashboard and the lesson page: join
// it there, and open the classroom beside it for the lesson materials.
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { backupCopy, meetUrlAs } from "./backupCopy";

export default function PlannedMeetButtons({ session, locale = "en", prefix = "", className = "btn btn--primary" }) {
  const copy = backupCopy(locale);
  const account = session.meetAccount || "";
  const url = meetUrlAs(session.backupMeetingUrl, account);
  if (!url) return null;
  return (
    <>
      <span className="backup-move">
        <a href={url} data-session-join={session.id} target="_blank" rel="noopener noreferrer" className={className}>
          <ExternalLink size={16} aria-hidden="true" /> {copy.plannedJoin}
        </a>
        {account ? <small className="backup-move__account">{copy.joinAs} <bdi dir="ltr">{account}</bdi></small> : null}
      </span>
      {/* Reading the materials isn't joining the lesson. */}
      <Link href={`${prefix}/classroom/${session.id}`} data-session-activity-ignore="true" className="btn btn--ghost">{copy.materials}</Link>
    </>
  );
}

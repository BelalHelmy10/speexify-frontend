"use client";

// The Google Meet button outside the classroom: on the coach's lesson cards,
// the lesson page, the alert, and the screen shown when the classroom breaks.
import { useId, useState } from "react";
import { ExternalLink, LifeBuoy, Loader2 } from "lucide-react";
import useBackupMove from "./useBackupMove";
import { backupCopy, safeMeetUrl } from "./backupCopy";

export default function BackupMoveButton({
  sessionId,
  locale = "en",
  // A learner in a group (or whose coach has no link) only tells the coach.
  asksCoach = false,
  isLearner = false,
  // Set when the lesson is already there: a plain link.
  url = "",
  className = "btn btn--ghost",
  onMoved,
}) {
  const copy = backupCopy(locale);
  const backup = useBackupMove({ sessionId, onMoved });
  const [pasted, setPasted] = useState("");
  const inputId = useId();
  const meetUrl = safeMeetUrl(url) || backup.url;

  if (meetUrl) {
    return (
      <span className="backup-move">
        <a href={meetUrl} data-session-join={sessionId} target="_blank" rel="noopener noreferrer" className={className}>
          <ExternalLink size={16} aria-hidden="true" /> {copy.open}
        </a>
        {backup.status === "moved" ? (
          <span className="backup-move__note" role="status">
            {backup.blocked ? copy.blocked : isLearner ? copy.movedLearner : copy.movedCoach}
          </span>
        ) : null}
      </span>
    );
  }

  if (backup.status === "requested") {
    return <span className="backup-move"><span className="backup-move__note" role="status">{copy.requested}</span></span>;
  }

  if (backup.status === "needs_link") {
    return (
      <form
        className="backup-move backup-move--form"
        onSubmit={(event) => {
          event.preventDefault();
          if (pasted.trim()) backup.move({ url: pasted });
        }}
      >
        <label htmlFor={inputId}>{copy.noLink}</label>
        <span className="backup-move__row">
          <input
            id={inputId}
            dir="ltr"
            inputMode="url"
            autoComplete="off"
            value={pasted}
            onChange={(event) => setPasted(event.target.value)}
            placeholder={copy.linkPlaceholder}
          />
          <button type="submit" className="btn btn--primary" disabled={!pasted.trim()}>{copy.move}</button>
        </span>
        {backup.error ? <span className="backup-move__error" role="alert">{copy[backup.error]}</span> : <small>{copy.linkHow}</small>}
      </form>
    );
  }

  return (
    <span className="backup-move">
      <button type="button" className={className} disabled={backup.busy} onClick={() => backup.move({ opensMeet: !asksCoach })}>
        {backup.busy ? <Loader2 size={16} className="backup-move__spin" aria-hidden="true" /> : <LifeBuoy size={16} aria-hidden="true" />}{" "}
        {asksCoach ? (backup.busy ? copy.asking : copy.askCoach) : backup.busy ? copy.moving : copy.move}
      </button>
      {backup.status === "failed" ? <span className="backup-move__error" role="alert">{copy.failed}</span> : null}
    </span>
  );
}

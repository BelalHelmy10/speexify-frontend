"use client";

// A coach without a Google Meet link sees this on the dashboard until they
// save one, so nobody finds out in the middle of a lesson.
import { useEffect, useId, useState } from "react";
import { CheckCircle2, LifeBuoy, Loader2 } from "lucide-react";
import api from "@/lib/api";
import { backupCopy } from "./backupCopy";

export default function BackupLinkReminder({ locale = "en" }) {
  const copy = backupCopy(locale);
  const [show, setShow] = useState(false);
  const [value, setValue] = useState("");
  const [status, setStatus] = useState("idle"); // idle | saving | saved
  const [error, setError] = useState("");
  const inputId = useId();

  useEffect(() => {
    let ignore = false;
    api.get("/me/backup-meeting")
      .then(({ data }) => { if (!ignore) setShow(!data?.url); })
      .catch(() => {});
    return () => { ignore = true; };
  }, []);

  if (!show) return null;

  async function save(event) {
    event.preventDefault();
    if (!value.trim()) return;
    setStatus("saving");
    setError("");
    try {
      await api.put("/me/backup-meeting", { url: value });
      setStatus("saved");
    } catch (err) {
      setError(err?.response?.status === 400 ? copy.badLink : copy.saveFailed);
      setStatus("idle");
    }
  }

  return (
    <section className="backup-reminder" aria-labelledby={`${inputId}-title`}>
      <span className="backup-reminder__icon" aria-hidden="true">{status === "saved" ? <CheckCircle2 size={22} /> : <LifeBuoy size={22} />}</span>
      <div className="backup-reminder__text">
        <h3 id={`${inputId}-title`}>{copy.reminderTitle}</h3>
        {status === "saved" ? <p role="status">{copy.saved}</p> : (
          <>
            <p>{copy.reminderBody}</p>
            <form className="backup-move__row" onSubmit={save}>
              <input
                id={inputId}
                dir="ltr"
                inputMode="url"
                autoComplete="off"
                aria-label={copy.linkLabel}
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder={copy.linkPlaceholder}
              />
              <button type="submit" className="btn btn--primary" disabled={status === "saving" || !value.trim()}>
                {status === "saving" ? <Loader2 size={16} className="backup-move__spin" aria-hidden="true" /> : null} {status === "saving" ? copy.saving : copy.save}
              </button>
            </form>
            {error ? <p className="backup-move__error" role="alert">{error}</p> : <small>{copy.linkHow}</small>}
          </>
        )}
      </div>
    </section>
  );
}

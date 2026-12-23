"use client";

// Plan B: every teacher's Google Meet backup link. An admin can save a link
// for a teacher, opens each one once to see that it works, and marks it checked.
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, LifeBuoy } from "lucide-react";
import api from "@/lib/api";

const REASONS = { microphone: "Microphone", cant_join: "Couldn't join", slow_internet: "Slow internet", other: "Other" };

function formatDateTime(value) {
  return value ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "";
}

function formatDate(value) {
  return value ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value)) : "";
}

export default function BackupLinksPanel() {
  const [teachers, setTeachers] = useState(null);
  const [recent, setRecent] = useState([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [editing, setEditing] = useState(null); // { id, url }

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/admin/backup-meetings");
      setTeachers(data.teachers || []);
      setRecent(data.recent || []);
      setError("");
    } catch (err) {
      setError(err?.response?.data?.error || "Could not load teacher backup links.");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function setChecked(teacher, checked) {
    setBusyId(teacher.id);
    try {
      const { data } = await api.patch(`/admin/backup-meetings/${teacher.id}`, { checked });
      setTeachers((list) => list.map((item) => (item.id === data.id ? data : item)));
      setError("");
    } catch (err) {
      setError(err?.response?.data?.error || "Could not update this link.");
    } finally {
      setBusyId(null);
    }
  }

  async function saveLink(event) {
    event.preventDefault();
    if (!editing?.url.trim()) return;
    setBusyId(editing.id);
    try {
      const { data } = await api.patch(`/admin/backup-meetings/${editing.id}`, { url: editing.url });
      setTeachers((list) => list.map((item) => (item.id === data.id ? data : item)));
      setEditing(null);
      setError("");
    } catch (err) {
      setError(err?.response?.data?.error || "Could not save this link.");
    } finally {
      setBusyId(null);
    }
  }

  const reasonCounts = recent.reduce((counts, item) => ({ ...counts, [item.reason || "other"]: (counts[item.reason || "other"] || 0) + 1 }), {});
  const missing = (teachers || []).filter((t) => !t.url).length;
  const unchecked = (teachers || []).filter((t) => t.url && !t.checkedAt).length;

  return (
    <section className="classroom-monitor__backup">
      <div className="classroom-monitor__toolbar">
        <div>
          <h2><LifeBuoy size={18} aria-hidden="true" /> Teacher backup links</h2>
          <p>
            The Google Meet link each teacher uses when the classroom fails. Teachers can save their own, or you can add it here. Open it to see that it works, then mark it checked.
            {teachers ? ` ${missing} missing · ${unchecked} not checked.` : ""}
          </p>
        </div>
      </div>
      {error && <div className="classroom-monitor__error" role="alert">{error}</div>}
      <div className="classroom-monitor__note">
        <strong>Last 30 days: {recent.length} {recent.length === 1 ? "lesson" : "lessons"} moved to Google Meet.</strong>
        {recent.length ? ` ${Object.entries(reasonCounts).sort((a, b) => b[1] - a[1]).map(([reason, count]) => `${REASONS[reason] || reason} ${count}`).join(" · ")}.` : " None so far."}
        {recent.length ? (
          <ul className="classroom-monitor__backup-recent">
            {recent.slice(0, 8).map((item) => (
              <li key={`${item.id}-${item.at}`}>{formatDateTime(item.at)} · {item.title || "Lesson"}{item.teacherName ? ` · ${item.teacherName}` : ""} · {REASONS[item.reason] || "Other"}{item.note ? ` — “${item.note}”` : ""}</li>
            ))}
          </ul>
        ) : null}
      </div>
      {!teachers && !error ? <p className="classroom-monitor__empty">Loading teacher links…</p> : null}
      {teachers?.length === 0 ? <p className="classroom-monitor__empty">No teachers yet.</p> : null}
      {teachers?.length ? (
        <div className="classroom-monitor__backup-list">
          {teachers.map((teacher) => (
            <div className="classroom-monitor__backup-row" key={teacher.id}>
              <div className="classroom-monitor__identity">
                <strong>{teacher.name || teacher.email}</strong>
                <span>{teacher.email}</span>
              </div>
              <div className="classroom-monitor__backup-link">
                {editing?.id === teacher.id ? (
                  <form className="classroom-monitor__backup-edit" onSubmit={saveLink}>
                    <input dir="ltr" inputMode="url" autoComplete="off" autoFocus aria-label={`Google Meet link for ${teacher.name || teacher.email}`} placeholder="meet.google.com/abc-defg-hij" value={editing.url} onChange={(event) => setEditing({ id: teacher.id, url: event.target.value })} />
                    <button type="submit" disabled={busyId === teacher.id || !editing.url.trim()}>Save</button>
                    <button type="button" onClick={() => setEditing(null)}>Cancel</button>
                  </form>
                ) : teacher.url ? <a href={teacher.url} target="_blank" rel="noopener noreferrer" dir="ltr">{teacher.url.replace("https://", "")} <ExternalLink size={13} aria-hidden="true" /></a> : <span className="classroom-monitor__badge classroom-monitor__badge--issue">No link yet</span>}
              </div>
              <div className="classroom-monitor__backup-status">
                {editing?.id !== teacher.id ? <button type="button" onClick={() => setEditing({ id: teacher.id, url: teacher.url ? teacher.url.replace("https://", "") : "" })}>{teacher.url ? "Change" : "Add link"}</button> : null}
                {teacher.checkedAt ? (
                  <>
                    <span className="classroom-monitor__badge classroom-monitor__badge--joined"><CheckCircle2 size={13} aria-hidden="true" /> Checked {formatDate(teacher.checkedAt)}</span>
                    <button type="button" onClick={() => setChecked(teacher, false)} disabled={busyId === teacher.id}>Undo</button>
                  </>
                ) : teacher.url ? (
                  <button type="button" onClick={() => setChecked(teacher, true)} disabled={busyId === teacher.id}>Mark checked</button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

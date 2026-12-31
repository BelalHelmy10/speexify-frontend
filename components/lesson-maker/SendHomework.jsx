"use client";
// Sends a lesson's homework to the learners of a class. Opens when a lesson
// ends, and from the homework page.
import { useEffect, useId, useRef, useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { toLocalInputValue } from "@/components/homework/homeworkCopy";
import api, { apiError } from "./lessonMakerApi";
import useHomeworkSets from "./useHomeworkSets";

const when = (at) => new Date(at).toLocaleString("en", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function SendHomework({ lessonId, title, later = "Not now", onClose }) {
  const { toast } = useToast();
  const { homework, error: setsError, make } = useHomeworkSets(lessonId);
  const box = useRef(null);
  const name = useId();
  const [classes, setClasses] = useState(null);
  const [classId, setClassId] = useState(null);
  const [left, setLeft] = useState([]); // sets the teacher doesn't want to send
  const [dueAt, setDueAt] = useState("");
  const [sent, setSent] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = box.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    let gone = false;
    api.get("/homework/recent-classes").then(({ data }) => {
      if (gone) return;
      setClasses(data.classes);
      setClassId(data.classes[0]?.id ?? null);
    }).catch((err) => { if (!gone) { setClasses([]); setError(apiError(err, "Couldn’t load your classes. Please try again.")); } });
    return () => { gone = true; };
  }, []);
  // The due date before the learner's next class, and what this class already has.
  useEffect(() => {
    if (!classId) return undefined;
    let gone = false;
    api.get(`/sessions/${classId}/homework`).then(({ data }) => {
      if (gone) return;
      setDueAt(toLocalInputValue(data.defaultDueAt));
      setSent((data.assignments || []).map((a) => a.templateId));
    }).catch(() => {});
    return () => { gone = true; };
  }, [classId]);

  const sets = homework?.sets || [];
  const chosen = sets.filter((s) => !left.includes(s.id) && !sent.includes(s.id));
  const ready = homework?.state === "ready" || sets.length > 0;

  async function send(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post(`/sessions/${classId}/homework`, { templateIds: chosen.map((s) => s.id), dueAt: dueAt ? new Date(dueAt).toISOString() : null });
      if (data.created.length) toast.success("Homework sent");
      else toast.error("This class already has this homework");
      onClose(true);
    } catch (err) {
      setError(apiError(err, "The homework couldn’t be sent. Please try again."));
      setBusy(false);
    }
  }

  return (
    <dialog ref={box} className="lm-send adm-lm" aria-labelledby={`${name}-title`} onCancel={(e) => { e.preventDefault(); if (!busy) onClose(false); }}>
      <form onSubmit={send}>
        <h2 id={`${name}-title`}>Send the homework?</h2>
        <p className="adm-lm-soft">{title}</p>
        {classes && !classes.length && !error ? <p className="lm-send__note">You haven’t started a class in the last week. After a class starts, you can send this homework to its learner.</p> : null}
        {classes?.length ? (
          <fieldset>
            <legend>Which class?</legend>
            {classes.slice(0, 5).map((c) => (
              <label key={c.id}><input type="radio" name={`${name}-class`} checked={classId === c.id} onChange={() => { setSent([]); setClassId(c.id); }} /><span>{c.learners.join(", ")}<small>{when(c.startAt)}</small></span></label>
            ))}
          </fieldset>
        ) : null}
        {ready ? (
          <fieldset>
            <legend>What to send</legend>
            {sets.map((s) => (
              <label key={s.id}><input type="checkbox" disabled={sent.includes(s.id)} checked={sent.includes(s.id) || !left.includes(s.id)} onChange={(e) => setLeft((l) => (e.target.checked ? l.filter((x) => x !== s.id) : [...l, s.id]))} /><span>{s.name}<small>{sent.includes(s.id) ? "Already sent to this class" : `${s.tasks.length} tasks, about ${s.minutes} minutes`}</small></span></label>
            ))}
          </fieldset>
        ) : null}
        {!ready && !setsError ? (homework?.state === "failed"
          ? <p className="adm-lm-error" role="alert">{homework.error} <button type="button" onClick={() => make(false)}>Try again</button></p>
          : <p className="lm-send__note" role="status">The homework is being written. It takes a minute or two.</p>) : null}
        {classId ? <label className="lm-send__due">Finish it by<input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} /></label> : null}
        {error || setsError ? <p className="adm-lm-error" role="alert">{error || setsError}</p> : null}
        <div className="lm-send__end">
          <button type="button" disabled={busy} onClick={() => onClose(false)}>{later}</button>
          <button type="submit" className="adm-lm-main" disabled={busy || !classId || !chosen.length}>{busy ? "Sending…" : "Send homework"}</button>
        </div>
      </form>
    </dialog>
  );
}

"use client";
import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import LessonCheck from "./LessonCheck";
import SendHomework from "./SendHomework";
import useHomeworkSets from "./useHomeworkSets";

function Task({ task, n }) {
  return (
    <li>
      <span className="lm-hw__n">{n}</span>
      <div>
        <strong>{task.title}</strong>
        {task.mode === "say" ? (
          <>
            <p>{task.instructions}</p>
            <p className="lm-hw__model"><span>{task.showModel ? "They read this" : "One good answer"}</span> {task.example}</p>
          </>
        ) : task.mode === "order" ? (
          <p className="lm-hw__model"><span>Put in order</span> {task.solution}</p>
        ) : (
          <ul>{task.options.map((o) => <li key={o} className={o === task.solution ? "is-right" : undefined}>{o}{o === task.solution ? " ✓" : ""}</li>)}</ul>
        )}
      </div>
    </li>
  );
}

export default function LessonHomework() {
  const router = useRouter();
  const prefix = usePathname()?.startsWith("/ar") ? "/ar" : "";
  const search = useSearchParams();
  const id = search.get("lesson");
  const { homework, error, load, make, settle } = useHomeworkSets(id);
  const [open, setOpen] = useState(0);
  const [sending, setSending] = useState(false);
  const back = () => router.push(search.get("from") === "resources" ? `${prefix}/resources?file=${encodeURIComponent(`${id}:homework`)}` : `${prefix}/lesson-maker?lesson=${id}`);
  const sets = homework?.sets || [];
  const set = sets[Math.min(open, sets.length - 1)];
  const making = homework?.state === "making";

  return (
    <div className="adm-lm lm-hw">
      <button type="button" className="adm-lm-back" onClick={back}><ArrowLeft size={18} aria-hidden="true" /> Back</button>
      <header className="adm-lm-head">
        <h1>{homework ? `Homework: ${homework.lesson.title}` : "Homework"}</h1>
        {set ? <button type="button" className="adm-lm-main" onClick={() => setSending(true)}>Send to a class</button> : null}
      </header>
      {error ? <p className="adm-lm-error" role="alert">{error} <button type="button" onClick={load}>Try again</button></p> : null}
      {homework?.error && !making ? <p className="adm-lm-error" role="alert">{homework.error} <button type="button" onClick={() => make(Boolean(set))}>Try again</button></p> : null}
      {making ? <p className="lm-hw__wait" role="status">{set ? "New homework is being written." : "The homework is being written."} It takes a minute or two.</p> : null}
      {set ? (
        <>
          <p className="adm-lm-soft">Read it before you send it. The learner sees an example answer only after they answer.</p>
          <LessonCheck check={homework.check} busy={making} checks="the English, the facts, the level and that it fits the lesson" onSettle={settle} onCheck={() => make(false, true)} />
          <div className="lm-hw__tabs" role="group" aria-label="Homework sets">
            {sets.map((s, i) => <button key={s.id} type="button" aria-pressed={s === set} onClick={() => setOpen(i)}>{i + 1}. {s.name}<small>{s.tasks.length} tasks, {s.minutes} min</small></button>)}
          </div>
          <ol className="lm-hw__list">{set.tasks.map((task, i) => <Task key={task.id} task={task} n={i + 1} />)}</ol>
          {homework.canRemake ? <div className="adm-lm-minor"><button type="button" disabled={making} onClick={() => { if (window.confirm("Write new homework for this lesson? What you already sent to learners stays the same.")) make(true); }}>Write it again</button></div> : null}
        </>
      ) : null}
      {sending ? <SendHomework lessonId={id} title={homework.lesson.title} later="Cancel" onClose={() => setSending(false)} /> : null}
    </div>
  );
}

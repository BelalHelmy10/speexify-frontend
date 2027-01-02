"use client";

import Link from "next/link";
import { BANDS, dayText, whenText } from "@/lib/learnerProfiles.mjs";
import { Card, Nothing } from "../parts";
import LevelPath from "./LevelPath";
import { Stars } from "./SessionsTab";

const SKILLS = [["speaking", "Speaking"], ["listening", "Listening"], ["reading", "Reading"], ["writing", "Writing"], ["grammar", "Grammar and vocabulary"]];
const HOMEWORK = { ASSIGNED: "Not started", IN_PROGRESS: "Started", SUBMITTED: "Waiting for review", REVIEWED: "Reviewed" };

function Skills({ skills }) {
  const known = SKILLS.filter(([key]) => BANDS.includes(skills[key]));
  return known.length ? (
    <ul className="lp-skills">
      {known.map(([key, label]) => (
        <li key={key}><span>{label}</span><i aria-hidden="true"><b style={{ width: `${((BANDS.indexOf(skills[key]) + 1) / BANDS.length) * 100}%` }} /></i><strong>{skills[key]}</strong></li>
      ))}
    </ul>
  ) : null;
}

export default function LearningTab({ data, prefix }) {
  const { learner, level, reports, homework, lessons, assessments, summary, sessions } = data;
  const current = reports.find((r) => r.status === "published");
  const comments = sessions.filter((s) => s.rating).slice(0, 8);
  return (
    <div className="lp-columns is-even">
      <div className="lp-stack">
        <Card title="Level" aside={<Link className="lp-link" href={`${prefix}/admin/reports/${learner.id}`}>{reports.length ? "Open level reports" : "Write their level report"}</Link>}>
          {level ? <LevelPath band={level.band} /> : <Nothing>No level report published yet.</Nothing>}
          {current ? <Skills skills={current.skills} /> : null}
          {reports.length ? (
            <ul className="lp-lines">{reports.map((r) => <li key={r.id}><div><strong>{r.band}{r.status === "published" ? "" : " (draft)"}</strong><span className="lp-soft" dir="auto">{r.author ? `By ${r.author}` : ""}</span></div><span className="lp-soft">{dayText(r.publishedAt || r.updatedAt)}</span></li>)}</ul>
          ) : null}
        </Card>
        <Card title="What they think of us" aside={summary.ratings ? <span className="lp-soft">{summary.rating} out of 5, from {summary.ratings}</span> : null}>
          {comments.length ? (
            <ul className="lp-lines">{comments.map((s) => <li key={s.id}><div><Stars value={s.rating.stars} />{s.rating.text ? <p dir="auto">“{s.rating.text}”</p> : null}<span className="lp-soft">{s.coach?.name}</span></div><span className="lp-soft">{dayText(s.startAt)}</span></li>)}</ul>
          ) : <Nothing>They haven’t rated a session yet.</Nothing>}
        </Card>
        {assessments.length ? (
          <Card title="Placement test" aside={<Link className="lp-link" href={`${prefix}/admin/intake?userId=${learner.id}`}>Open in Intake</Link>}>
            <ul className="lp-lines">{assessments.map((a) => (
              <li key={a.id}><div><strong>{a.cefr || (a.reviewedAt ? "Reviewed" : "Not reviewed yet")}</strong>{a.feedback ? <p dir="auto">{a.feedback}</p> : null}<details className="lp-more-text"><summary>What they wrote ({a.wordCount} words)</summary><p dir="auto">{a.text}</p></details></div><span className="lp-soft">{dayText(a.createdAt)}</span></li>
            ))}</ul>
          </Card>
        ) : null}
      </div>
      <div className="lp-stack">
        <Card title="Homework" aside={homework.given ? <span className="lp-soft">{homework.done} of {homework.given} handed in{homework.averageScore === null ? "" : `, ${homework.averageScore}% right on average`}</span> : null}>
          {homework.items.length ? (
            <ul className="lp-lines lp-scroll">{homework.items.map((h) => (
              <li key={h.id}><div><Link href={`${prefix}/dashboard/homework/${h.id}`} dir="auto">{h.title}</Link><span className={h.late ? "lp-signal is-bad" : "lp-soft"}>{h.late ? `Late, it was due ${whenText(h.dueAt)}` : HOMEWORK[h.status]}{h.status === "IN_PROGRESS" || h.late ? `, ${h.completedTasks} of ${h.taskCount} tasks done` : ""}{h.score === null ? "" : `, ${h.score}% right`}</span></div><span className="lp-soft">{dayText(h.givenAt)}</span></li>
            ))}</ul>
          ) : <Nothing>No homework given yet.</Nothing>}
        </Card>
        <Card title="Lessons they’ve had">
          {lessons.length ? (
            <ul className="lp-lines lp-scroll">{lessons.map((l) => <li key={l.id}><div><strong dir="auto">{l.title}</strong><span className="lp-soft">{l.level}</span></div><span className="lp-soft">{dayText(l.usedAt)}</span></li>)}</ul>
          ) : <Nothing>Lessons from the lesson maker appear here after they’re taught. For other materials, open the session.</Nothing>}
        </Card>
      </div>
    </div>
  );
}

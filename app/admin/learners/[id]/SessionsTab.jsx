"use client";

import { useState } from "react";
import Link from "next/link";
import { Star } from "lucide-react";
import { OUTCOMES, cancellationText, dayText, sessionsText, timeText, usualTime, weekdayText, whenText } from "@/lib/learnerProfiles.mjs";
import { Card, Nothing, Outcome } from "../parts";

const PAGE = 50;
const KINDS = { ONE_ON_ONE: "One-to-one", GROUP: "Group" };

export function Stars({ value }) {
  return <span className="lp-stars" role="img" aria-label={`${value} out of 5`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={14} aria-hidden="true" className={n <= value ? "is-on" : ""} />)}</span>;
}

function details(s) {
  if (s.outcome === "cancelled") return cancellationText(s.cancellation);
  if (s.absence) return [s.absence.note, s.absence.toReview ? "waiting for your review" : ""].filter(Boolean).join(" · ");
  if (s.outcome !== "attended") return "";
  return [s.feedbackWritten ? "Feedback written" : "No feedback yet", s.homeworkCount ? `${s.homeworkCount} homework` : "no homework"].join(", ");
}

export default function SessionsTab({ data, prefix, filter, onFilter }) {
  const [shown, setShown] = useState(PAGE);
  const { sessions, coaches, summary } = data;
  const list = filter === "all" ? sessions : sessions.filter((s) => s.outcome === filter);
  const usual = usualTime(sessions);
  const choose = (key) => { onFilter(key); setShown(PAGE); };
  return (
    <div className="lp-stack">
      {coaches.length ? (
        <Card title="Who teaches them" aside={usual ? <span className="lp-soft">{usual}</span> : null}>
          <ul className="lp-coaches">{coaches.map((c) => <li key={c.id}><strong dir="auto">{c.name}</strong><span className="lp-soft">{sessionsText(c.sessions)}, last {whenText(c.lastAt)}</span></li>)}</ul>
        </Card>
      ) : null}
      <Card title="Every session" aside={summary.attendanceRate === null ? null : <span className="lp-soft">{summary.attendanceRate}% attendance</span>}>
        <div className="lp-chips" role="group" aria-label="Show">
          <button type="button" className="lp-chip" aria-pressed={filter === "all"} onClick={() => choose("all")}>All <span>{sessions.length}</span></button>
          {Object.entries(OUTCOMES).map(([key, { label }]) => summary[key] || filter === key ? (
            <button key={key} type="button" className="lp-chip" aria-pressed={filter === key} onClick={() => choose(key)}>{label} <span>{summary[key]}</span></button>
          ) : null)}
        </div>
        {list.length ? (
          <ul className="lp-sessions">
            {list.slice(0, shown).map((s) => (
              <li key={s.id}>
                <div className="lp-sessions__when"><strong>{weekdayText(s.startAt)} {dayText(s.startAt)}</strong><span className="lp-soft">{timeText(s.startAt)}{s.endAt ? `, ${Math.round((new Date(s.endAt) - new Date(s.startAt)) / 60000)} min` : ""}</span></div>
                <div className="lp-sessions__what">
                  <Link href={`${prefix}/dashboard/sessions/${s.id}`} dir="auto">{s.title || "Session"}</Link>
                  <span className="lp-soft">{[s.isTrial ? "Free session" : KINDS[s.type], s.coach?.name || "No coach"].join(", ")}</span>
                </div>
                <div className="lp-sessions__how"><Outcome outcome={s.outcome} /><span className="lp-soft" dir="auto">{details(s)}</span></div>
                <div className="lp-sessions__rating">{s.rating ? <><Stars value={s.rating.stars} />{s.rating.text ? <p className="lp-soft" dir="auto">“{s.rating.text}”</p> : null}</> : null}</div>
              </li>
            ))}
          </ul>
        ) : <Nothing>{filter === "all" ? "No sessions yet." : "None of these."}</Nothing>}
        {list.length > shown ? <button type="button" className="lp-btn lp-more" onClick={() => setShown(shown + PAGE)}>Show more</button> : null}
      </Card>
    </div>
  );
}

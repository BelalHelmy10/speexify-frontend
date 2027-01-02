"use client";

import { buildStory, dayText, hoursText, noteKind, timeText, usualTime, weekdayText, whenText } from "@/lib/learnerProfiles.mjs";
import { Card, Nothing } from "@/components/learner-profile/parts";
import { SessionStrip, Story } from "@/components/learner-profile/pieces";
import AboutCard from "./AboutCard";
import LevelPath from "@/components/learner-profile/LevelPath";


function Numbers({ summary, onTab }) {
  const tile = (key, value, label, note, go) => (
    <button key={key} type="button" className={`lp-tile is-${key}`} onClick={go}>
      <strong>{value}</strong><span>{label}</span><small>{note}</small>
    </button>
  );
  const s = summary;
  return (
    <div className="lp-tiles">
      {tile("attended", s.attended, "Attended", s.attended ? `${hoursText(s.minutes)} hours of English` : "None yet", () => onTab("sessions", "attended"))}
      {tile("missed", s.missed, "Missed", s.attendanceRate === null ? "Nothing to measure yet" : `${s.attendanceRate}% attendance`, () => onTab("sessions", "missed"))}
      {tile("excused", s.excused, "Excused", "Told us first", () => onTab("sessions", "excused"))}
      {tile("cancelled", s.cancelled, "Cancelled", "By anyone", () => onTab("sessions", "cancelled"))}
      {tile("upcoming", s.upcoming, "Coming up", s.nextAt ? `Next ${whenText(s.nextAt)}` : "Nothing booked", () => onTab("sessions", "upcoming"))}
      {tile("left", s.hadPackage ? s.sessionsLeft : "–", "Left to book", s.hadPackage ? "In their package" : "No package yet", () => onTab("payments"))}
    </div>
  );
}

function NextAndLast({ sessions }) {
  const next = sessions.filter((s) => s.outcome === "upcoming").at(-1);
  const last = sessions.find((s) => s.outcome === "attended");
  const block = (label, s, none) => (
    <div>
      <p className="lp-soft">{label}</p>
      {s ? <><strong>{weekdayText(s.startAt)} {dayText(s.startAt)}, {timeText(s.startAt)}</strong><p className="lp-soft">{[whenText(s.startAt), s.coach ? `with ${s.coach.name}` : "no coach yet"].join(", ")}</p></> : <strong>{none}</strong>}
    </div>
  );
  return <div className="lp-pair">{block("Next session", next, "Nothing booked")}{block("Last session", last, "None yet")}</div>;
}

export default function OverviewTab({ data, setData, onTab }) {
  const { summary, sessions, notes, level } = data;
  const pinned = notes.filter((n) => n.pinned);
  const message = sessions.find((s) => s.messageToLearner);
  return (
    <div className="lp-stack">
      <Numbers summary={summary} onTab={onTab} />
      <div className="lp-columns">
        <div className="lp-stack">
          <Card title="Session by session"><SessionStrip sessions={sessions} inARow={summary.attendedInARow} note={usualTime(sessions)} /><NextAndLast sessions={sessions} /></Card>
          <Card title="Level" aside={<button type="button" className="lp-link" onClick={() => onTab("learning")}>See their learning</button>}>
            {level ? <LevelPath band={level.band} /> : <Nothing>No level report published yet.</Nothing>}
          </Card>
          {message ? (
            <Card title="Latest words from the coach">
              <blockquote className="lp-quote" dir="auto">{message.messageToLearner}</blockquote>
              <p className="lp-soft">{[message.coach?.name, dayText(message.startAt)].filter(Boolean).join(", ")}</p>
            </Card>
          ) : null}
          <Card title="Their story">
            <Story events={buildStory(data)} />
          </Card>
        </div>
        <div className="lp-stack">
          <AboutCard data={data} setData={setData} />
          <Card title="Pinned notes" aside={<button type="button" className="lp-link" onClick={() => onTab("notes")}>{notes.length ? "All notes" : "Write a note"}</button>}>
            {pinned.length ? pinned.map((n) => <div key={n.id} className="lp-pinned"><p dir="auto">{n.body}</p><p className="lp-soft">{[noteKind(n.kind), n.author, dayText(n.createdAt)].filter(Boolean).join(", ")}</p></div>) : <Nothing>Pin a note and it stays here, in view.</Nothing>}
          </Card>
        </div>
      </div>
    </div>
  );
}

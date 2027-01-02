"use client";

import { Award, CalendarCheck, Gift, Package, Sparkles, UserPlus } from "lucide-react";
import { buildStory, dayText, hoursText, noteKind, timeText, usualTime, weekdayText, whenText, OUTCOMES } from "@/lib/learnerProfiles.mjs";
import { Card, Nothing, OutcomeMark } from "../parts";
import AboutCard from "./AboutCard";
import LevelPath from "./LevelPath";

const STRIP = 40;
const STORY_ICONS = { joined: UserPlus, session: CalendarCheck, milestone: Award, package: Package, level: Sparkles, win: Gift };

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

/** One mark for each session, oldest to newest. */
function SessionStrip({ sessions, summary }) {
  const line = [...sessions].sort((a, b) => new Date(a.startAt) - new Date(b.startAt)).slice(-STRIP);
  if (!line.length) return <Nothing>No sessions yet. They’ll appear here one by one.</Nothing>;
  const used = Object.keys(OUTCOMES).filter((key) => line.some((s) => s.outcome === key));
  const streak = summary.attendedInARow >= 3 ? `${summary.attendedInARow} attended in a row` : "";
  return (
    <>
      <ol className="lp-strip">
        {line.map((s) => {
          const words = `${weekdayText(s.startAt)} ${dayText(s.startAt)}, ${timeText(s.startAt)}: ${OUTCOMES[s.outcome].one}${s.coach ? `, ${s.coach.name}` : ""}`;
          return <li key={s.id} title={words}><OutcomeMark outcome={s.outcome} /><span className="lp-hidden">{words}</span></li>;
        })}
      </ol>
      <p className="lp-legend">{used.map((key) => <span key={key}><OutcomeMark outcome={key} size={10} /> {OUTCOMES[key].label}</span>)}</p>
      <p className="lp-soft">{[sessions.length > STRIP ? `The last ${STRIP} of ${sessions.length}` : "", streak, usualTime(sessions)].filter(Boolean).join(" · ")}</p>
    </>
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
  const story = buildStory(data);
  const pinned = notes.filter((n) => n.pinned);
  const message = sessions.find((s) => s.messageToLearner);
  return (
    <div className="lp-stack">
      <Numbers summary={summary} onTab={onTab} />
      <div className="lp-columns">
        <div className="lp-stack">
          <Card title="Session by session"><SessionStrip sessions={sessions} summary={summary} /><NextAndLast sessions={sessions} /></Card>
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
            <ol className="lp-story">
              {story.map((e, i) => {
                const Icon = STORY_ICONS[e.kind];
                return <li key={`${e.kind}-${e.at}-${i}`}><span className="lp-story__icon" aria-hidden="true"><Icon size={16} /></span><div><strong dir="auto">{e.title}</strong>{e.text ? <p className="lp-soft" dir="auto">{e.text}</p> : null}</div><time dateTime={e.at}>{dayText(e.at)}</time></li>;
              })}
            </ol>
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

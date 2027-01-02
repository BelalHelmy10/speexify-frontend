"use client";

// Parts of a learner's profile drawn the same way for admins, trainers and the
// learner. Without `words` they are in English, as the admin pages are.
import { Award, CalendarCheck, Gift, Package, Sparkles, UserPlus } from "lucide-react";
import { BANDS, OUTCOMES } from "@/lib/learnerProfiles.mjs";
import { pageWords } from "@/lib/learnerPages.mjs";
import { Nothing, OutcomeMark } from "./parts";

const ENGLISH = pageWords("en");
const STRIP = 40;
const SKILLS = ["speaking", "listening", "reading", "writing", "grammar"];
const STORY_ICONS = { joined: UserPlus, session: CalendarCheck, milestone: Award, package: Package, level: Sparkles, win: Gift };

/** The last word of the name in coral, like the other big Speexify headings. */
export function BigName({ name }) {
  const words = name.trim().split(/\s+/);
  const last = words.length > 1 ? words.pop() : null;
  return <h1 dir="auto">{words.join(" ")}{last ? <> <em>{last}</em></> : null}</h1>;
}

/** One mark for each session, oldest to newest. */
export function SessionStrip({ sessions, inARow = 0, note = "", words = ENGLISH }) {
  const line = [...sessions].sort((a, b) => new Date(a.startAt) - new Date(b.startAt)).slice(-STRIP);
  if (!line.length) return <Nothing>{words.stripEmpty}</Nothing>;
  const used = Object.keys(OUTCOMES).filter((key) => line.some((s) => s.outcome === key));
  const foot = [sessions.length > STRIP ? words.lastOf(STRIP, sessions.length) : "", inARow >= 3 ? words.inRow(inARow) : "", note].filter(Boolean).join(" · ");
  return (
    <>
      <ol className="lp-strip">
        {line.map((s) => {
          const text = [words.day(s.startAt), words.time(s.startAt), words.outcomes[s.outcome], s.coach?.name].filter(Boolean).join(words.comma);
          return <li key={s.id} title={text}><OutcomeMark outcome={s.outcome} /><span className="lp-hidden">{text}</span></li>;
        })}
      </ol>
      <p className="lp-legend">{used.map((key) => <span key={key}><OutcomeMark outcome={key} size={10} /> {words.outcomes[key]}</span>)}</p>
      {foot ? <p className="lp-soft">{foot}</p> : null}
    </>
  );
}

export function Story({ events, words = ENGLISH }) {
  return (
    <ol className="lp-story">
      {events.map((e, i) => {
        const Icon = STORY_ICONS[e.kind];
        return <li key={`${e.kind}-${e.at}-${i}`}><span className="lp-story__icon" aria-hidden="true"><Icon size={16} /></span><div><strong>{e.title}</strong>{e.text ? <p className="lp-soft" dir="auto">{e.text}</p> : null}</div><time dateTime={e.at}>{words.day(e.at)}</time></li>;
      })}
    </ol>
  );
}

const share = (band) => `${((BANDS.indexOf(band) + 1) / BANDS.length) * 100}%`;

/** Each skill and its level. With `before`, the level they started from too. */
export function Skills({ skills, before, words = ENGLISH }) {
  const known = SKILLS.filter((key) => BANDS.includes(skills?.[key]));
  if (!known.length) return null;
  return (
    <ul className={`lp-skills${before ? " has-before" : ""}`}>
      {known.map((key) => {
        const from = before && BANDS.includes(before[key]) && before[key] !== skills[key] ? before[key] : null;
        return (
          <li key={key}>
            <span>{words.skills[key]}</span>
            <i aria-hidden="true"><b style={{ width: share(skills[key]) }} />{from ? <u style={{ insetInlineStart: share(from) }} /> : null}</i>
            <strong dir="ltr">{from ? <><small>{from}</small> → </> : null}{skills[key]}</strong>
          </li>
        );
      })}
    </ul>
  );
}

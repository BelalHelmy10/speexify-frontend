"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, FileText, MessageCircle } from "lucide-react";
import { messagesHref } from "@/lib/chat";
import { answerLines, buildStory } from "@/lib/learnerProfiles.mjs";
import { pageWords } from "@/lib/learnerPages.mjs";
import "@/styles/learner-profiles.scss";
import LevelPath from "./LevelPath";
import { Card, Facts, LearnerAvatar, Nothing, Outcome, Stars } from "./parts";
import { BigName, SessionStrip, Skills, Story } from "./pieces";
import useProfile from "./useProfile";

const PAGE = 30;
const BAD = new Set(["missed_in_a_row"]);

function theirTime(timezone, w) {
  try {
    return timezone && timezone !== Intl.DateTimeFormat().resolvedOptions().timeZone ? w.theirTime(w.time(new Date(), timezone)) : "";
  } catch {
    return "";
  }
}

const coachName = (s, w) => (s.mine ? w.you : s.coach?.name);

function Overview({ data, w }) {
  const { about, told, sessions, summary, coaches } = data;
  const last = sessions.find((s) => s.messageToLearner || s.futureSteps);
  const facts = ["goal", "focus", "job", "interests", "livesIn"].map((key) => [w.about[key], about[key]]);
  // Their own answers, as they wrote them on the sign-up form.
  const answers = [...(told.goal ? [[w.toldGoal, told.goal]] : []), ...Object.entries(told.answers).map(([key, value]) => [w.toldKeys[key], answerLines({ [key]: value })[0]?.[1]])].filter(([, value]) => value);
  return (
    <div className="lp-columns">
      <div className="lp-stack">
        {about.goodToKnow ? <section className="lp-card lp-know"><h2>{w.about.goodToKnow}</h2><p dir="auto">{about.goodToKnow}</p></section> : null}
        <Card title={w.lastTime}>
          {last ? (
            <>
              {last.messageToLearner ? <blockquote className="lp-quote" dir="auto">{last.messageToLearner}</blockquote> : null}
              {last.futureSteps ? <div className="lp-next"><h3>{w.nextTime}</h3><p dir="auto">{last.futureSteps}</p></div> : null}
              <p className="lp-soft">{[coachName(last, w), w.day(last.startAt)].filter(Boolean).join(" · ")}</p>
            </>
          ) : <Nothing>{w.noFeedback}</Nothing>}
        </Card>
        <Card title={w.strip} aside={summary.attendanceRate === null ? null : <span className="lp-soft">{w.attendance(summary.attendanceRate)}</span>}>
          <SessionStrip sessions={sessions} inARow={summary.attendedInARow} words={w} />
        </Card>
        <Card title={w.storyTitle}><Story events={buildStory(data, w.story)} words={w} /></Card>
      </div>
      <div className="lp-stack">
        <Card title={w.aboutThem}>{facts.some(([, v]) => v) ? <Facts rows={facts} /> : <Nothing>{w.aboutEmpty}</Nothing>}</Card>
        {answers.length ? <Card title={w.told}><Facts rows={answers} /></Card> : null}
        {coaches.length > 1 ? <Card title={w.coachesTitle}><ul className="lp-coaches">{coaches.map((c) => <li key={c.id}><strong dir="auto">{c.name}</strong><span className="lp-soft">{w.sessions(c.sessions)}</span></li>)}</ul></Card> : null}
      </div>
    </div>
  );
}

function Sessions({ data, w }) {
  const [filter, setFilter] = useState("all");
  const [shown, setShown] = useState(PAGE);
  const { sessions, summary } = data;
  const list = filter === "all" ? sessions : sessions.filter((s) => s.outcome === filter);
  const chip = (key, label, n) => <button key={key} type="button" className="lp-chip" aria-pressed={filter === key} onClick={() => { setFilter(key); setShown(PAGE); }}>{label} <span>{w.n(n)}</span></button>;
  const details = (s) => (s.outcome === "cancelled" ? w.cancelledBy[s.cancelledBy] || "" : s.absenceNote ? s.absenceNote : s.outcome === "attended" ? (s.feedbackWritten ? w.written : w.notWritten) : "");
  return (
    <Card title={w.every}>
      <div className="lp-chips" role="group" aria-label={w.every}>{chip("all", w.all, sessions.length)}{Object.keys(w.outcomes).map((key) => (summary[key] ? chip(key, w.outcomes[key], summary[key]) : null))}</div>
      {list.length ? (
        <ul className="lp-sessions">
          {list.slice(0, shown).map((s) => (
            <li key={s.id}>
              <div className="lp-sessions__when"><strong>{w.weekday(s.startAt)} {w.day(s.startAt)}</strong><span className="lp-soft">{w.time(s.startAt)}</span></div>
              <div className="lp-sessions__what">
                {s.mine ? <Link href={`${w.prefix}/dashboard/sessions/${s.id}`} dir="auto">{s.title}</Link> : <strong dir="auto">{s.title}</strong>}
                <span className="lp-soft">{[s.isTrial ? w.free : s.type === "GROUP" ? w.group : "", coachName(s, w)].filter(Boolean).join(" · ")}</span>
              </div>
              <div className="lp-sessions__how"><Outcome outcome={s.outcome} label={w.outcomes[s.outcome]} /><span className="lp-soft" dir="auto">{details(s)}</span></div>
              <div className="lp-sessions__rating">{s.rating ? <><Stars value={s.rating.stars} label={`${w.n(s.rating.stars)} / ${w.n(5)}`} />{s.rating.text ? <p className="lp-soft" dir="auto">“{s.rating.text}”</p> : null}</> : null}</div>
            </li>
          ))}
        </ul>
      ) : <Nothing>{sessions.length ? w.none : w.stripEmpty}</Nothing>}
      {list.length > shown ? <button type="button" className="lp-btn lp-more" onClick={() => setShown(shown + PAGE)}>{w.more}</button> : null}
    </Card>
  );
}

function Learning({ data, w }) {
  const { level, reports, homework, lessons } = data;
  const hwText = (h) => [h.late ? w.lateSince(w.day(h.dueAt)) : w.hw[h.status], h.late || h.status === "IN_PROGRESS" ? w.tasks(h.completedTasks, h.taskCount) : "", h.score === null ? "" : w.right(h.score)].filter(Boolean).join(" · ");
  return (
    <div className="lp-columns is-even">
      <Card title={w.level}>
        {level ? <LevelPath band={level.band} words={w} /> : <Nothing>{w.noLevel}</Nothing>}
        {reports[0] ? <Skills skills={reports[0].skills} words={w} /> : null}
        {reports.length ? <ul className="lp-lines">{reports.map((r) => <li key={r.id}><div><strong><bdi>{r.band}</bdi></strong><span className="lp-soft" dir="auto">{r.author}</span></div><span className="lp-soft">{w.day(r.publishedAt)}</span></li>)}</ul> : null}
      </Card>
      <div className="lp-stack">
        <Card title={w.homework} aside={homework.given ? <span className="lp-soft">{w.handedIn(homework.done, homework.given)}</span> : null}>
          {homework.items.length ? (
            <ul className="lp-lines lp-scroll">{homework.items.map((h) => <li key={h.id}><div>{h.mine ? <Link href={`${w.prefix}/dashboard/homework/${h.id}`} dir="auto">{h.title}</Link> : <strong dir="auto">{h.title}</strong>}<span className={h.late ? "lp-signal is-bad" : "lp-soft"}>{hwText(h)}</span></div><span className="lp-soft">{w.day(h.givenAt)}</span></li>)}</ul>
          ) : <Nothing>{w.noHomework}</Nothing>}
        </Card>
        <Card title={w.lessons}>
          {lessons.length ? <ul className="lp-lines lp-scroll">{lessons.map((l) => <li key={l.id}><div><strong dir="auto">{l.title}</strong><span className="lp-soft"><bdi>{l.level}</bdi></span></div><span className="lp-soft">{w.day(l.usedAt)}</span></li>)}</ul> : <Nothing>{w.noLessons}</Nothing>}
        </Card>
      </div>
    </div>
  );
}

const TABS = [["overview", Overview], ["sessions", Sessions], ["learning", Learning]];

/** A learner's page for a trainer who teaches them (/dashboard/learners/<id>). */
export default function TrainerLearner({ id, locale }) {
  const w = pageWords(locale);
  const { data, error, load } = useProfile(`/teaching/learners/${id}`);
  const [tab, setTab] = useState("overview");
  const name = data ? data.learner.name || `#${id}` : "";
  useEffect(() => {
    if (name) document.title = `${name} | Speexify`;
  }, [name]);

  function moveTab(event) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const at = TABS.findIndex(([key]) => key === tab);
    const next = TABS[(at + (w.dir === "rtl" ? -step : step) + TABS.length) % TABS.length][0];
    setTab(next);
    document.getElementById(`learner-tab-${next}`)?.focus();
  }

  const mine = (data?.sessions || []).filter((s) => s.mine && s.outcome === "attended").length > 0;
  const Body = TABS.find(([key]) => key === tab)[1];
  return (
    <main className="lp lp--light" dir={w.dir} lang={w.locale}>
      <Link className="lp-back" href={`${w.prefix}/dashboard/learners`}><ArrowLeft size={17} aria-hidden="true" className="lp-flip" /> {w.back}</Link>
      {error === "NOT_YOUR_LEARNER" ? (
        <div className="lp-empty" role="alert"><strong>{w.notYours}</strong><p>{w.notYoursText}</p></div>
      ) : error ? (
        <div className="lp-error" role="alert"><span>{w.loadFailed}</span><button type="button" className="lp-btn" onClick={load}>{w.tryAgain}</button></div>
      ) : !data ? <p className="lp-empty" role="status">{w.loading}</p> : (
        <>
          <header className="lp-hero">
            {data.level ? <span className="lp-hero__ghost" aria-hidden="true">{data.level.band}</span> : null}
            <LearnerAvatar learner={data.learner} size={104} />
            <div className="lp-hero__main">
              {data.level ? <div className="lp-hero__badges"><span className="lp-stage is-level">{w.level}&nbsp;<bdi>{data.level.band}</bdi></span></div> : null}
              <BigName name={name} />
              <p className="lp-soft">{[data.summary.nextAt ? `${w.nextWord}: ${w.when(data.summary.nextAt)}${w.comma}${w.time(data.summary.nextAt)}` : w.noneBooked, theirTime(data.learner.timezone, w)].filter(Boolean).join(" · ")}</p>
              <div className="lp-hero__actions">
                <Link className="lp-btn lp-btn--main" href={messagesHref(w.locale, { with: id })}><MessageCircle size={18} aria-hidden="true" /> {w.message}</Link>
                {mine ? <Link className="lp-btn" href={`${w.prefix}/dashboard/units?learner=${id}`}><BookOpen size={18} aria-hidden="true" /> {w.units}</Link> : null}
                {mine ? <Link className="lp-btn" href={`${w.prefix}/dashboard/reports/${id}`}><FileText size={18} aria-hidden="true" /> {w.levelReport}</Link> : null}
              </div>
            </div>
          </header>
          {data.attention.length ? (
            <section className="lp-attention"><ul>{data.attention.map((s) => { const [title, text] = w.signals[s.code](s); return <li key={s.code} className={BAD.has(s.code) ? "is-bad" : s.code === "birthday" ? "is-good" : "is-soon"}><div><strong>{title}</strong><span>{text}</span></div></li>; })}</ul></section>
          ) : null}
          <div className="lp-tabs" role="tablist" aria-label={name}>
            {TABS.map(([key]) => <button key={key} type="button" role="tab" id={`learner-tab-${key}`} aria-selected={tab === key} aria-controls="learner-panel" tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)} onKeyDown={moveTab}>{w.tabs[key]}</button>)}
          </div>
          <div role="tabpanel" id="learner-panel" aria-labelledby={`learner-tab-${tab}`}><Body data={data} w={w} /></div>
        </>
      )}
    </main>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, NotebookPen, Pencil } from "lucide-react";
import api from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import { buildStory } from "@/lib/learnerProfiles.mjs";
import { nextGoal, pageWords, thenAndNow } from "@/lib/learnerPages.mjs";
import "@/styles/learner-profiles.scss";
import LevelPath from "./LevelPath";
import { Card, Facts, LearnerAvatar, Nothing, Outcome, Stars } from "./parts";
import { BigName, Skills, Story } from "./pieces";
import useProfile from "./useProfile";

const FEW = 5;
const FIELDS = ["goal", "job", "interests"];

/** What they do next: open the booked session, try a free one, book, or choose a package. */
function nextStep({ sessions, summary }, w) {
  const next = sessions.filter((s) => s.outcome === "upcoming").at(-1);
  if (next) return [`/dashboard/sessions/${next.id}`, w.own.openNext];
  if (!summary.hadPackage && !summary.attended) return ["/trial-booking", w.own.tryFree];
  return summary.sessionsLeft >= 1 ? ["/calendar", w.own.book] : ["/packages", w.own.choose];
}

function Numbers({ summary: s, w }) {
  const hours = s.minutes / 60;
  const shown = hours >= 10 ? Math.round(hours) : Math.round(hours * 10) / 10;
  const tiles = [
    ["attended", w.n(s.attended), w.own.attended],
    ["hours", w.n(shown), w.own.hours],
    s.attendedInARow >= 3 ? ["row", w.n(s.attendedInARow), w.own.row] : ["upcoming", w.n(s.upcoming), w.own.booked],
    ...(s.hadPackage ? [["left", w.n(s.sessionsLeft), w.own.left]] : []),
  ];
  const goal = nextGoal(s.attended);
  return (
    <section>
      <div className={`lp-tiles is-own is-${tiles.length}`}>{tiles.map(([key, value, label]) => <div key={key} className={`lp-tile is-${key}`}><strong>{value}</strong><span>{label}</span></div>)}</div>
      {s.attended ? <p className="lp-goal"><i aria-hidden="true"><b style={{ width: `${(s.attended / goal) * 100}%` }} /></i>{w.own.toNext(goal - s.attended, goal)}</p> : null}
    </section>
  );
}

function CoachWords({ sessions, w }) {
  const last = sessions.find((s) => s.messageToLearner || s.futureSteps);
  return (
    <Card title={w.own.coachTitle}>
      {last ? (
        <>
          {last.messageToLearner ? <blockquote className="lp-quote" dir="auto">{last.messageToLearner}</blockquote> : null}
          <p className="lp-soft">{[last.coach?.name, w.day(last.startAt)].filter(Boolean).join(" · ")}</p>
          {last.futureSteps ? <div className="lp-next"><h3>{w.own.workOn}</h3><p dir="auto">{last.futureSteps}</p></div> : null}
          <Link className="lp-link" href={`${w.prefix}/dashboard/feedback/${last.id}`}>{w.own.openFeedback}</Link>
        </>
      ) : <Nothing>{w.own.coachEmpty}</Nothing>}
    </Card>
  );
}

function Level({ level, reports, w }) {
  const change = thenAndNow(reports);
  return (
    <Card title={w.own.levelTitle} aside={level ? <Link className="lp-link" href={`${w.prefix}/dashboard/level`}>{w.own.openReport}</Link> : null}>
      {level ? <LevelPath band={level.band} words={w} /> : <Nothing>{w.own.levelEmpty}</Nothing>}
      {change ? <p className="lp-then"><span>{w.own.then}{w.comma}{w.day(change.then.publishedAt)}: <strong><bdi>{change.then.band}</bdi></strong></span><ArrowRight size={18} aria-hidden="true" className="lp-flip" /><span>{w.own.now}: <strong><bdi>{change.now.band}</bdi></strong></span></p> : null}
      {reports[0] ? <Skills skills={reports[0].skills} before={change?.then.skills} words={w} /> : null}
    </Card>
  );
}

function Sessions({ sessions, w }) {
  const [shown, setShown] = useState(FEW);
  return (
    <Card title={w.own.sessionsTitle}>
      {sessions.length ? (
        <ul className="lp-lines">
          {sessions.slice(0, shown).map((s) => (
            <li key={s.id}>
              <div><Link href={`${w.prefix}/dashboard/sessions/${s.id}`} dir="auto">{s.title}</Link><span className="lp-soft">{[`${w.weekday(s.startAt)} ${w.day(s.startAt)}`, w.time(s.startAt), s.isTrial ? w.free : "", s.coach?.name].filter(Boolean).join(" · ")}</span>{s.rating ? <Stars value={s.rating} label={w.own.rated(s.rating)} /> : null}</div>
              <Outcome outcome={s.outcome} label={w.outcomes[s.outcome]} />
            </li>
          ))}
        </ul>
      ) : <Nothing>{w.own.sessionsEmpty}</Nothing>}
      {sessions.length > shown ? <button type="button" className="lp-btn lp-more" onClick={() => setShown(shown + 20)}>{w.more}</button> : null}
    </Card>
  );
}

function AboutMe({ about, onSaved, w }) {
  const { toast } = useToast();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const filled = FIELDS.some((key) => about[key]);
  async function save(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.patch("/me/journey/about", form);
      onSaved(data.about);
      setForm(null);
      toast.success(w.own.saved);
    } catch {
      toast.error(w.own.saveFailed);
    } finally {
      setSaving(false);
    }
  }
  return (
    <Card title={w.own.aboutTitle} aside={form ? null : <button type="button" className="lp-link" onClick={() => setForm(Object.fromEntries(FIELDS.map((key) => [key, about[key] || ""])))}><Pencil size={15} aria-hidden="true" /> {filled ? w.own.edit : w.own.fill}</button>}>
      {form ? (
        <form className="lp-form" onSubmit={save}>
          {FIELDS.map((key) => <label key={key} className="lp-field"><span>{w.own.about[key]}</span><textarea rows={2} dir="auto" maxLength={1000} placeholder={w.own.hints[key]} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>)}
          <div className="lp-form__foot"><button type="button" className="lp-btn" onClick={() => setForm(null)}>{w.own.cancel}</button><button className="lp-btn lp-btn--main" disabled={saving}>{saving ? w.own.saving : w.own.save}</button></div>
        </form>
      ) : <>{filled ? <Facts rows={FIELDS.map((key) => [w.own.about[key], about[key]])} /> : null}<p className={`lp-soft${filled ? " lp-why" : ""}`}>{w.own.aboutWhy}</p></>}
    </Card>
  );
}

function Package({ packages, w }) {
  const open = packages.filter((p) => ["active", "not_started"].includes(p.state));
  if (!open.length) return null;
  return (
    <Card title={w.own.packageTitle}>
      <ul className="lp-packs">{open.map((p) => {
        const share = (n) => `${p.sessions.total ? Math.min(100, (n / p.sessions.total) * 100) : 0}%`;
        return <li key={p.id}><strong dir="auto">{p.title}</strong><div className="lp-meter" aria-hidden="true"><i className="is-done" style={{ width: share(p.sessions.done) }} /><i className="is-booked" style={{ width: share(p.sessions.upcoming) }} /></div><p>{w.own.packageLine(p.sessions)}</p>{p.expiresAt ? <p className="lp-soft">{w.own.ends(w.day(p.expiresAt))}</p> : null}</li>;
      })}</ul>
    </Card>
  );
}

/** The learner's own page (/dashboard/progress). */
export default function MyJourney({ locale }) {
  const w = pageWords(locale);
  const { data, setData, error, load } = useProfile("/me/journey");
  if (!data) {
    return (
      <main className="lp lp--light" dir={w.dir} lang={w.locale}>
        {error ? <div className="lp-error" role="alert"><span>{w.loadFailed}</span><button type="button" className="lp-btn" onClick={load}>{w.tryAgain}</button></div> : <p className="lp-empty" role="status">{w.loading}</p>}
      </main>
    );
  }
  const [href, label] = nextStep(data, w);
  const story = buildStory({ ...data, courses: data.packages }, w.story);
  return (
    <main className="lp lp--light" dir={w.dir} lang={w.locale}>
      <header className="lp-hero">
        {data.level ? <span className="lp-hero__ghost" aria-hidden="true">{data.level.band}</span> : null}
        <LearnerAvatar learner={data.learner} size={104} />
        <div className="lp-hero__main">
          <p className="lp-hero__kicker">{w.own.kicker}</p>
          <BigName name={data.learner.name || w.own.fallback} />
          <p className="lp-soft">{[w.own.since(w.fullDay(data.learner.createdAt)), data.summary.nextAt ? `${w.nextWord}: ${w.when(data.summary.nextAt)}${w.comma}${w.time(data.summary.nextAt)}` : ""].filter(Boolean).join(" · ")}</p>
          <div className="lp-hero__actions"><Link className="lp-btn lp-btn--main" href={`${w.prefix}${href}`}>{label}</Link></div>
        </div>
      </header>
      <div className="lp-stack lp-own">
        <Numbers summary={data.summary} w={w} />
        <div className="lp-columns">
          <div className="lp-stack">
            <CoachWords sessions={data.sessions} w={w} />
            <Level level={data.level} reports={data.reports} w={w} />
            <Sessions sessions={data.sessions} w={w} />
          </div>
          <div className="lp-stack">
            <AboutMe about={data.about} onSaved={(about) => setData((d) => ({ ...d, about }))} w={w} />
            <Package packages={data.packages} w={w} />
            <Card title={w.own.more}>
              <p className="lp-links"><Link className="lp-link" href={`${w.prefix}/dashboard/homework`}><NotebookPen size={17} aria-hidden="true" /> {w.own.homework(data.homework.waiting)}</Link><Link className="lp-link" href={`${w.prefix}/dashboard/units`}><BookOpen size={17} aria-hidden="true" /> {w.own.units}</Link></p>
            </Card>
            <Card title={w.own.storyTitle}><Story events={story} words={w} />{data.summary.attended ? null : <p className="lp-soft">{w.own.storyStart}</p>}</Card>
            {data.coaches.some((c) => c.name) ? <Card title={w.own.coaches}><ul className="lp-coaches">{data.coaches.filter((c) => c.name).map((c) => <li key={c.id}><strong dir="auto">{c.name}</strong><span className="lp-soft">{w.sessions(c.sessions)}</span></li>)}</ul></Card> : null}
          </div>
        </div>
      </div>
    </main>
  );
}

"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import LearnerLink from "@/components/admin/LearnerLink";
import { pageWords } from "@/lib/learnerPages.mjs";
import "@/styles/learner-profiles.scss";
import { LearnerAvatar } from "./parts";
import useProfile from "./useProfile";

const time = (value) => (value ? new Date(value).getTime() : null);
/** Whoever they see next comes first, then the latest sessions. */
const bySession = (a, b) => (time(a.nextAt) ?? Infinity) < (time(b.nextAt) ?? Infinity) ? -1 : (time(a.nextAt) ?? Infinity) > (time(b.nextAt) ?? Infinity) ? 1 : (time(b.lastAt) ?? 0) - (time(a.lastAt) ?? 0);

/** A trainer's learners (/dashboard/learners). */
export default function TrainerLearners({ locale }) {
  const w = pageWords(locale);
  const { data, error, load } = useProfile("/teaching/learners");
  const [query, setQuery] = useState("");
  const text = query.trim().toLowerCase();
  const learners = data?.items || [];
  const shown = learners.filter((l) => !text || [l.name, l.level].some((v) => v?.toLowerCase().includes(text))).sort(bySession);
  return (
    <main className="lp lp--light" dir={w.dir} lang={w.locale}>
      <header className="lp-top"><h1>{w.listTitle}</h1><p className="lp-soft">{data ? w.listSub(learners.length) : ""}</p></header>
      {error ? <div className="lp-error" role="alert"><span>{w.loadFailed}</span><button type="button" className="lp-btn" onClick={load}>{w.tryAgain}</button></div> : null}
      {learners.length > 5 ? (
        <div className="lp-bar"><label className="lp-search"><Search size={18} aria-hidden="true" /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={w.search} aria-label={w.search} /></label></div>
      ) : null}
      {!data ? (error ? null : <p className="lp-empty" role="status">{w.loading}</p>) : shown.length ? (
        <ul className="lp-list">
          {shown.map((l) => (
            <li key={l.id} className="lp-row is-trainer">
              <div className="lp-row__who">
                <LearnerAvatar learner={l} size={44} />
                <div><LearnerLink id={l.id} className="lp-row__name" dir="auto">{l.name || `#${l.id}`}</LearnerLink>{l.level ? <p className="lp-soft"><bdi>{l.level}</bdi></p> : null}</div>
              </div>
              <div className="lp-row__dates">
                <p>{l.nextAt ? <>{w.nextWord}: <strong>{w.when(l.nextAt)}</strong>{w.comma}{w.time(l.nextAt)}</> : w.noneBooked}</p>
                {l.lastAt ? <p className="lp-soft">{w.lastWord}: {w.when(l.lastAt)}</p> : null}
                {l.missedInARow >= 2 ? <p className="lp-signal is-bad">{w.missedRow(l.missedInARow)}</p> : null}
              </div>
              <div className="lp-row__counts">
                {["attended", "missed", "cancelled"].map((key) => <span key={key} className={`lp-count${l[key] ? ` is-${key}` : ""}`}><b>{w.n(l[key])}</b> {w.counts[key]}</span>)}
              </div>
            </li>
          ))}
        </ul>
      ) : <div className="lp-empty"><strong>{learners.length ? w.noMatch : w.noLearners}</strong>{learners.length ? null : <p>{w.noLearnersText}</p>}</div>}
    </main>
  );
}

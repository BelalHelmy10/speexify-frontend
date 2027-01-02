"use client";

// A coach's learners: who has a report, who needs one, and trials an admin
// still has to link to an account.
import LearnerLink from "@/components/admin/LearnerLink";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import api from "@/lib/api";
import { EDITOR_COPY, formatDay } from "./editorCopy";
import "@/styles/placement-report.scss";

export default function CoachReports({ locale = "en", prefix = "" }) {
  const c = EDITOR_COPY[locale] || EDITOR_COPY.en;
  const [value, setValue] = useState({ status: "loading", learners: [], unlinkedTrials: [] });
  const [q, setQ] = useState("");
  const [needsOnly, setNeedsOnly] = useState(false);

  const load = useCallback(async () => {
    setValue((v) => ({ ...v, status: "loading" }));
    try {
      const { data } = await api.get("/placement-reports/learners");
      setValue({ status: "ready", learners: data.learners || [], unlinkedTrials: data.unlinkedTrials || [] });
    } catch {
      setValue({ status: "error", learners: [], unlinkedTrials: [] });
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const { status, learners, unlinkedTrials } = value;
  const shown = useMemo(() => {
    const text = q.trim().toLocaleLowerCase();
    return learners.filter((l) => (!needsOnly || !l.current) && (!text || l.name.toLocaleLowerCase().includes(text)));
  }, [learners, q, needsOnly]);

  return (
    <main className="pr-page" dir={locale === "ar" ? "rtl" : "ltr"} lang={locale}>
      <div>
        <h1 className="pr-page__title">{c.listTitle}</h1>
        <p className="pr-page__sub">{c.listSub}</p>
      </div>

      {status === "loading" ? (
        <p className="pr-hint" role="status">{c.loading}</p>
      ) : status === "error" ? (
        <section className="pr-empty" role="alert">
          <h2>{c.loadFailed}</h2>
          <button type="button" className="pr-download" onClick={load}>{c.tryAgain}</button>
        </section>
      ) : (
        <>
          {learners.length ? (
            <>
              <div className="pr-toolbar">
                <input
                  type="search"
                  className="pr-coach__search"
                  aria-label={c.search}
                  placeholder={c.search}
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
                <div className="pr-lang">
                  <div className="pr-lang__group" role="group" aria-label={c.listTitle}>
                    <button type="button" aria-pressed={!needsOnly} onClick={() => setNeedsOnly(false)}>{c.filterAll}</button>
                    <button type="button" aria-pressed={needsOnly} onClick={() => setNeedsOnly(true)}>
                      {c.filterNeeds} ({learners.filter((l) => !l.current).length})
                    </button>
                  </div>
                </div>
              </div>
              {shown.length ? (
                <ul className="pr-coach">
                  {shown.map((l) => (
                    <li key={l.id} className="pr-coach__row">
                      <div className="pr-coach__who">
                        <strong><bdi><LearnerLink id={l.id}>{l.name}</LearnerLink></bdi></strong>
                        <span>{c[`via_${l.via}`]} · {formatDay(l.lastAt, locale)}</span>
                      </div>
                      <div className="pr-coach__chips">
                        {l.current ? (
                          <span className="pr-coach__chip is-level">
                            <bdi>{l.current.band}</bdi> · {formatDay(l.current.publishedAt, locale)}
                          </span>
                        ) : (
                          <span className="pr-coach__chip">{c.noReport}</span>
                        )}
                        {l.hasDraft ? <span className="pr-coach__chip is-draft">{c.draftChip}</span> : null}
                      </div>
                      <Link
                        href={`${prefix}/dashboard/reports/${l.id}`}
                        className={l.current && !l.hasDraft ? "pr-admin__btn" : "pr-download"}
                      >
                        {l.hasDraft ? c.continue : l.current ? c.open : c.write}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="pr-hint" role="status">{c.noMatch}</p>
              )}
            </>
          ) : (
            <section className="pr-empty">
              <h2>{c.emptyTitle}</h2>
              <p>{c.emptyBody}</p>
            </section>
          )}

          {unlinkedTrials.length ? (
            <section className="pr-empty">
              <h2>{c.unlinkedTitle}</h2>
              <p>{c.unlinkedBody}</p>
              <ul className="pr-coach__trials">
                {unlinkedTrials.map((t) => (
                  <li key={t.id}><strong><bdi>{t.name}</bdi></strong> · {formatDay(t.startAt, locale, true)}</li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </main>
  );
}

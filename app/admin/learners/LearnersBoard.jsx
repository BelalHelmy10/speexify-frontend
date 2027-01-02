"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { Search } from "lucide-react";
import api from "@/lib/api";
import LearnerLink from "@/components/admin/LearnerLink";
import { LIST_FILTERS, SORTS, attentionText, dayText, matchesLearner, timeText, whenText } from "@/lib/learnerProfiles.mjs";
import { LearnerAvatar, StageBadge } from "@/components/learner-profile/parts";

const PAGE = 60;

// The search, filter and order stay in the address, so Back returns to them.
function readView() {
  const search = new URLSearchParams(window.location.search);
  const known = (list, value, fallback) => (list.some(([id]) => id === value) ? value : fallback);
  return { q: search.get("q") || "", show: known(LIST_FILTERS, search.get("show"), "all"), sort: known(SORTS, search.get("sort"), "recent") };
}

function Row({ learner }) {
  const signal = learner.attention[0] && attentionText(learner.attention[0]);
  const count = (n, label, tone) => <span className={`lp-count${n ? ` is-${tone}` : ""}`}><b>{n}</b> {label}</span>;
  return (
    <li className="lp-row">
      <div className="lp-row__who">
        <LearnerAvatar learner={learner} size={44} />
        <div>
          <LearnerLink id={learner.id} className="lp-row__name" dir="auto">{learner.name || learner.email}</LearnerLink>
          <p className="lp-soft">{[learner.level, learner.coach && `with ${learner.coach.name}`].filter(Boolean).join(" · ") || learner.email}</p>
          {learner.tags.length ? <p className="lp-tags">{learner.tags.slice(0, 4).map((tag) => <span key={tag} className="lp-tag" dir="auto">{tag}</span>)}</p> : null}
        </div>
      </div>
      <div className="lp-row__stage">
        <StageBadge stage={learner.stage} />
        {signal ? <p className={`lp-signal is-${signal.tone}`}>{signal.title}</p> : null}
      </div>
      <div className="lp-row__counts">
        {count(learner.attended, "attended", "attended")}
        {count(learner.missed, "missed", "missed")}
        {count(learner.cancelled, "cancelled", "cancelled")}
      </div>
      <div className="lp-row__dates">
        <p>{learner.nextAt ? <>Next <strong>{whenText(learner.nextAt)}</strong>, {timeText(learner.nextAt)}</> : "Nothing booked"}</p>
        <p className="lp-soft">{learner.lastAt ? `Last ${whenText(learner.lastAt)}` : `Joined ${dayText(learner.createdAt)}`}</p>
      </div>
      <div className="lp-row__left">
        {learner.hadPackage ? <><strong>{learner.sessionsLeft}</strong><span className="lp-soft">left</span></> : <span className="lp-soft">No package</span>}
      </div>
    </li>
  );
}

export default function LearnersBoard() {
  const pathname = usePathname();
  const [learners, setLearners] = useState(null);
  const [error, setError] = useState("");
  const [view, setView] = useState({ q: "", show: "all", sort: "recent" });
  const [shown, setShown] = useState(PAGE);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/admin/learner-profiles", { params: { t: Date.now() } });
      setLearners(data.items);
      setError("");
    } catch {
      setError("Couldn’t load your learners. Check your connection and try again.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only known in the browser
    setView(readView());
    load();
  }, [load]);

  function change(next) {
    const merged = { ...view, ...next };
    setView(merged);
    setShown(PAGE);
    const search = new URLSearchParams();
    if (merged.q.trim()) search.set("q", merged.q.trim());
    if (merged.show !== "all") search.set("show", merged.show);
    if (merged.sort !== "recent") search.set("sort", merged.sort);
    window.history.replaceState(null, "", `${pathname}${search.size ? `?${search}` : ""}`);
  }

  const found = useMemo(() => (learners || []).filter((l) => matchesLearner(l, view.q)), [learners, view.q]);
  const list = useMemo(() => {
    const [, , keep] = LIST_FILTERS.find(([id]) => id === view.show);
    const [, , order] = SORTS.find(([id]) => id === view.sort);
    return found.filter(keep).sort(order);
  }, [found, view.show, view.sort]);
  const learning = (learners || []).filter((l) => l.stage === "learning").length;

  return (
    <div className="adm-admin-modern lp" dir="ltr" lang="en">
      <div className="lp-page">
        <header className="lp-top">
          <h1>Learners</h1>
          <p className="lp-soft">{learners ? `${learners.length} ${learners.length === 1 ? "person" : "people"}, ${learning} learning now. Open a name to see everything about them.` : "Everyone who learns with us."}</p>
        </header>

        {error ? <div className="lp-error" role="alert"><span>{error}</span><button type="button" className="lp-btn" onClick={load}>Try again</button></div> : null}

        <div className="lp-bar">
          <label className="lp-search">
            <Search size={18} aria-hidden="true" />
            <input type="search" value={view.q} onChange={(e) => change({ q: e.target.value })} placeholder="Name, number, email, level, coach or tag" aria-label="Search learners" />
          </label>
          <label className="lp-sort">
            <span>Order</span>
            <select value={view.sort} onChange={(e) => change({ sort: e.target.value })}>
              {SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        </div>
        <div className="lp-chips" role="group" aria-label="Show">
          {LIST_FILTERS.map(([id, label, keep]) => {
            const count = found.filter(keep).length;
            return count || id === "all" || id === view.show ? (
              <button key={id} type="button" className="lp-chip" aria-pressed={view.show === id} onClick={() => change({ show: id })}>{label} <span>{count}</span></button>
            ) : null;
          })}
        </div>

        {!learners ? (error ? null : <p className="lp-empty" role="status">Loading…</p>) : list.length ? (
          <>
            <ul className="lp-list">{list.slice(0, shown).map((l) => <Row key={l.id} learner={l} />)}</ul>
            {list.length > shown ? <button type="button" className="lp-btn lp-more" onClick={() => setShown(shown + PAGE)}>Show more ({list.length - shown} left)</button> : null}
          </>
        ) : (
          <div className="lp-empty">
            <strong>{learners.length ? "Nobody matches" : "No learners yet"}</strong>
            <p>{learners.length ? "Try another word or filter." : "People who make an account will show here."}</p>
            {learners.length ? <button type="button" className="lp-btn" onClick={() => change({ q: "", show: "all" })}>Show everyone</button> : null}
          </div>
        )}
      </div>
    </div>
  );
}

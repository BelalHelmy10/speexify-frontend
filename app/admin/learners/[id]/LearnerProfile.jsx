"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, CalendarPlus, ChevronRight, Eye, Mail, MessageCircle, Phone } from "lucide-react";
import api, { clearCsrfToken } from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import { attentionText, fullDay, timeText } from "@/lib/learnerProfiles.mjs";
import { LearnerAvatar, StageBadge, apiError } from "../parts";
import OverviewTab from "./OverviewTab";
import SessionsTab from "./SessionsTab";
import LearningTab from "./LearningTab";
import PaymentsTab from "./PaymentsTab";
import NotesTab from "./NotesTab";
import AccountTab from "./AccountTab";

const TABS = [
  ["overview", "Overview", OverviewTab],
  ["sessions", "Sessions", SessionsTab],
  ["learning", "Learning", LearningTab],
  ["payments", "Payments", PaymentsTab],
  ["notes", "Notes", NotesTab],
  ["account", "Account", AccountTab],
];
const ATTENTION_SHOWN = 4;
const readTab = () => {
  const tab = new URLSearchParams(window.location.search).get("tab");
  return TABS.some(([id]) => id === tab) ? tab : "overview";
};

/** The last word of the name in coral, like the other big Speexify headings. */
function BigName({ name }) {
  const words = name.trim().split(/\s+/);
  const last = words.length > 1 ? words.pop() : null;
  return <h1 dir="auto">{words.join(" ")}{last ? <> <em>{last}</em></> : null}</h1>;
}

function localTime(timezone) {
  try {
    if (!timezone || timezone === Intl.DateTimeFormat().resolvedOptions().timeZone) return "";
    return `${timeText(new Date(), timezone)} for them now`;
  } catch {
    return "";
  }
}

function Hero({ data, prefix, onViewAs, busy }) {
  const { learner, level, stage, about } = data;
  const name = learner.name || learner.email;
  const meta = [`With us since ${fullDay(learner.createdAt)}`, about.livesIn, localTime(learner.timezone)].filter(Boolean);
  return (
    <header className="lp-hero">
      {level ? <span className="lp-hero__ghost" aria-hidden="true">{level.band}</span> : null}
      <LearnerAvatar learner={learner} size={104} />
      <div className="lp-hero__main">
        <div className="lp-hero__badges">
          <StageBadge stage={stage} />
          {level ? <span className="lp-stage is-level">Level {level.band}</span> : null}
          {about.tags.map((tag) => <span key={tag} className="lp-tag" dir="auto">{tag}</span>)}
        </div>
        <BigName name={name} />
        <p className="lp-soft">{meta.join(" · ")}</p>
        <div className="lp-hero__actions">
          <Link className="lp-btn lp-btn--main" href={`${prefix}/admin/sessions?bookFor=${learner.id}`}><CalendarPlus size={18} aria-hidden="true" /> Book a session</Link>
          {learner.whatsapp ? <a className="lp-btn" href={`https://wa.me/${learner.whatsapp.slice(1)}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} aria-hidden="true" /> WhatsApp</a> : null}
          {learner.phone ? <a className="lp-btn" href={`tel:${learner.phone}`}><Phone size={18} aria-hidden="true" /> Call</a> : null}
          <a className="lp-btn" href={`mailto:${learner.email}`}><Mail size={18} aria-hidden="true" /> Email</a>
          <button type="button" className="lp-btn" onClick={onViewAs} disabled={busy || learner.isDisabled}><Eye size={18} aria-hidden="true" /> See what they see</button>
        </div>
      </div>
    </header>
  );
}

function Attention({ signals, prefix, onTab }) {
  const [all, setAll] = useState(false);
  const order = { bad: 0, soon: 1, good: 2 };
  const items = signals.map((s, i) => ({ key: `${s.code}-${i}`, ...attentionText(s) })).filter((s) => s.title).sort((a, b) => order[a.tone] - order[b.tone]);
  if (!items.length) return null;
  // One row at first, so the profile itself stays in view.
  const shown = all || items.length <= ATTENTION_SHOWN ? items : items.slice(0, ATTENTION_SHOWN);
  return (
    <section className="lp-attention" aria-label="Needs attention">
      <ul>
      {shown.map(({ key, tone, title, text, tab, href }) => {
        const body = <><strong>{title}</strong><span>{text}</span>{tab || href ? <ChevronRight size={18} aria-hidden="true" /> : null}</>;
        return (
          <li key={key} className={`is-${tone}`}>
            {href ? <Link href={`${prefix}${href}`}>{body}</Link> : tab ? <button type="button" onClick={() => onTab(tab)}>{body}</button> : <div>{body}</div>}
          </li>
        );
      })}
      </ul>
      {items.length > ATTENTION_SHOWN ? <button type="button" className="lp-link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show less" : `${items.length - shown.length} more to look at`}</button> : null}
    </section>
  );
}

export default function LearnerProfile({ id }) {
  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const prefix = pathname?.startsWith("/ar") ? "/ar" : "";
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState("overview");
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/admin/learner-profiles/${id}`, { params: { t: Date.now() } });
      setData(res.data);
      setError(null);
    } catch (err) {
      // Coaches and admins don't have a learner profile; their account page is the older one.
      if (err?.response?.data?.code === "NOT_A_LEARNER") return router.replace(`${prefix}/admin/registrations/${id}`);
      setError(apiError(err, "Couldn’t load this profile. Check your connection and try again."));
    }
  }, [id, prefix, router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only known in the browser
    setTab(readTab());
    load();
  }, [load]);

  const name = data?.learner.name || data?.learner.email;
  useEffect(() => {
    if (name) document.title = `${name} | Speexify`;
  }, [name]);

  /** Opens a tab; `outcome` shows only those sessions. */
  const open = useCallback((next, outcome = "all") => {
    setTab(next);
    setFilter(outcome);
    // Only the address changes, so the page isn’t asked for again.
    window.history.replaceState(null, "", next === "overview" ? pathname : `${pathname}?tab=${next}`);
    requestAnimationFrame(() => document.getElementById("learner-tabs")?.scrollIntoView({ block: "nearest" }));
  }, [pathname]);

  function moveTab(event) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const index = TABS.findIndex(([key]) => key === tab);
    const next = TABS[(index + step + TABS.length) % TABS.length][0];
    open(next);
    document.getElementById(`learner-tab-${next}`)?.focus();
  }

  async function viewAs() {
    setBusy(true);
    try {
      await api.post(`/admin/impersonate/${id}`);
      clearCsrfToken();
      // A full page load, so the whole site signs in as the learner.
      window.location.href = "/dashboard";
    } catch (err) {
      toast.error(err?.response?.data?.error || "Couldn’t open their view");
      setBusy(false);
    }
  }

  const Body = TABS.find(([key]) => key === tab)[2];
  const counts = data ? { sessions: data.sessions.length, notes: data.notes.length } : {};
  return (
    <div className="adm-admin-modern lp" dir="ltr" lang="en">
      <div className="lp-page">
        <Link className="lp-back" href={`${prefix}/admin/learners`}><ArrowLeft size={17} aria-hidden="true" /> All learners</Link>
        {error ? (
          <div className="lp-error" role="alert"><span>{error}</span><button type="button" className="lp-btn" onClick={load}>Try again</button></div>
        ) : null}
        {!data ? (error ? null : <p className="lp-empty" role="status">Loading…</p>) : (
          <>
            <Hero data={data} prefix={prefix} onViewAs={viewAs} busy={busy} />
            <Attention signals={data.attention} prefix={prefix} onTab={open} />
            <div className="lp-tabs" id="learner-tabs" role="tablist" aria-label="Profile">
              {TABS.map(([key, label]) => (
                <button key={key} type="button" role="tab" id={`learner-tab-${key}`} aria-selected={tab === key} aria-controls="learner-panel" tabIndex={tab === key ? 0 : -1} onClick={() => open(key)} onKeyDown={moveTab}>
                  {label}{counts[key] ? <span>{counts[key]}</span> : null}
                </button>
              ))}
            </div>
            <div role="tabpanel" id="learner-panel" aria-labelledby={`learner-tab-${tab}`}>
              <Body data={data} setData={setData} prefix={prefix} onTab={open} filter={filter} onFilter={setFilter} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarClock, Check, MessageCircle, Plus, Search } from "lucide-react";
import api from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import { setVisibleInterval } from "@/lib/visibleInterval.mjs";
import { REASONS, agoLabel, canWhatsapp, dayOf, daysBetween, dueLabel, groupPeople, kindLabel, matchesSearch, reasonLabel, showPhone } from "@/lib/followUps.mjs";
import FollowUpSheet, { Interest, apiError } from "./FollowUpSheet";

const TABS = [
  ["open", "To follow up"],
  ["started", "Started"],
  ["closed", "Closed"],
];
const EMPTY = {
  open: ["No one to follow up", "Add the next person who says “I’ll think about it”."],
  started: ["Nobody has started yet", "People you mark as started will show here."],
  closed: ["Nothing closed", "People who are no longer interested will show here."],
};
const REFRESH_MS = 5 * 60000;

function Row({ person, today, onOpen, onReopen, busy }) {
  const last = person.entries[0];
  const lastText = last ? `${kindLabel(last.kind)}, ${agoLabel(last.at, today)}` : "";
  const days = person.nextContactOn ? daysBetween(today, person.nextContactOn) : null;
  const tone = days === null ? "" : days < 0 ? "is-late" : days === 0 ? "is-today" : "";
  return (
    <li className="adm-fu-row">
      <div>
        <button type="button" className="adm-fu-row__name" dir="auto" onClick={() => onOpen("person", person.id)}>{person.name}</button>
        <div className="adm-fu-sub">{person.phone ? <bdi dir="ltr">{showPhone(person.phone)}</bdi> : "No number yet"}</div>
        <Interest level={person.interest} />
      </div>
      <div className="adm-fu-row__why">
        <strong>{reasonLabel(person.reason)}</strong>
        <p dir="auto">{person.note}</p>
      </div>
      <div className="adm-fu-row__when">
        {person.state === "open" ? (
          <><strong className={tone}>{dueLabel(person.nextContactOn, today)}</strong><span className="adm-fu-sub">{lastText}</span></>
        ) : (
          <><strong className={person.state === "started" ? "is-started" : ""}>{person.state === "started" ? "Started" : "Closed"}</strong><span className="adm-fu-sub">{last ? agoLabel(last.at, today) : ""}</span></>
        )}
      </div>
      <div className="adm-fu-row__actions">
        {person.state === "open" ? (
          <>
            <button type="button" className="adm-fu-btn adm-fu-btn--small adm-fu-btn--whatsapp" onClick={() => onOpen(canWhatsapp(person) ? "message" : "edit", person.id)} aria-label={`Write to ${person.name} on WhatsApp`}>
              <MessageCircle size={18} aria-hidden="true" /> WhatsApp
            </button>
            <button type="button" className="adm-fu-btn adm-fu-btn--small" onClick={() => onOpen("update", person.id)} aria-label={`Update ${person.name}`}>
              <Check size={18} aria-hidden="true" /> Update
            </button>
          </>
        ) : (
          <button type="button" className="adm-fu-btn adm-fu-btn--small" disabled={busy} onClick={() => onReopen(person)}>Put back in the list</button>
        )}
      </div>
    </li>
  );
}

export default function FollowUpsBoard() {
  const { toast } = useToast();
  const [people, setPeople] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [today, setToday] = useState(() => dayOf());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("open");
  const [reason, setReason] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  // The side panel: { view: "person" | "form" | "edit" | "update" | "message" | "suggestions", id, … }
  const [sheet, setSheet] = useState(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latest.current;
    try {
      const { data } = await api.get("/admin/follow-ups", { params: { t: Date.now() } });
      if (request !== latest.current) return;
      setPeople(data.items);
      setSuggestions(data.suggestions);
      setToday(dayOf());
      setError("");
    } catch (err) {
      if (request === latest.current) setError(apiError(err, "Couldn’t load the list. Check your connection and try again."));
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    return setVisibleInterval(load, REFRESH_MS);
  }, [load]);

  const open = useCallback((view, id = null, extra = {}) => setSheet({ view, id, ...extra }), []);

  /** Puts a saved person in the list, then checks the rest with the server. */
  const saved = useCallback((item, message) => {
    setPeople((list) => (list.some((p) => p.id === item.id) ? list.map((p) => (p.id === item.id ? item : p)) : [item, ...list]));
    if (message) toast.success(message);
    load();
  }, [load, toast]);

  async function reopen(person) {
    setBusy(true);
    try {
      const { data } = await api.post(`/admin/follow-ups/${person.id}/reopen`);
      setTab("open");
      setReason("");
      setSheet(null);
      saved(data.item, `${person.name} is back in the list`);
    } catch (err) {
      toast.error(apiError(err, "That didn’t work. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  function showAll() {
    setReason("");
    setQuery("");
  }

  const inTab = people.filter((p) => p.state === tab);
  const shown = inTab.filter((p) => (!reason || p.reason === reason) && matchesSearch(p, query));
  const groups = groupPeople(shown, tab, today);
  const waiting = people.filter((p) => p.state === "open" && p.nextContactOn && daysBetween(today, p.nextContactOn) <= 0).length;
  const reasons = REASONS.map(([id, label]) => [id, label, inTab.filter((p) => p.reason === id).length]).filter(([id, , count]) => count || id === reason);
  const filtering = Boolean(reason || query.trim());

  return (
    <div className="adm-admin-modern adm-fu" dir="ltr" lang="en">
      <div className="adm-fu-page">
        <header className="adm-fu-top">
          <div>
            <h1>Follow-ups</h1>
            <p>
              People who want the course but haven’t started yet.
              {!loading && people.length ? ` ${waiting ? `${waiting} ${waiting === 1 ? "is" : "are"} waiting to hear from you today.` : "Nobody is waiting for you today."}` : ""}
            </p>
          </div>
          <button type="button" className="adm-fu-btn adm-fu-btn--main adm-fu-add" onClick={() => open("form")}>
            <Plus size={18} aria-hidden="true" /> Add a person
          </button>
        </header>

        {error ? (
          <div className="adm-fu-error" role="alert">
            <span>{error}</span>
            <button type="button" className="adm-fu-btn adm-fu-btn--small" onClick={load}>Try again</button>
          </div>
        ) : null}

        {suggestions.length && tab === "open" ? (
          <div className="adm-fu-suggest">
            <CalendarClock size={18} aria-hidden="true" />
            <p><strong>{suggestions.length} {suggestions.length === 1 ? "person" : "people"} had a free session and didn’t start.</strong> They aren’t in this list yet.</p>
            <button type="button" className="adm-fu-btn adm-fu-btn--small" onClick={() => open("suggestions")}>See who</button>
          </div>
        ) : null}

        <div className="adm-fu-bar">
          <div className="adm-fu-tabs" role="group" aria-label="Show">
            {TABS.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={tab === id} onClick={() => { setTab(id); setReason(""); }}>
                {label}<span>{people.filter((p) => p.state === id).length}</span>
              </button>
            ))}
          </div>
          <label className="adm-fu-search">
            <Search size={18} aria-hidden="true" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, number or note" aria-label="Search name, number or note" />
          </label>
        </div>

        {reasons.length ? (
          <div className="adm-fu-chips adm-fu-reasons" role="group" aria-label="Filter by reason">
            <span>{tab === "open" ? "Why they’re waiting" : "Reason"}</span>
            <button type="button" className="adm-fu-chip" aria-pressed={!reason} onClick={() => setReason("")}>All</button>
            {reasons.map(([id, label, count]) => (
              <button key={id} type="button" className="adm-fu-chip" aria-pressed={reason === id} onClick={() => setReason(id)}>{label}<span>{count}</span></button>
            ))}
          </div>
        ) : null}

        {loading ? (
          <p className="adm-fu-empty" role="status">Loading…</p>
        ) : groups.length ? (
          groups.map((group) => (
            <section key={group.key} className="adm-fu-group" aria-labelledby={`follow-ups-${group.key}`}>
              <h2 id={`follow-ups-${group.key}`}>{group.title}<span>{group.hint || group.items.length}</span></h2>
              <ul className="adm-fu-list">
                {group.items.map((person) => <Row key={person.id} person={person} today={today} onOpen={open} onReopen={reopen} busy={busy} />)}
              </ul>
            </section>
          ))
        ) : error ? null : filtering ? (
          <div className="adm-fu-empty">
            <strong>Nobody matches</strong>
            <p>Try another word or reason.</p>
            <button type="button" className="adm-fu-btn adm-fu-btn--small" onClick={showAll}>Show everyone</button>
          </div>
        ) : (
          <div className="adm-fu-empty">
            <strong>{EMPTY[tab][0]}</strong>
            <p>{EMPTY[tab][1]}</p>
          </div>
        )}
      </div>

      {sheet ? (
        <FollowUpSheet
          sheet={sheet}
          person={people.find((p) => p.id === sheet.id) || null}
          people={people}
          suggestions={suggestions}
          today={today}
          busy={busy}
          onGo={open}
          onClose={() => setSheet(null)}
          onReopen={reopen}
          onAdded={(item) => { setTab("open"); showAll(); setSheet(null); saved(item, `${item.name} added`); }}
          onSaved={(item, message) => { setSheet(null); saved(item, message); }}
          onDeleted={(person) => { setSheet(null); setPeople((list) => list.filter((p) => p.id !== person.id)); toast.success(`${person.name} deleted`); load(); }}
          onSkipped={(key) => { setSuggestions((list) => list.filter((s) => s.key !== key)); load(); }}
        />
      ) : null}
    </div>
  );
}

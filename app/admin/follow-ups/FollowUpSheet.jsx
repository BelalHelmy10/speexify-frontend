"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, MessageCircle, Phone, X } from "lucide-react";
import api from "@/lib/api";
import useFocusTrap from "@/hooks/useFocusTrap";
import LearnerLink from "@/components/admin/LearnerLink";
import {
  INTEREST,
  REASONS,
  UPDATE_KINDS,
  addDays,
  agoLabel,
  canWhatsapp,
  dueLabel,
  interestLabel,
  kindLabel,
  reasonLabel,
  sameNumber,
  showPhone,
  starterMessage,
  whatsappUrl,
} from "@/lib/followUps.mjs";

const WANTS = ["One-to-one", "Group", "Kids", "Company training"];
const SOURCES = ["Free session", "Instagram", "Facebook", "TikTok", "YouTube", "Google", "A friend", "Other"];
const COUNTRIES = ["Egypt", "Saudi Arabia", "UAE", "Kuwait", "Qatar", "Oman", "Bahrain", "Other"];
const LANGUAGES = [["ar", "Arabic"], ["en", "English"]];
const WHEN = [["1", "Tomorrow"], ["3", "In 3 days"], ["7", "Next week"], ["30", "Next month"], ["date", "Pick a date"], ["none", "No date yet"]];

export const apiError = (error, fallback) => {
  const data = error?.response?.data;
  return data?.code && data.error ? data.error : fallback;
};

export function Interest({ level }) {
  return (
    <span className="adm-fu-interest">
      <span className="adm-fu-interest__bars" aria-hidden="true">
        {[1, 2, 3].map((n) => <i key={n} className={n <= level ? "is-on" : ""} />)}
      </span>
      {interestLabel(level)}
    </span>
  );
}

function Picks({ legend, name, options, value, onChange }) {
  return (
    <fieldset className="adm-fu-picks">
      <legend>{legend}</legend>
      <div className="adm-fu-chips">
        {options.map(([id, label]) => (
          <label key={id} className={`adm-fu-chip adm-fu-pick${value === id ? " is-picked" : ""}`}>
            <input type="radio" name={name} checked={value === id} onChange={() => onChange(id)} />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function When({ value, onChange, today }) {
  return (
    <div>
      <Picks legend="When should you contact them next?" name="when" options={WHEN} value={value.pick} onChange={(pick) => onChange({ ...value, pick })} />
      {value.pick === "date" ? (
        <label className="adm-fu-field adm-fu-date">
          <span className="adm-fu-hidden">Date</span>
          <input type="date" value={value.date} min={value.date && value.date < today ? value.date : today} onChange={(e) => onChange({ ...value, date: e.target.value })} required />
        </label>
      ) : null}
    </div>
  );
}
const dayFrom = ({ pick, date }, today) => (pick === "none" ? null : pick === "date" ? date || null : addDays(today, Number(pick)));

function Field({ label, optional, children, error }) {
  return (
    <label className="adm-fu-field">
      <span>{label}{optional ? <em> (optional)</em> : null}</span>
      {children}
      {error ? <small className="adm-fu-problem">{error}</small> : null}
    </label>
  );
}

function Select({ label, value, options, onChange, empty = "Not set" }) {
  const list = options.map((o) => (Array.isArray(o) ? o : [o, o]));
  if (value && !list.some(([id]) => id === value)) list.push([value, value]);
  return (
    <Field label={label}>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {empty ? <option value="">{empty}</option> : null}
        {list.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
      </select>
    </Field>
  );
}

function Problem({ children }) {
  return children ? <p className="adm-fu-error" role="alert">{children}</p> : null;
}

// ── One person ───────────────────────────────────────────────────────────

function PersonView({ person, today, busy, onGo, onReopen }) {
  const facts = [
    ["Wants", person.wants],
    ["Goal", person.goal],
    ["Plan discussed", person.planDiscussed],
    ["Country", person.country],
    ["Write in", person.language === "en" ? "English" : "Arabic"],
    ["Came from", person.source],
  ].filter(([, value]) => value);
  return (
    <>
      <div className="adm-fu-sheet__body">
        <div className="adm-fu-next">
          <div>
            {person.state === "open" ? <span className="adm-fu-sub">Next contact</span> : null}
            <strong>{person.state === "open" ? dueLabel(person.nextContactOn, today) : person.state === "started" ? "Started the course" : "Closed"}</strong>
          </div>
          {person.state === "open" ? (
            <button type="button" className="adm-fu-btn adm-fu-btn--small" onClick={() => onGo("update", person.id)}><Check size={18} aria-hidden="true" /> Update</button>
          ) : (
            <button type="button" className="adm-fu-btn adm-fu-btn--small" disabled={busy} onClick={() => onReopen(person)}>Put back in the list</button>
          )}
        </div>
        <section>
          <h3>Why they haven’t started</h3>
          <strong>{reasonLabel(person.reason)}</strong>
          <p className="adm-fu-note" dir="auto">{person.note || "No note yet."}</p>
          <Interest level={person.interest} />
        </section>
        <section>
          <h3>About them</h3>
          <dl className="adm-fu-facts">
            {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd dir="auto">{value}</dd></div>)}
          </dl>
        </section>
        <section>
          <h3>What happened so far</h3>
          <ul className="adm-fu-history">
            {person.entries.map((entry) => (
              <li key={entry.id}>
                <time dateTime={entry.at}>{agoLabel(entry.at, today)}</time>
                <div>{kindLabel(entry.kind)}{entry.note ? <p className="adm-fu-note" dir="auto">{entry.note}</p> : null}</div>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <footer className="adm-fu-sheet__foot">
        <button type="button" className="adm-fu-btn" onClick={() => onGo("edit", person.id)}>Edit details</button>
        {canWhatsapp(person) ? (
          <>
            <a className="adm-fu-btn" href={`tel:${person.phone}`}><Phone size={18} aria-hidden="true" /> Call</a>
            <button type="button" className="adm-fu-btn adm-fu-btn--main" onClick={() => onGo("message", person.id)}><MessageCircle size={18} aria-hidden="true" /> WhatsApp</button>
          </>
        ) : (
          <button type="button" className="adm-fu-btn adm-fu-btn--main" onClick={() => onGo("edit", person.id)}>{person.phone ? "Fix the number" : "Add a number"}</button>
        )}
      </footer>
    </>
  );
}

// ── Add or edit ──────────────────────────────────────────────────────────

function FormView({ person, from, people, today, onClose, onAdded, onSaved, onDeleted }) {
  const [form, setForm] = useState(() => ({
    name: person?.name ?? from?.name ?? "",
    phone: person?.phone ?? from?.phone ?? "",
    reason: person?.reason ?? "",
    note: person?.note ?? "",
    interest: person?.interest ?? 3,
    wants: person?.wants ?? "",
    goal: person?.goal ?? "",
    country: person?.country ?? "",
    language: person?.language ?? from?.language ?? "ar",
    source: person?.source ?? (from ? "Free session" : ""),
    planDiscussed: person?.planDiscussed ?? "",
  }));
  const [when, setWhen] = useState(() => (person ? { pick: person.nextContactOn ? "date" : "none", date: person.nextContactOn || addDays(today, 7) } : { pick: "3", date: addDays(today, 7) }));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const [nameMissing, setNameMissing] = useState(false);
  const [phoneProblem, setPhoneProblem] = useState("");
  const [deleting, setDeleting] = useState(false);
  const nameRef = useRef(null);
  const phoneRef = useRef(null);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value?.target ? value.target.value : value }));
  const twin = sameNumber(people, form.phone, person?.id);
  const listed = !person || person.state === "open";

  async function submit(e) {
    e.preventDefault();
    if (!form.name.trim()) {
      setNameMissing(true);
      nameRef.current?.focus();
      return;
    }
    setSaving(true);
    setProblem("");
    setPhoneProblem("");
    const body = { ...form, reason: form.reason || "other", ...(listed ? { nextContactOn: dayFrom(when, today) } : {}) };
    try {
      if (person) {
        const { data } = await api.patch(`/admin/follow-ups/${person.id}`, body);
        onSaved(data.item, "Changes saved");
      } else {
        const { data } = await api.post("/admin/follow-ups", { ...body, ...(from ? { suggestionKey: from.key } : {}) });
        onAdded(data.item);
      }
    } catch (err) {
      setSaving(false);
      if (err?.response?.data?.code === "PHONE_COUNTRY_CODE") {
        setPhoneProblem(err.response.data.error);
        phoneRef.current?.focus();
      } else {
        setProblem(apiError(err, "Couldn’t save. Nothing you typed is lost, so please try again."));
      }
    }
  }

  async function remove() {
    setSaving(true);
    setProblem("");
    try {
      await api.delete(`/admin/follow-ups/${person.id}`);
      onDeleted(person);
    } catch (err) {
      setSaving(false);
      setProblem(apiError(err, "Couldn’t delete. Please try again."));
    }
  }

  return (
    <form className="adm-fu-sheet__form" onSubmit={submit} noValidate>
      <div className="adm-fu-sheet__body">
        <div className="adm-fu-two">
          <Field label="Name" error={nameMissing && !form.name.trim() ? "Write a name first." : ""}>
            <input ref={nameRef} value={form.name} onChange={set("name")} dir="auto" autoComplete="off" maxLength={120} data-autofocus={person || from ? undefined : ""} />
          </Field>
          <Field label="Number" optional error={phoneProblem || (twin ? `${twin.name} already has this number.` : "")}>
            <input ref={phoneRef} type="tel" value={form.phone} onChange={(e) => { setPhoneProblem(""); set("phone")(e); }} dir="ltr" autoComplete="off" maxLength={40} placeholder="+20 1…" />
          </Field>
        </div>
        <Picks legend="Why haven’t they started?" name="reason" options={REASONS} value={form.reason} onChange={set("reason")} />
        <Field label="Note">
          <textarea value={form.note} onChange={set("note")} dir="auto" rows={3} maxLength={2000} placeholder="What did they say? What would help them start?" />
        </Field>
        <Picks legend="How interested are they?" name="interest" options={INTEREST} value={form.interest} onChange={set("interest")} />
        {listed ? <When value={when} onChange={setWhen} today={today} /> : null}
        <details className="adm-fu-more" open={Boolean(person)}>
          <summary>More details (optional)</summary>
          <div>
            <div className="adm-fu-two">
              <Select label="What they want" value={form.wants} options={WANTS} onChange={set("wants")} />
              <Select label="Where they came from" value={form.source} options={SOURCES} onChange={set("source")} />
              <Select label="Write to them in" value={form.language} options={LANGUAGES} onChange={set("language")} empty="" />
              <Select label="Country" value={form.country} options={COUNTRIES} onChange={set("country")} />
            </div>
            <Field label="Their goal"><input value={form.goal} onChange={set("goal")} dir="auto" maxLength={200} placeholder="Job interviews, meetings, travel…" /></Field>
            <Field label="Plan or price you discussed"><input value={form.planDiscussed} onChange={set("planDiscussed")} dir="auto" maxLength={200} /></Field>
          </div>
        </details>
        {person ? (
          deleting ? (
            <div className="adm-fu-ask" role="alert">
              <p>Delete {person.name} and their history? This can’t be undone.</p>
              <button type="button" className="adm-fu-btn adm-fu-btn--small" onClick={() => setDeleting(false)}>Keep</button>
              <button type="button" className="adm-fu-btn adm-fu-btn--small adm-fu-btn--danger" onClick={remove} disabled={saving}>Delete</button>
            </div>
          ) : (
            <button type="button" className="adm-fu-delete" onClick={() => setDeleting(true)}>Delete this person</button>
          )
        ) : null}
        <Problem>{problem}</Problem>
      </div>
      <footer className="adm-fu-sheet__foot">
        <button type="button" className="adm-fu-btn" onClick={onClose}>Cancel</button>
        <button type="submit" className="adm-fu-btn adm-fu-btn--main" disabled={saving}>{saving ? "Saving…" : person ? "Save changes" : "Add to the list"}</button>
      </footer>
    </form>
  );
}

// ── What happened ────────────────────────────────────────────────────────

function UpdateView({ person, today, startWith = "talked", onClose, onSaved }) {
  const usual = (kind) => ({ pick: kind === "talked" ? "7" : "3", date: addDays(today, 7) });
  const [kind, setKind] = useState(startWith);
  const [note, setNote] = useState("");
  const [when, setWhen] = useState(() => usual(startWith));
  const [whenChosen, setWhenChosen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const ends = kind === "started" || kind === "not_interested";

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setProblem("");
    try {
      const { data } = await api.post(`/admin/follow-ups/${person.id}/updates`, { kind, note, nextContactOn: ends ? null : dayFrom(when, today) });
      const { item } = data;
      onSaved(
        item,
        item.state === "started" ? `${item.name} started. Moved to Started.` : item.state === "closed" ? `${item.name} moved to Closed` : item.nextContactOn ? `Saved. Next contact: ${dueLabel(item.nextContactOn, today)}` : "Saved"
      );
    } catch (err) {
      setSaving(false);
      setProblem(apiError(err, "Couldn’t save. Nothing you typed is lost, so please try again."));
    }
  }

  return (
    <form className="adm-fu-sheet__form" onSubmit={submit} noValidate>
      <div className="adm-fu-sheet__body">
        <Picks legend="What happened?" name="kind" options={UPDATE_KINDS} value={kind} onChange={(next) => { setKind(next); if (!whenChosen) setWhen(usual(next)); }} />
        <Field label="Note" optional>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} dir="auto" rows={3} maxLength={2000} placeholder="Anything worth remembering" />
        </Field>
        {ends ? null : <When value={when} onChange={(next) => { setWhenChosen(true); setWhen(next); }} today={today} />}
        <Problem>{problem}</Problem>
      </div>
      <footer className="adm-fu-sheet__foot">
        <button type="button" className="adm-fu-btn" onClick={onClose}>Cancel</button>
        <button type="submit" className="adm-fu-btn adm-fu-btn--main" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
      </footer>
    </form>
  );
}

// ── WhatsApp message ─────────────────────────────────────────────────────

function MessageView({ person, onGo, onClose }) {
  const [language, setLanguage] = useState(person.language);
  const [text, setText] = useState(() => starterMessage(person, person.language));
  return (
    <>
      <div className="adm-fu-sheet__body">
        <Picks legend="Language" name="language" options={LANGUAGES} value={language} onChange={(next) => { setLanguage(next); setText(starterMessage(person, next)); }} />
        <Field label="Message">
          <textarea className="adm-fu-message" value={text} onChange={(e) => setText(e.target.value)} dir={language === "ar" ? "rtl" : "ltr"} lang={language} rows={10} />
        </Field>
        <p className="adm-fu-sub">Change anything you like. It opens in WhatsApp, and you press send there.</p>
      </div>
      <footer className="adm-fu-sheet__foot">
        <button type="button" className="adm-fu-btn" onClick={onClose}>Cancel</button>
        {/* Then record it: the update form opens here, ready to save. */}
        <a className="adm-fu-btn adm-fu-btn--main" href={whatsappUrl(person.phone, text)} target="_blank" rel="noreferrer" onClick={() => setTimeout(() => onGo("update", person.id, { startWith: "message" }), 0)}>
          <MessageCircle size={18} aria-hidden="true" /> Open WhatsApp
        </a>
      </footer>
    </>
  );
}

// ── Free sessions that led nowhere yet ───────────────────────────────────

function SuggestionsView({ suggestions, today, onGo, onSkipped }) {
  const [skipping, setSkipping] = useState("");
  const [problem, setProblem] = useState("");

  async function skip(key) {
    setSkipping(key);
    setProblem("");
    try {
      await api.post("/admin/follow-ups/skip", { suggestionKey: key });
      onSkipped(key);
    } catch (err) {
      setProblem(apiError(err, "Couldn’t skip them. Please try again."));
    } finally {
      setSkipping("");
    }
  }

  return (
    <div className="adm-fu-sheet__body">
      <Problem>{problem}</Problem>
      {suggestions.length ? (
        <ul className="adm-fu-suggestions">
          {suggestions.map((s) => (
            <li key={s.key}>
              <div>
                <strong dir="auto">{s.name}</strong>
                <span className="adm-fu-sub">{s.phone ? <><bdi dir="ltr">{showPhone(s.phone)}</bdi> · </> : null}{agoLabel(s.at, today)}</span>
              </div>
              <button type="button" className="adm-fu-btn adm-fu-btn--small" disabled={skipping === s.key} onClick={() => skip(s.key)} aria-label={`Skip ${s.name}`}>Skip</button>
              <button type="button" className="adm-fu-btn adm-fu-btn--small adm-fu-btn--main" onClick={() => onGo("form", null, { from: s })} aria-label={`Add ${s.name}`}>Add</button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="adm-fu-empty"><strong>All sorted</strong><p>New people will show here after their free session.</p></div>
      )}
    </div>
  );
}

// ── The side panel ───────────────────────────────────────────────────────

function headingFor({ view, from }, person, today) {
  const number = person?.phone ? <bdi dir="ltr">{showPhone(person.phone)}</bdi> : "No number yet";
  if (view === "suggestions") return ["Had a free session, didn’t start", "Found from your free sessions and packages, last 60 days"];
  if (view === "form") return ["Add a person", from ? `Free session ${agoLabel(from.at, today)}` : "A name is enough. The rest can wait."];
  if (view === "edit") return ["Edit details", person.name];
  if (view === "update") return [<>Update <bdi>{person.name}</bdi></>, "What happened, and what’s next?"];
  if (view === "message") return [<>Write to <bdi>{person.name}</bdi></>, `A starting point for: ${reasonLabel(person.reason).toLowerCase()}`];
  return [<bdi key="name"><LearnerLink id={person.learnerId}>{person.name}</LearnerLink></bdi>, number];
}

export default function FollowUpSheet(props) {
  const { sheet, person, suggestions, today, onClose } = props;
  const [asking, setAsking] = useState(false);
  const typed = useRef(false);
  const focusRef = useRef(null);
  const viewKey = `${sheet.view}:${sheet.id ?? sheet.from?.key ?? ""}`;
  // A form with something typed in it asks before it closes.
  const leave = () => {
    if (typed.current) setAsking(true);
    else onClose();
  };
  const rootRef = useFocusTrap(true, { onEscape: leave, initialFocusRef: focusRef });

  useLayoutEffect(() => {
    typed.current = false;
    focusRef.current = rootRef.current?.querySelector("[data-autofocus]") || rootRef.current?.querySelector("h2");
    focusRef.current?.focus({ preventScroll: true });
  }, [viewKey, rootRef]);

  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);

  const needsPerson = !["form", "suggestions"].includes(sheet.view);
  // Deleted by someone else while it was open.
  const gone = needsPerson && !person;
  const [title, subtitle] = gone ? ["No longer in the list", ""] : headingFor(sheet, person, today);
  const shared = { ...props, onClose: leave };

  return createPortal(
    <div className="adm-fu-layer" dir="ltr" lang="en" ref={rootRef} role="dialog" aria-modal="true" aria-labelledby="follow-up-sheet-title">
      <div className="adm-fu-backdrop" onClick={leave} aria-hidden="true" />
      <div className="adm-fu-sheet" onChange={() => { typed.current = sheet.view !== "message"; }}>
        <header className="adm-fu-sheet__head">
          <div>
            <h2 id="follow-up-sheet-title" tabIndex={-1}>{title}</h2>
            {subtitle ? <div className="adm-fu-sub" dir="auto">{subtitle}</div> : null}
          </div>
          <button type="button" className="adm-fu-btn adm-fu-btn--icon" onClick={leave} aria-label="Close"><X size={18} aria-hidden="true" /></button>
        </header>
        {asking ? (
          <div className="adm-fu-ask adm-fu-ask--top" role="alert">
            <p>Leave without saving?</p>
            <button type="button" className="adm-fu-btn adm-fu-btn--small" onClick={() => setAsking(false)}>Keep writing</button>
            <button type="button" className="adm-fu-btn adm-fu-btn--small adm-fu-btn--danger" onClick={onClose}>Leave</button>
          </div>
        ) : null}
        {gone ? (
          <div className="adm-fu-sheet__body"><p className="adm-fu-sub">Someone else may have deleted this person.</p></div>
        ) : sheet.view === "suggestions" ? (
          <SuggestionsView suggestions={suggestions} today={today} onGo={props.onGo} onSkipped={props.onSkipped} />
        ) : sheet.view === "form" || sheet.view === "edit" ? (
          <FormView key={viewKey} {...shared} from={sheet.from} />
        ) : sheet.view === "update" ? (
          <UpdateView key={viewKey} {...shared} startWith={sheet.startWith} />
        ) : sheet.view === "message" ? (
          <MessageView key={viewKey} {...shared} />
        ) : (
          <PersonView {...props} />
        )}
      </div>
    </div>,
    document.body
  );
}

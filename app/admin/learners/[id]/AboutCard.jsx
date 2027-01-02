"use client";

import { useId, useState } from "react";
import { Pencil } from "lucide-react";
import api from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import { ABOUT_FIELDS, answerLines, dayText } from "@/lib/learnerProfiles.mjs";
import { Card, Facts, Nothing, apiError } from "@/components/learner-profile/parts";

// Matches the backend’s src/services/learnerViews.js.
const SEEN_BY = { goal: "trainers and the learner", job: "trainers and the learner", interests: "trainers and the learner", focus: "trainers", goodToKnow: "trainers", livesIn: "trainers", foundUs: "only admins" };
const TAG_IDEAS = ["VIP", "IELTS", "Business", "Child", "Company", "Needs care"];
const birthdayText = (day) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

/** What they told us themselves, in forms and free-session requests. */
function toldUs({ freeSession, forms, followUp, trialNotes }) {
  const lines = [];
  if (freeSession?.goal) lines.push(["Goal (free session form)", freeSession.goal]);
  if (freeSession?.notes) lines.push(["Note (free session form)", freeSession.notes]);
  const goals = answerLines(forms[0]?.answers).filter(([key]) => /^(goals|motivations|challenges|skill priority|context)$/i.test(key));
  lines.push(...goals);
  if (followUp?.goal) lines.push(["Goal (follow-ups)", followUp.goal]);
  if (followUp?.note) lines.push(["Note (follow-ups)", followUp.note]);
  if (trialNotes[0]) lines.push(["Free session notes", trialNotes[0]]);
  return lines;
}

function Editor({ about, learnerId, onSaved, onCancel }) {
  const { toast } = useToast();
  const [form, setForm] = useState({ ...about, birthday: about.birthday || "" });
  const [tag, setTag] = useState("");
  const [saving, setSaving] = useState(false);
  const id = useId();
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const withTag = (value) => {
    const next = value.trim().slice(0, 30);
    return next && form.tags.length < 12 && !form.tags.some((t) => t.toLowerCase() === next.toLowerCase()) ? [...form.tags, next] : form.tags;
  };
  const addTag = (value) => { set("tags", withTag(value)); setTag(""); };

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    try {
      // A tag still being typed is saved too.
      const { data } = await api.patch(`/admin/learner-profiles/${learnerId}`, { ...form, tags: withTag(tag), birthday: form.birthday || null });
      onSaved(data.about);
      toast.success("Saved");
    } catch (err) {
      toast.error(apiError(err, err?.response?.status === 400 ? "Check the birthday, and keep each answer under 1,000 letters." : undefined));
      setSaving(false);
    }
  }

  return (
    <form className="lp-form" onSubmit={save}>
      <p className="lp-soft">Keep private things in Notes: only admins read those. Here, each box says who else can.</p>
      {ABOUT_FIELDS.map(([key, label, hint]) => (
        <label key={key} className="lp-field">
          <span>{label} <small className="lp-soft">{SEEN_BY[key]}</small></span>
          {["goal", "focus", "goodToKnow"].includes(key)
            ? <textarea rows={2} dir="auto" maxLength={1000} placeholder={hint} value={form[key]} onChange={(e) => set(key, e.target.value)} />
            : <input dir="auto" maxLength={1000} placeholder={hint} value={form[key]} onChange={(e) => set(key, e.target.value)} />}
        </label>
      ))}
      <label className="lp-field"><span>Birthday <small className="lp-soft">trainers get a reminder</small></span><input type="date" min="1900-01-01" max={new Date().toISOString().slice(0, 10)} value={form.birthday} onChange={(e) => set("birthday", e.target.value)} /></label>
      <div className="lp-field">
        <label htmlFor={id}>Tags</label>
        {form.tags.length ? <p className="lp-tags">{form.tags.map((t) => <button key={t} type="button" className="lp-tag" onClick={() => set("tags", form.tags.filter((x) => x !== t))} aria-label={`Remove ${t}`}>{t} ×</button>)}</p> : null}
        <input id={id} dir="auto" maxLength={30} placeholder="Type a tag and press Enter" value={tag} onChange={(e) => setTag(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(tag); } }} />
        <p className="lp-tags">{TAG_IDEAS.filter((t) => !form.tags.includes(t)).map((t) => <button key={t} type="button" className="lp-tag is-idea" onClick={() => addTag(t)}>+ {t}</button>)}</p>
      </div>
      <div className="lp-form__foot"><button type="button" className="lp-btn" onClick={onCancel}>Cancel</button><button className="lp-btn lp-btn--main" disabled={saving}>{saving ? "Saving…" : "Save"}</button></div>
    </form>
  );
}

export default function AboutCard({ data, setData }) {
  const [editing, setEditing] = useState(false);
  const { about, learner, told } = data;
  const rows = [...ABOUT_FIELDS.map(([key, label]) => [label, about[key]]), ["Birthday", about.birthday ? birthdayText(about.birthday) : ""]];
  const lines = toldUs(told);
  const saved = (next) => {
    setData((d) => ({ ...d, about: next }));
    setEditing(false);
  };
  return (
    <Card title="About them" aside={editing ? null : <button type="button" className="lp-link" onClick={() => setEditing(true)}><Pencil size={15} aria-hidden="true" /> {rows.some(([, v]) => v) ? "Edit" : "Fill in"}</button>}>
      {editing ? <Editor about={about} learnerId={learner.id} onSaved={saved} onCancel={() => setEditing(false)} /> : rows.some(([, v]) => v) ? <Facts rows={rows} /> : <Nothing>Their job, why they’re learning, what they love to talk about.</Nothing>}
      {!editing && lines.length ? (
        <div className="lp-told"><h3>What they told us{told.forms[0] ? <span> {dayText(told.forms[0].createdAt)}</span> : null}</h3><Facts rows={lines} /></div>
      ) : null}
    </Card>
  );
}

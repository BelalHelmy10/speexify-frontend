"use client";

import { useState } from "react";
import { Pin, PinOff } from "lucide-react";
import api from "@/lib/api";
import { useConfirm, useToast } from "@/components/ToastProvider";
import { NOTE_KINDS, dayText, noteKind, timeText } from "@/lib/learnerProfiles.mjs";
import { Nothing, apiError } from "@/components/learner-profile/parts";

const inOrder = (notes) => [...notes].sort((a, b) => b.pinned - a.pinned || new Date(b.createdAt) - new Date(a.createdAt) || b.id - a.id);

function NoteForm({ note, onSubmit, onCancel }) {
  const [kind, setKind] = useState(note?.kind || "note");
  const [body, setBody] = useState(note?.body || "");
  const [saving, setSaving] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    if (await onSubmit({ kind, body: body.trim() }) && !note) { setBody(""); setKind("note"); }
    setSaving(false);
  }
  return (
    <form className="lp-form lp-card" onSubmit={submit}>
      <div className="lp-chips" role="group" aria-label="Kind of note">{NOTE_KINDS.map(([id, label]) => <button key={id} type="button" className="lp-chip" aria-pressed={kind === id} onClick={() => setKind(id)}>{label}</button>)}</div>
      <label className="lp-field"><span className="lp-hidden">Note</span><textarea rows={3} dir="auto" maxLength={5000} required value={body} onChange={(e) => setBody(e.target.value)} placeholder="What happened, what they said, what to remember next time" /></label>
      <div className="lp-form__foot"><span className="lp-soft">Only admins see notes.</span>{onCancel ? <button type="button" className="lp-btn" onClick={onCancel}>Cancel</button> : null}<button className="lp-btn lp-btn--main" disabled={saving || !body.trim()}>{note ? "Save" : "Add note"}</button></div>
    </form>
  );
}

export default function NotesTab({ data, setData }) {
  const { toast } = useToast();
  const { confirmModal } = useConfirm();
  const [editing, setEditing] = useState(null);
  const base = `/admin/learner-profiles/${data.learner.id}/notes`;
  const put = (change) => setData((d) => ({ ...d, notes: inOrder(change(d.notes)) }));
  /** Runs one change; true when it worked. */
  const run = async (work) => {
    try { await work(); return true; } catch (err) { toast.error(apiError(err)); return false; }
  };
  const add = (input) => run(async () => { const res = await api.post(base, input); put((notes) => [res.data.note, ...notes]); });
  const change = (note, input) => run(async () => { const res = await api.patch(`${base}/${note.id}`, input); put((notes) => notes.map((n) => (n.id === note.id ? res.data.note : n))); setEditing(null); });
  const remove = async (note) => {
    if (await confirmModal("Delete this note? It can’t be brought back.")) await run(async () => { await api.delete(`${base}/${note.id}`); put((notes) => notes.filter((n) => n.id !== note.id)); });
  };
  return (
    <div className="lp-stack lp-narrow">
      <NoteForm onSubmit={add} />
      {data.notes.length ? data.notes.map((n) => editing === n.id ? <NoteForm key={n.id} note={n} onSubmit={(input) => change(n, input)} onCancel={() => setEditing(null)} /> : (
        <article key={n.id} className={`lp-card lp-note is-${n.kind}${n.pinned ? " is-pinned" : ""}`}>
          <header><span className="lp-note__kind">{noteKind(n.kind)}</span><span className="lp-soft">{[n.author, `${dayText(n.createdAt)}, ${timeText(n.createdAt)}`, n.edited ? "edited" : ""].filter(Boolean).join(" · ")}</span></header>
          <p dir="auto">{n.body}</p>
          <footer>
            <button type="button" className="lp-link" onClick={() => change(n, { pinned: !n.pinned })}>{n.pinned ? <PinOff size={15} aria-hidden="true" /> : <Pin size={15} aria-hidden="true" />} {n.pinned ? "Unpin" : "Pin"}</button>
            <button type="button" className="lp-link" onClick={() => setEditing(n.id)}>Edit</button>
            <button type="button" className="lp-link" onClick={() => remove(n)}>Delete</button>
          </footer>
        </article>
      )) : <Nothing>No notes yet. Write down the first thing worth remembering.</Nothing>}
    </div>
  );
}

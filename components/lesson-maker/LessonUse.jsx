"use client";
// What can be done with a finished lesson: present it, save it, share it, copy it.
import { useState } from "react";
import Link from "next/link";
import { Copy, Presentation, Trash2 } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import useAuth from "@/hooks/useAuth";

export default function LessonUse({ lesson, busy, prefix, send, onCopy, onDelete }) {
  const { toast } = useToast();
  const admin = useAuth().user?.role === "admin"; // an admin's own lesson needs no one else's yes
  const [forAll, setForAll] = useState(lesson.sharing !== "private");
  if (lesson.status !== "ready") return null;
  const waiting = lesson.sharing === "waiting";
  const decides = waiting && lesson.canChange && !lesson.mine;
  const saved = lesson.inResources && forAll === (lesson.sharing !== "private");

  async function save() {
    if (!(await send("save", { forAll }))) return;
    toast.success(forAll && !admin && lesson.sharing !== "shared" ? "Saved. Other teachers see it after an admin says yes." : "Saved to Resources");
  }
  async function decide(share) {
    if (await send("decide", { share })) toast.success(share ? "All teachers can use it now" : "It stays private. The teacher will be told.");
  }

  return (
    <section className="adm-lm-panel lm-use">
      <Link className="adm-lm-main" href={`${prefix}/lesson-maker/present?lesson=${lesson.id}`}><Presentation size={20} aria-hidden="true" /> Present</Link>
      {decides ? (
        <div className="lm-decide">
          <h2>Share this with all teachers?</h2>
          <p>{lesson.by || "A teacher"} asked for it. Look through every slide first.</p>
          <div className="adm-lm-minor">
            <button type="button" disabled={busy} onClick={() => decide(true)}>Yes, share it</button>
            <button type="button" disabled={busy} onClick={() => decide(false)}>Keep it private</button>
          </div>
        </div>
      ) : null}
      {lesson.mine ? (
        <fieldset disabled={busy}>
          <legend>Who can use it?</legend>
          <label><input type="radio" name="lesson-use" checked={!forAll} onChange={() => setForAll(false)} /> Only me</label>
          <label><input type="radio" name="lesson-use" checked={forAll} onChange={() => setForAll(true)} /> <span>{admin ? "All teachers" : "All teachers, after an admin says yes"}{waiting ? <small>Waiting for an admin</small> : null}{lesson.sharing === "shared" ? <small>Shared now</small> : null}</span></label>
          <button type="button" className="lm-save" disabled={busy || saved} onClick={save}>{saved ? "Saved in Resources" : "Save to Resources"}</button>
        </fieldset>
      ) : null}
      <div className="adm-lm-minor">
        <button type="button" disabled={busy} onClick={onCopy}><Copy size={17} aria-hidden="true" /> Change a copy</button>
        {lesson.canChange ? <button type="button" disabled={busy} onClick={onDelete}><Trash2 size={17} aria-hidden="true" /> Delete</button> : null}
      </div>
    </section>
  );
}

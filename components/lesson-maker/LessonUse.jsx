"use client";
// What can be done with a finished lesson: present it, share it, copy it. It is
// in Resources already, under Made by coaches.
import Link from "next/link";
import { ClipboardList, Copy, FileCheck2, Presentation, Trash2 } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import useAuth from "@/hooks/useAuth";

export default function LessonUse({ lesson, busy, prefix, send, onCopy, onDelete }) {
  const { toast } = useToast();
  const admin = useAuth().user?.role === "admin"; // an admin's own lesson needs no one else's yes
  const forAll = lesson.sharing !== "private";
  if (lesson.status !== "ready") return null;
  const waiting = lesson.sharing === "waiting";
  const decides = waiting && lesson.canChange && !lesson.mine;

  async function choose(all) {
    if (all === forAll || !(await send("save", { forAll: all }))) return;
    toast.success(!all ? "Only you can use it now" : admin ? "All teachers can use it now" : "Other teachers see it after an admin says yes");
  }
  async function decide(share) {
    if (await send("decide", { share })) toast.success(share ? "All teachers can use it now" : "It stays private. The teacher will be told.");
  }

  return (
    <section className="adm-lm-panel lm-use">
      <Link className="adm-lm-main" href={`${prefix}/lesson-maker/present?lesson=${lesson.id}`}><Presentation size={20} aria-hidden="true" /> Present</Link>
      {lesson.exam ? <Link className="lm-second" href={`${prefix}/lesson-maker/exam?lesson=${lesson.id}`}><FileCheck2 size={19} aria-hidden="true" /> {lesson.exam.name}</Link> : null}
      <Link className="lm-second" href={`${prefix}/lesson-maker/homework?lesson=${lesson.id}`}><ClipboardList size={19} aria-hidden="true" /> Homework</Link>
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
          <label><input type="radio" name="lesson-use" checked={!forAll} onChange={() => choose(false)} /> Only me</label>
          <label><input type="radio" name="lesson-use" checked={forAll} onChange={() => choose(true)} /> <span>{admin ? "All teachers" : "All teachers, after an admin says yes"}{waiting ? <small>Waiting for an admin</small> : null}{lesson.sharing === "shared" ? <small>Shared now</small> : null}</span></label>
          <p className="lm-where">It’s in Resources, under Made by coaches.</p>
        </fieldset>
      ) : null}
      <div className="adm-lm-minor">
        <button type="button" disabled={busy} onClick={onCopy}><Copy size={17} aria-hidden="true" /> Change a copy</button>
        {lesson.canChange ? <button type="button" disabled={busy} onClick={onDelete}><Trash2 size={17} aria-hidden="true" /> Delete</button> : null}
      </div>
    </section>
  );
}

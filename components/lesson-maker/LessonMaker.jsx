"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Trash2 } from "lucide-react";
import api, { apiError } from "./lessonMakerApi";
import { useToast } from "@/components/ToastProvider";
import LessonSlide from "./LessonSlide";
import LessonView from "./LessonView";

const IDEAS = [
  "My learner is a nurse with an interview at a private hospital next week. She freezes when they ask about a mistake she made.",
  "IELTS Speaking, he needs 6.5. He stops after thirty seconds in Part 2.",
  "He’s an engineer. Every Monday he gives a five-minute update to a British team, and nobody understands which part is late.",
  "She’s traveling to London alone in March for the first time. Beginner, and very shy.",
];
const SHARING = { waiting: "Waiting for an admin", shared: "Shared with all teachers" };
const STATUS = { planning: "Planning", making: "Being made", changing: "Changing", unfinished: "Not finished" };
const money = (usd) => `$${Number(usd || 0).toFixed(2)}`;

const price = (lesson) => (lesson.free && !lesson.costUsd ? "Free" : money(lesson.costUsd));

function taughtLabel(at) {
  if (!at) return "";
  const day = new Date(at);
  return day.toDateString() === new Date().toDateString() ? "Taught today" : `Taught ${day.toLocaleDateString("en", { month: "short", day: "numeric" })}`;
}

function KeySteps() {
  return (
    <section className="adm-lm-setup">
      <h2>One step left: connect Google Gemini, free</h2>
      <p>You only do this once. Never send the key to anyone in a message.</p>
      <ol>
        <li>Open <a href="https://aistudio.google.com/api-keys" target="_blank" rel="noreferrer">aistudio.google.com/api-keys</a> and sign in with a personal Google account, not a company one.</li>
        <li>Press Create API key and copy the key. Don’t set up billing, so it stays free.</li>
        <li>In Render, open speexify-backend, then Environment. Add <code>GEMINI_API_KEY</code>, paste the key and save.</li>
        <li>Wait a few minutes for the server to restart, then refresh this page.</li>
      </ol>
      <p>To use Claude, which is paid, add <code>ANTHROPIC_API_KEY</code> in the same place.</p>
    </section>
  );
}

export default function LessonMaker() {
  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const openId = useSearchParams().get("lesson");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ request: "", level: "", minutes: "", learner: "", model: "" });
  const [learners, setLearners] = useState([]);
  const [sending, setSending] = useState(false);
  const box = useRef(null);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const load = useCallback(async () => {
    try {
      const { data: next } = await api.get("/lesson-maker", { params: { t: Date.now() } });
      setData(next);
      setError("");
    } catch (err) {
      setError(apiError(err, "Couldn’t load the lessons. Check your connection and try again."));
    }
  }, []);
  useEffect(() => { if (!openId) load(); }, [load, openId]);
  useEffect(() => {
    if (!openId) api.get("/lesson-maker/learners").then(({ data: found }) => setLearners(found.learners)).catch(() => {}); // the menu just stays away
  }, [openId]);

  const model = (data?.models || []).find((m) => m.id === (form.model || data.defaultModel));
  const admin = Boolean(data?.admin);
  const paid = admin && (data.models.some((m) => !m.free) || data.spentUsd > 0);
  const waiting = admin ? data.lessons.filter((l) => l.sharing === "waiting") : [];
  const others = admin ? data.lessons.filter((l) => !l.mine && l.sharing !== "waiting") : [];
  const mine = (data?.lessons || []).filter((l) => l.mine && !(admin && l.sharing === "waiting"));
  const facts = (l) => [STATUS[l.status], l.level, l.slideCount ? `${l.slideCount} slides` : "", ...(l.mine ? [] : [`by ${l.by || "a former teacher"}`]),
    SHARING[l.sharing], taughtLabel(l.taughtAt), ...(admin ? [l.model, price(l)] : [])].filter(Boolean).join(", ");
  const cards = (lessons) => (
    <ul>
      {lessons.map((lesson) => (
        <li key={lesson.id}>
          <button type="button" onClick={() => open(lesson.id)}>
            <LessonSlide slide={lesson.cover} waiting={{ title: lesson.title }} />
            <strong>{lesson.title}</strong>
            <small>{facts(lesson)}</small>
          </button>
          <button type="button" className="adm-lm-delete" onClick={() => remove(lesson)} aria-label={`Delete ${lesson.title}`}><Trash2 size={18} aria-hidden="true" /></button>
        </li>
      ))}
    </ul>
  );
  const open = (id) => router.push(`${pathname}?lesson=${id}`);

  async function create(event) {
    event.preventDefault();
    if (form.request.trim().length < 8) {
      toast.error("Write a few words about the lesson first");
      box.current?.focus();
      return;
    }
    setSending(true);
    try {
      const { data: made } = await api.post("/lesson-maker", {
        request: form.request, level: form.level || null, minutes: Number(form.minutes) || null, learnerId: Number(form.learner) || null, model: model.id,
      });
      setForm((f) => ({ ...f, request: "", learner: "" }));
      open(made.lesson.id);
    } catch (err) {
      toast.error(apiError(err, "The lesson couldn’t be started. Please try again."));
    } finally {
      setSending(false);
    }
  }

  async function remove(lesson) {
    if (!window.confirm(`Delete “${lesson.title}”? This can’t be undone.`)) return;
    try {
      await api.delete(`/lesson-maker/${lesson.id}`);
      load();
    } catch (err) {
      toast.error(apiError(err, "It couldn’t be deleted. Please try again."));
    }
  }

  if (openId) return <LessonView key={openId} id={openId} onBack={() => router.push(pathname)} />;

  return (
    <div className="adm-admin-modern adm-lm" dir="ltr" lang="en">
      <div className="adm-lm-home">
        <h1>What do you want to practice?</h1>
        {error ? <p className="adm-lm-error" role="alert">{error} <button type="button" onClick={load}>Try again</button></p> : null}
        {data && !data.ready ? (admin ? <KeySteps /> : <p className="adm-lm-error">The lesson maker isn’t ready yet. Please tell an admin.</p>) : null}
        <form className="adm-lm-box" onSubmit={create}>
          <textarea ref={box} value={form.request} onChange={set("request")} maxLength={12000} aria-label="Describe the lesson" placeholder="Write it the way you’d tell a friend. Who is the learner, what do they need, and what goes wrong for them? You can paste a job ad too. Leave out names." />
          <div>
            <select value={form.level} onChange={set("level")} aria-label="Level">
              <option value="">Any level</option>
              {["A0", "A1", "A2", "B1", "B2", "C1", "C2"].map((l) => <option key={l}>{l}</option>)}
            </select>
            <select value={form.minutes} onChange={set("minutes")} aria-label="Length">
              <option value="">Any length</option>
              {[30, 45, 60].map((m) => <option key={m} value={m}>{m} minutes</option>)}
            </select>
            {learners.length ? (
              <select value={form.learner} onChange={set("learner")} aria-label="Learner, so you don’t repeat a lesson they had">
                <option value="">Any learner</option>
                {learners.map((l) => <option key={l.id} value={l.id}>For {l.name}</option>)}
              </select>
            ) : null}
            {admin && data.models.length ? (
              <select value={model?.id} onChange={set("model")} aria-label="AI model">
                {data.models.map((m) => <option key={m.id} value={m.id}>{m.name}{m.free ? ", free" : ""}</option>)}
              </select>
            ) : null}
            <button type="submit" className="adm-lm-main" disabled={!data?.ready || sending || data.leftToday === 0}>{sending ? "Starting…" : "Create the lesson"}</button>
          </div>
        </form>
        {model?.free ? <p className="adm-lm-private"><strong>Never write names, phone numbers or private details here.</strong> With the free version, people at Google may read what you write.{learners.length ? " Choosing a learner from the menu is safe: it’s only used here, so you don’t repeat a lesson they had." : ""}{data.dailyLimit ? ` You can make ${data.leftToday} more ${data.leftToday === 1 ? "lesson" : "lessons"} today.` : ""}</p> : null}
        <div className="adm-lm-ideas" role="group" aria-label="Examples to start from">
          {IDEAS.map((idea) => (
            <button key={idea} type="button" onClick={() => { setForm((f) => ({ ...f, request: idea })); box.current?.focus(); }}>{idea}</button>
          ))}
        </div>
        {waiting.length ? (
          <section className="adm-lm-list" aria-labelledby="lessons-waiting">
            <header><h2 id="lessons-waiting">Waiting for your yes</h2><p>Teachers want to share these with everyone</p></header>
            {cards(waiting)}
          </section>
        ) : null}
        {data ? (
          <section className="adm-lm-list" aria-labelledby="lesson-list">
            <header>
              <h2 id="lesson-list">My lessons</h2>
              {paid ? <p>{money(data.spentUsd)} of {money(data.limitUsd)} used this month</p> : null}
            </header>
            {mine.length ? cards(mine) : <p className="adm-lm-soft">Your first lesson will appear here.</p>}
          </section>
        ) : null}
        {others.length ? (
          <section className="adm-lm-list" aria-labelledby="lessons-others">
            <header><h2 id="lessons-others">Made by teachers</h2></header>
            {cards(others)}
          </section>
        ) : null}
      </div>
    </div>
  );
}
